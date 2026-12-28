import { createHash, createHmac, randomBytes } from "node:crypto"

import type { Page } from "@playwright/test"

import { type Studio, check, expect, signIn, test } from "./fixtures"

const adminApp = "http://localhost:3003"
const coachApp = "http://localhost:3000"

/** What an authenticator app would show for this key right now. */
function authenticatorCode(secret: string) {
  const bits = [...secret.replace(/[\s=]/g, "")]
    .map((char) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(char).toString(2).padStart(5, "0"))
    .join("")
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const hash = createHmac("sha1", key).update(counter).digest()
  const number = hash.readUInt32BE(hash[hash.length - 1] & 15) & 0x7fffffff
  return String(number % 1_000_000).padStart(6, "0")
}

async function enterPassword(page: Page, user: { email: string; password: string }) {
  await page.goto(`${adminApp}/login`)
  await page.getByLabel("Email").fill(user.email)
  await page.getByLabel("Password").fill(user.password)
  await page.getByRole("button", { name: "Continue" }).click()
}

async function addAdmin(studio: Studio) {
  const user = await studio.addUser("admin")
  check(await studio.admin.from("platform_admins").insert({ user_id: user.id }).select("user_id"))
  return user
}

/** Signs in for the first time and returns the authenticator key. */
async function setUpAdmin(page: Page, studio: Studio) {
  const user = await addAdmin(studio)
  await enterPassword(page, user)
  await page.getByRole("button", { name: "Set up authenticator app" }).click()
  await expect(page.getByAltText(/QR code/)).toBeVisible()
  await page.getByText("Can't scan it?").click()
  const secret = (await page.locator("code").textContent())!.trim()
  await page.getByLabel("6-digit code").fill(authenticatorCode(secret))
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByRole("heading", { name: "Coaches" })).toBeVisible()
  return { user, secret }
}

test("an admin needs both their password and a code", async ({ page, studio }) => {
  // Coaches get the same answer as a wrong password, and no session.
  await enterPassword(page, studio.coach)
  await expect(page.getByText("Email or password is incorrect.")).toBeVisible()
  await page.goto(`${adminApp}/coaches`)
  await expect(page).toHaveURL(/\/login/)

  const { user, secret } = await setUpAdmin(page, studio)
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(page).toHaveURL(/\/login/)

  // The password alone opens nothing, and no second app can be linked.
  await enterPassword(page, user)
  await expect(page.getByRole("heading", { name: "Enter your code" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Set up authenticator app" })).toHaveCount(0)
  await page.goto(`${adminApp}/coaches`)
  await expect(page).toHaveURL(/\/verify/)

  const wrong = String((Number(authenticatorCode(secret)) + 1) % 1_000_000).padStart(6, "0")
  await page.getByLabel("6-digit code").fill(wrong)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByText("That code didn't work")).toBeVisible()

  await page.getByLabel("6-digit code").fill(authenticatorCode(secret))
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByRole("heading", { name: "Coaches" })).toBeVisible()
})

test("an admin approves, suspends and reactivates a coach", async ({ page, studio, browser }) => {
  const coach = await studio.addCoach("pending")
  const coachPage = await (await browser.newContext()).newPage()
  await signIn(coachPage, coach, coachApp)
  await expect(coachPage.getByRole("heading", { name: "Waiting for approval" })).toBeVisible()

  await setUpAdmin(page, studio)
  const find = async (tab: RegExp) => {
    const link = page.getByRole("link", { name: tab })
    await link.click()
    await expect(link).toHaveAttribute("aria-current", "page")
    await page.getByLabel("Search coaches").fill(coach.email)
    await page.getByRole("button", { name: "Search" }).click()
    await expect(page.getByRole("listitem").filter({ hasText: coach.email })).toBeVisible()
  }

  await find(/^Waiting/)
  await page.getByRole("button", { name: /^Approve/ }).click()
  await expect(page.getByText("No coaches here match")).toBeVisible()
  await coachPage.goto(coachApp)
  await expect(coachPage.getByText("Active clients")).toBeVisible()

  await find(/^Active/)
  await page.getByRole("button", { name: /^Suspend/ }).click()
  await page.getByLabel("Reason").fill("Payment overdue")
  await page.getByRole("dialog").getByRole("button", { name: "Suspend" }).click()
  await expect(page.getByText("No coaches here match")).toBeVisible()
  await coachPage.goto(`${coachApp}/clients`)
  await expect(coachPage.getByRole("heading", { name: "Account suspended" })).toBeVisible()
  await expect(coachPage.getByText("Payment overdue")).toHaveCount(0)

  await find(/^Suspended/)
  await page.getByRole("button", { name: /^Reactivate/ }).click()
  await expect(page.getByText("No coaches here match")).toBeVisible()
  await coachPage.goto(`${coachApp}/clients`)
  await expect(coachPage.getByRole("button", { name: "Invite client" }).first()).toBeVisible()

  await page.getByRole("link", { name: "Activity log" }).click()
  const entries = page.getByRole("listitem").filter({ hasText: coach.email.split("@")[0].split("-")[1] })
  await expect(entries).toHaveCount(3)
  await expect(entries.nth(1)).toContainText("suspended")
  await expect(entries.nth(1)).toContainText("Reason: Payment overdue")
})

test("a suspended coach's clients keep their plan, but nobody new can join", async ({ page, studio }) => {
  const token = randomBytes(32).toString("hex")
  const email = `invited-${randomBytes(6).toString("hex")}@example.com`
  check(
    await studio.admin
      .from("client_invitations")
      .insert({
        coach_id: studio.coach.id,
        email,
        full_name: "Invited Client",
        token_hash: createHash("sha256").update(token, "utf8").digest("hex"),
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      })
      .select("id")
  )
  await studio.setCoachStatus(studio.coach.id, "suspended")

  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/workouts`)
  await expect(page.getByText("Plan A").first()).toBeVisible()
  await page.context().clearCookies()

  await page.goto(`/invite/${token}`)
  const password = `Aa1!${randomBytes(12).toString("hex")}`
  await page.getByLabel("Password", { exact: true }).fill(password)
  await page.getByLabel("Confirm password").fill(password)
  await page.getByRole("button", { name: /accept|create|join/i }).click()
  await expect(page.getByText("can't take on clients right now")).toBeVisible()
  expect(check(await studio.admin.from("profiles").select("id").eq("email", email))).toEqual([])
})

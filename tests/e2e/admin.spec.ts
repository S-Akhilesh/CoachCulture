import { createHash, createHmac, randomBytes } from "node:crypto"

import type { Page } from "@playwright/test"

import { type Studio, check, expect, signIn, test } from "./fixtures"
import { localSupabase } from "./local-supabase"

const adminApp = "http://localhost:3003"
const coachApp = "http://localhost:3000"
const clientApp = "http://localhost:3001"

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
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible()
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
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible()
})

test("an admin approves, suspends and reactivates a coach", async ({ page, studio, browser }) => {
  const coach = await studio.addCoach("pending")
  const coachPage = await (await browser.newContext()).newPage()
  await signIn(coachPage, coach, coachApp)
  await expect(coachPage.getByRole("heading", { name: "Waiting for approval" })).toBeVisible()

  await setUpAdmin(page, studio)
  await page.getByRole("link", { name: "Coaches", exact: true }).click()
  const find = async (tab: RegExp) => {
    // The overview has links with the same names, and can still be on screen.
    const link = page.getByRole("navigation", { name: "Filter" }).getByRole("link", { name: tab })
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

/** Opens a page of the admin app and searches it for someone. */
async function search(page: Page, path: string, label: string, email: string) {
  await page.goto(`${adminApp}${path}`)
  await page.getByLabel(label).fill(email)
  await page.getByRole("button", { name: "Search" }).click()
  await expect(page).toHaveURL(/q=/)
  return page.getByRole("listitem").filter({ hasText: email })
}

test("an admin moves a client to another coach", async ({ page, studio, browser }) => {
  const newCoach = await studio.addCoach()
  await setUpAdmin(page, studio)

  const row = await search(page, "/clients", "Search clients", studio.client.email)
  await row.getByRole("button", { name: /^Move/ }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("button", { name: "Move client" })).toBeDisabled()
  await dialog.getByLabel("New coach").fill(studio.coach.email)
  await expect(dialog.getByText("No other active coaches found.")).toBeVisible()
  await dialog.getByLabel("New coach").fill(newCoach.email)
  await dialog.getByRole("radio", { name: newCoach.email }).check()
  await dialog.getByLabel("Reason").fill("Asked to switch")
  await dialog.getByRole("button", { name: "Move client" }).click()
  await expect(dialog).toHaveCount(0)
  const newName = newCoach.email.split("@")[0].replace("-", " ")
  await expect(row).toContainText(newName)

  await page.getByRole("link", { name: "Activity log" }).click()
  const entry = page.getByRole("listitem").filter({ hasText: /moved/ }).filter({ hasText: newName })
  await expect(entry).toContainText("Reason: Asked to switch")

  for (const [coach, visible] of [[newCoach, true], [studio.coach, false]] as const) {
    const coachPage = await (await browser.newContext()).newPage()
    await signIn(coachPage, coach, coachApp)
    await coachPage.goto(`${coachApp}/clients`)
    await expect(coachPage.getByRole("heading", { name: "Clients", exact: true })).toBeVisible()
    await expect(coachPage.getByText(studio.client.email).filter({ visible: true })).toHaveCount(
      visible ? 1 : 0
    )
  }

  // The old plan has stopped.
  const theirs = await (await browser.newContext()).newPage()
  await signIn(theirs, studio.client, clientApp)
  await theirs.goto(`${clientApp}/${studio.client.id}/workouts`)
  await expect(theirs.getByText("No workout plan assigned")).toBeVisible()
})

test("an admin cancels an invitation", async ({ page, studio, browser }) => {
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
  await setUpAdmin(page, studio)

  const row = await search(page, "/invitations", "Search invitations", email)
  await row.getByRole("button", { name: /^Cancel invitation/ }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Cancel invitation" }).click()
  await expect(page.getByText("No invitations here match")).toBeVisible()

  const invited = await (await browser.newContext()).newPage()
  await invited.goto(`${clientApp}/invite/${token}`)
  await expect(invited.getByLabel("Confirm password")).toHaveCount(0)
})

/** The link in the last email sent to someone. */
async function emailedLink(email: string) {
  const { mailUrl } = localSupabase()
  let html = ""
  await expect(async () => {
    const found = await fetch(`${mailUrl}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)
    const { messages } = await found.json()
    expect(messages).toHaveLength(1)
    html = (await (await fetch(`${mailUrl}/api/v1/message/${messages[0].ID}`)).json()).HTML
  }).toPass({ timeout: 10_000 })
  return html.match(/href="([^"]+)"/)![1].replaceAll("&amp;", "&")
}

for (const kind of ["coach", "client"] as const) {
  test(`a ${kind} chooses a new password from an admin's link`, async ({ page, studio, browser }) => {
    const user = studio[kind]
    const other = kind === "coach" ? await studio.addCoach() : await studio.addClient()
    const app = kind === "coach" ? coachApp : clientApp
    await setUpAdmin(page, studio)

    const row =
      kind === "coach"
        ? await search(page, "/coaches?status=approved", "Search coaches", user.email)
        : await search(page, "/clients", "Search clients", user.email)
    await row.getByRole("button", { name: /^Reset password/ }).click()
    await page.getByRole("button", { name: "Send email" }).click()
    await expect(page.getByText(`Reset link sent to ${user.email}`)).toBeVisible()

    // Opened on a browser where someone else is signed in: the link must win.
    const theirs = await (await browser.newContext()).newPage()
    await signIn(theirs, other, app)
    const link = await emailedLink(user.email)
    await theirs.goto(link)
    await expect(theirs.getByText(user.email)).toBeVisible()
    expect(theirs.url()).toBe(`${app}/auth/update-password`)

    const password = `Aa1!${randomBytes(12).toString("hex")}`
    await theirs.getByLabel("New password").fill(password)
    await theirs.getByLabel("Confirm password").fill(password)
    await theirs.getByRole("button", { name: "Update password" }).click()
    await theirs.waitForURL((url) => !url.pathname.includes("update-password"))

    const fresh = await (await browser.newContext()).newPage()
    await signIn(fresh, { ...user, password }, app)

    // The other account is untouched, and the link works once.
    const again = await (await browser.newContext()).newPage()
    await again.goto(link)
    await expect(again).toHaveURL(/\/login\?error=link_expired/)
    await signIn(again, other, app)
  })
}

test("an admin hides a coach's page and shows it again", async ({ page, studio, request }) => {
  const url = `${coachApp}/api/portfolio/${await studio.savePortfolio()}`
  await setUpAdmin(page, studio)

  const row = await search(page, "/portfolios", "Search portfolios", studio.coach.email)
  await row.getByRole("button", { name: /^Hide/ }).click()
  await page.getByLabel("Reason").fill("Fake certificate")
  await page.getByRole("dialog").getByRole("button", { name: "Hide page" }).click()
  await expect(page.getByText("No portfolios here match")).toBeVisible()
  expect((await request.get(url)).status()).toBe(404)

  // Publishing again doesn't undo it.
  await studio.savePortfolio()
  expect((await request.get(url)).status()).toBe(404)

  const hidden = await search(page, "/portfolios?state=hidden", "Search portfolios", studio.coach.email)
  await hidden.getByRole("button", { name: /^Show again/ }).click()
  await page.getByRole("dialog").getByRole("button", { name: "Show page" }).click()
  await expect(page.getByText("No portfolios here match")).toBeVisible()
  expect((await request.get(url)).status()).toBe(200)
})

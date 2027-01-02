import { randomBytes } from "node:crypto"

import type { Page } from "@playwright/test"

import { rateLimitChecks } from "../../packages/shared/src/supabase/rate-limit-rules"
import { emailsTo } from "./fake-resend"
import { check, emailedLink, expect, signIn, test, type Studio } from "./fixtures"

const coachApp = "http://localhost:3000"

async function addAdmin(studio: Studio, kind = "admin") {
  const user = await studio.addUser(kind)
  check(await studio.admin.from("platform_admins").insert({ user_id: user.id }).select("user_id"))
  return user
}

/** What an admin was sent about one coach. Other tests' coaches are in there too. */
const requestsFrom = async (coach: string, admin: string) =>
  (await emailsTo(admin)).filter(({ text }) => text.includes(coach))

/** Fills in the sign-up form, and waits as long as a person at least would. */
async function fillSignUp(page: Page, email: string, password: string) {
  await page.goto(`${coachApp}/signup`)
  await page.getByLabel("Full name").fill("New Coach")
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password", { exact: true }).fill(password)
  await page.getByLabel("Confirm password").fill(password)
  await page.waitForTimeout(2500)
}

const newLogin = () => ({
  email: `new-coach-${randomBytes(6).toString("hex")}@example.com`,
  password: `Aa1!${randomBytes(12).toString("hex")}`,
})

const create = (page: Page) => page.getByRole("button", { name: "Create coach account" }).click()

test("a coach signs up, confirms their email, and works once approved", async ({ page, studio }) => {
  const { email, password } = newLogin()
  const admins = [await addAdmin(studio), await addAdmin(studio)]

  await fillSignUp(page, email, password)
  await create(page)
  await expect(page.getByText("Coach account created")).toBeVisible()

  const [profile] = check(
    await studio.admin.from("profiles").select("id, role").eq("email", email)
  )
  expect(profile.role).toBe("coach")

  await page.goto(`${coachApp}/login`)
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password").fill(password)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByText(/confirm|verif/i)).toBeVisible()
  await page.goto(`${coachApp}/clients`)
  await expect(page).toHaveURL(/\/login/)

  // Not a request yet: anyone can type any email.
  expect(await requestsFrom(email, admins[0].email)).toEqual([])

  await page.goto(await emailedLink(email))
  await expect(page.getByRole("heading", { name: "Waiting for approval" })).toBeVisible()
  for (const admin of admins) {
    await expect.poll(() => requestsFrom(email, admin.email)).toHaveLength(1)
  }
  const [request] = await requestsFrom(email, admins[0].email)
  expect(request.to).toEqual([admins[0].email])
  expect(request.subject).toBe("New Coach is waiting for approval")
  expect(request.text).toContain("http://localhost:3003/coaches")
  await page.goto(`${coachApp}/clients`)
  await expect(page).toHaveURL(/\/approval/)
  expect((await page.request.get(`${coachApp}/api/library/foods`)).status()).toBe(401)

  // Coming back to check doesn't email anyone again.
  await page.reload()
  await page.waitForTimeout(1000)
  expect(await requestsFrom(email, admins[0].email)).toHaveLength(1)

  await studio.setCoachStatus(profile.id, "approved")
  await page.goto(coachApp)
  await expect(page.getByText("Active clients")).toBeVisible()

  // A new coach starts with nothing of anyone else's.
  await page.goto(`${coachApp}/clients`)
  await expect(page.getByRole("button", { name: "Invite client" }).first()).toBeVisible()
  await expect(page.getByText(studio.client.email)).toHaveCount(0)
})

test("a waiting coach says how they heard about us", async ({ page, studio }) => {
  const answer = async (id: string) =>
    check(
      await studio.admin.from("coach_access").select("heard_from, heard_from_detail").eq("coach_id", id)
    )[0]
  const question = page.getByRole("heading", { name: "How did you hear about us?" })

  const coach = await studio.addCoach("pending")
  await signIn(page, coach, coachApp)
  await page.getByRole("button", { name: "Instagram" }).click()
  await expect(page.getByText("Thanks, that helps us a lot.")).toBeVisible()
  expect(await answer(coach.id)).toEqual({ heard_from: "instagram", heard_from_detail: "" })
  // Asked once.
  await page.reload()
  await expect(page.getByRole("heading", { name: "Waiting for approval" })).toBeVisible()
  await expect(question).toHaveCount(0)

  await page.getByRole("button", { name: "Sign out" }).click()
  const other = await studio.addCoach("pending")
  await signIn(page, other, coachApp)
  await page.getByRole("button", { name: "Something else" }).click()
  await page.getByLabel("Where did you hear about us?").fill("  A gym poster ")
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page.getByText("Thanks, that helps us a lot.")).toBeVisible()
  expect(await answer(other.id)).toEqual({ heard_from: "other", heard_from_detail: "A gym poster" })
})

test("one admin's address failing doesn't stop the others", async ({ page, studio }) => {
  const coach = await studio.addCoach("pending")
  const sentAt = async () =>
    check(await studio.admin.from("coach_access").select("admins_emailed_at").eq("coach_id", coach.id))[0]
      .admins_emailed_at
  await addAdmin(studio, "bounce")
  const admin = await addAdmin(studio)
  await signIn(page, coach, coachApp)
  await expect(page.getByRole("heading", { name: "Waiting for approval" })).toBeVisible()
  await expect.poll(() => requestsFrom(coach.email, admin.email)).toHaveLength(1)
  await expect.poll(sentAt).not.toBeNull()
})

test("bots can't sign up", async ({ page, studio }) => {
  const { email, password } = newLogin()
  const accounts = async () =>
    check(await studio.admin.from("profiles").select("id").eq("email", email)).length

  await test.step("one that fills in every field", async () => {
    await fillSignUp(page, email, password)
    const trap = page.locator('input[name="companyPage"]')
    // People can't get to it with the keyboard, and screen readers skip it.
    await expect(trap).toHaveAttribute("tabindex", "-1")
    await expect(page.getByRole("textbox", { name: "Leave this empty" })).toHaveCount(0)
    await trap.evaluate((input: HTMLInputElement) => (input.value = "https://example.com"))
    await create(page)
    await expect(page.getByText("Reload the page and type your details in")).toBeVisible()
    expect(await accounts()).toBe(0)
  })

  await test.step("one that answers at once", async () => {
    await page.goto(`${coachApp}/signup`)
    await page.evaluate(
      ([email, password]) => {
        const set = (name: string, value: string) =>
          ((document.getElementsByName(name)[0] as HTMLInputElement).value = value)
        set("fullName", "Xqzvbn")
        set("email", email)
        set("password", password)
        set("confirmPassword", password)
        performance.now = () => 0
      },
      [email, password]
    )
    await create(page)
    await expect(page.getByText("That was very quick")).toBeVisible()
    expect(await accounts()).toBe(0)
  })

  await test.step("one with a new email every time", async () => {
    const network = `203.0.113.${randomBytes(1)[0]}`
    await page.setExtraHTTPHeaders({ "x-forwarded-for": network })
    await fillSignUp(page, email, password)
    const rule = rateLimitChecks("coach_signup", ["someone-else@example.com", network]).find(
      ({ bucket }) => bucket === "coach_signup_network"
    )!
    const attempt = { bucket: rule.bucket, subject_hash: rule.subject_hash }
    check(
      await studio.admin
        .from("auth_rate_limits")
        .insert(Array.from({ length: rule.limit }, () => attempt))
        .select("id")
    )
    await create(page)
    await expect(page.getByText("Too many attempts")).toBeVisible()
    expect(await accounts()).toBe(0)
  })
})

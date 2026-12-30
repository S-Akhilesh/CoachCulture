import { randomBytes } from "node:crypto"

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

test("a coach signs up, confirms their email, and works once approved", async ({ page, studio }) => {
  const email = `new-coach-${randomBytes(6).toString("hex")}@example.com`
  const password = `Aa1!${randomBytes(12).toString("hex")}`
  const admins = [await addAdmin(studio), await addAdmin(studio)]

  await page.goto(`${coachApp}/signup`)
  await page.getByLabel("Full name").fill("New Coach")
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password", { exact: true }).fill(password)
  await page.getByLabel("Confirm password").fill(password)
  await page.getByRole("button", { name: "Create coach account" }).click()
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

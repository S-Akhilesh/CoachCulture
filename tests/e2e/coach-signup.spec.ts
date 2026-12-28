import { randomBytes } from "node:crypto"

import { check, expect, signIn, test } from "./fixtures"

const coachApp = "http://localhost:3000"

test("a coach signs up, confirms their email, and works once approved", async ({ page, studio }) => {
  const email = `new-coach-${randomBytes(6).toString("hex")}@example.com`
  const password = `Aa1!${randomBytes(12).toString("hex")}`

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

  check(await studio.admin.auth.admin.updateUserById(profile.id, { email_confirm: true }))
  await signIn(page, { id: profile.id, email, password }, coachApp)
  await expect(page.getByRole("heading", { name: "Waiting for approval" })).toBeVisible()
  await page.goto(`${coachApp}/clients`)
  await expect(page).toHaveURL(/\/approval/)
  expect((await page.request.get(`${coachApp}/api/library/foods`)).status()).toBe(401)

  await studio.setCoachStatus(profile.id, "approved")
  await page.goto(coachApp)
  await expect(page.getByText("Active clients")).toBeVisible()

  // A new coach starts with nothing of anyone else's.
  await page.goto(`${coachApp}/clients`)
  await expect(page.getByRole("button", { name: "Invite client" }).first()).toBeVisible()
  await expect(page.getByText(studio.client.email)).toHaveCount(0)
})

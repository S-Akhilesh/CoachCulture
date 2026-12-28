import { randomBytes } from "node:crypto"

import { check, expect, test } from "./fixtures"
import { COACH_CODE } from "./local-supabase"

test("a coach signs up with the code, and not without it", async ({ page, studio }) => {
  const email = `new-coach-${randomBytes(6).toString("hex")}@example.com`
  const password = `Aa1!${randomBytes(12).toString("hex")}`
  const submit = async (code: string) => {
    await page.getByLabel("Full name").fill("New Coach")
    await page.getByLabel("Email").fill(email)
    await page.getByLabel("Password", { exact: true }).fill(password)
    await page.getByLabel("Confirm password").fill(password)
    await page.getByLabel("Onboarding secret").fill(code)
    await page.getByRole("button", { name: "Create coach account" }).click()
  }
  const roles = async () =>
    check(await studio.admin.from("profiles").select("role").eq("email", email))

  await page.goto("http://localhost:3000/signup")
  await submit("wrong-code")
  await expect(page.getByText("That onboarding secret isn't right")).toBeVisible()
  expect(await roles()).toEqual([])

  // Codes are usually pasted, often with a space.
  await submit(` ${COACH_CODE} `)
  await expect(page.getByText("Coach account created")).toBeVisible()
  expect(await roles()).toEqual([{ role: "coach" }])
})

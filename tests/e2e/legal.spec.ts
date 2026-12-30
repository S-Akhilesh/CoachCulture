import { createHash, randomBytes } from "node:crypto"

import { check, expect, test } from "./fixtures"

const site = "http://localhost:3002"

test("the website links to the privacy policy", async ({ page }) => {
  await page.goto(site)
  await page.getByRole("link", { name: "Privacy policy" }).click()
  await expect(page).toHaveURL(`${site}/privacy`)
  await expect(page).toHaveTitle("Privacy policy | CoachCulture")
  await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Who can see it" })).toBeVisible()

  // Whoever wants their data has somewhere to write, not a placeholder.
  await expect(page.getByRole("link", { name: /@/ }).first()).toHaveAttribute(
    "href",
    /^mailto:[^@\s[\]]+@[^@\s[\]]+$/
  )

  // Nothing sticks out sideways on a phone.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(overflow).toBe(0)
})

test("the website links to the terms", async ({ page }) => {
  await page.goto(site)
  await page.getByRole("link", { name: "Terms of service" }).click()
  await expect(page).toHaveURL(`${site}/terms`)
  await expect(page).toHaveTitle("Terms of service | CoachCulture")
  await expect(page.getByRole("heading", { level: 1, name: "Terms of service" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "Your health comes first" })).toBeVisible()
  await expect(page.getByRole("link", { name: "privacy policy" }).first()).toHaveAttribute("href", "/privacy")
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(overflow).toBe(0)
})

test("coaches see the terms and privacy policy before signing up", async ({ page }) => {
  await page.goto("http://localhost:3000/signup")
  await expect(page.getByRole("link", { name: "terms of service" })).toHaveAttribute("href", `${site}/terms`)
  await expect(page.getByRole("link", { name: "privacy policy" })).toHaveAttribute(
    "href",
    `${site}/privacy`
  )
})

test("clients are told what is stored before they accept an invitation", async ({ page, studio }) => {
  const token = randomBytes(32).toString("hex")
  check(
    await studio.admin
      .from("client_invitations")
      .insert({
        coach_id: studio.coach.id,
        email: `invited-${randomBytes(6).toString("hex")}@example.com`,
        full_name: "Invited Client",
        token_hash: createHash("sha256").update(token, "utf8").digest("hex"),
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
      })
      .select("id")
  )
  await page.goto(`/invite/${token}`)
  await expect(page.getByText("shows them to your coach")).toBeVisible()
  await expect(page.getByRole("link", { name: "terms of service" })).toHaveAttribute("href", `${site}/terms`)
  await expect(page.getByRole("link", { name: "privacy policy" })).toHaveAttribute(
    "href",
    `${site}/privacy`
  )
})

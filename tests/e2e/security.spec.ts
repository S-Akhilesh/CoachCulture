import { createHash, randomBytes } from "node:crypto"

import { check, expect, signIn, test } from "./fixtures"

const coachApp = "http://localhost:3000"

for (const [name, port] of [["coach", 3000], ["client", 3001], ["landing", 3002], ["admin", 3003]]) {
  test(`${name}: other sites can't show our pages inside theirs`, async ({ request }) => {
    const path = name === "landing" ? "/" : "/login"
    const headers = (await request.get(`http://localhost:${port}${path}`)).headers()

    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'")
    expect(headers["x-frame-options"]).toBe("DENY")
    expect(headers["x-content-type-options"]).toBe("nosniff")
  })
}

test("too many sign-ins to one account are refused, whatever network they come from", async ({
  page,
  studio,
}) => {
  // Counted by email alone, so none of these came from this test's address.
  const subject_hash = createHash("sha256")
    .update(`login_overall|${studio.client.email}`, "utf8")
    .digest("hex")

  // Other tests clear the counters when they start, so try again if one just did.
  await expect(async () => {
    check(
      await studio.admin
        .from("auth_rate_limits")
        .insert(Array.from({ length: 60 }, () => ({ bucket: "login_overall", subject_hash })))
        .select("id")
    )
    await page.goto("/login")
    await page.getByLabel("Email").fill(studio.client.email)
    await page.getByLabel("Password").fill("not-the-password-1")
    await page.getByRole("button", { name: "Sign in" }).click()
    await expect(page.getByText("Too many attempts")).toBeVisible({ timeout: 4000 })
  }).toPass({ timeout: 30_000 })

  // Everyone else still gets in.
  await signIn(page, studio.coach, coachApp)
})

test("an invitation is for exactly the email typed", async ({ page, studio }) => {
  // "_" once matched any character, so this found the existing client instead.
  const lookalike = studio.client.email.replace("client-", "client_")
  expect(lookalike).not.toBe(studio.client.email)

  await signIn(page, studio.coach, coachApp)
  await page.goto(`${coachApp}/clients`)
  await page.getByRole("button", { name: "Invite client" }).first().click()
  await page.getByLabel("Client name").fill(`Look Alike ${randomBytes(3).toString("hex")}`)
  await page.getByLabel("Client email").fill(lookalike)
  await page.getByRole("button", { name: "Create invitation" }).click()
  await expect(page.getByText("Invitation created")).toBeVisible()

  const invitations = check(
    await studio.admin.from("client_invitations").select("email").eq("coach_id", studio.coach.id)
  )
  expect(invitations).toEqual([{ email: lookalike }])
})

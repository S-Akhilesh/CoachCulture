import { randomBytes } from "node:crypto"

import type { Page } from "@playwright/test"

import { emailsTo, linkIn } from "./fake-resend"
import { check, expect, signIn, test } from "./fixtures"

const coachApp = "http://localhost:3000"
const newEmail = (kind = "invited") => `${kind}-${randomBytes(6).toString("hex")}@example.com`

async function invite(page: Page, email: string) {
  await page.goto(`${coachApp}/clients`)
  await page.getByRole("button", { name: "Invite client" }).first().click()
  await page.getByLabel("Client name").fill("Rahul Verma")
  await page.getByLabel("Client email").fill(email)
  await page.getByRole("button", { name: "Send invitation" }).click()
}

test("a client joins from the emailed link, which the coach never sees", async ({
  page,
  studio,
  browser,
}) => {
  const email = newEmail()
  // Everything the coach's browser is sent, to look for the link in.
  const received: string[] = []
  page.on("response", async (response) => {
    if (response.url().startsWith(coachApp)) received.push(await response.text().catch(() => ""))
  })
  await signIn(page, studio.coach, coachApp)
  await invite(page, email)
  await expect(page.getByText(`Invitation sent to ${email}`)).toBeVisible()

  const [first, ...others] = await emailsTo(email)
  expect(others).toEqual([])
  expect(first.from).toBe("CoachCulture <no-reply@coachculture.in>")
  expect(first.text).toContain("Hi Rahul Verma, your coach has invited you")

  // Inviting again points to Resend instead of sending twice.
  await invite(page, email)
  await expect(page.getByText("already invited this email")).toBeVisible()
  expect(await emailsTo(email)).toHaveLength(1)

  await page.goto(`${coachApp}/clients`)
  await page.getByRole("button", { name: `Resend the invitation to ${email}` }).click()
  await expect(page.getByText(`Sent again to ${email}`)).toBeVisible()
  const second = (await emailsTo(email))[1]
  expect(linkIn(second)).not.toBe(linkIn(first))
  await page.reload()
  await expect(page.getByText(email).first()).toBeVisible()
  for (const { text } of [first, second].map((sent) => ({ text: linkIn(sent) }))) {
    expect(received.join("\n")).not.toContain(text.split("/invite/")[1])
  }

  const client = await (await browser.newContext()).newPage()
  await client.goto(linkIn(first))
  await expect(client.getByText("This invitation link is invalid")).toBeVisible()

  const password = `Aa1!${randomBytes(12).toString("hex")}`
  await client.goto(linkIn(second))
  await client.getByLabel("Password", { exact: true }).fill(password)
  await client.getByLabel("Confirm password").fill(password)
  await client.getByRole("button", { name: "Accept invitation" }).click()
  await expect(client).not.toHaveURL(/invite|login/)
  await client.goto(linkIn(second))
  await expect(client.getByText("already been used")).toBeVisible()
  await client.context().close()

  await page.reload()
  await expect(page.getByText("Pending invitations")).toHaveCount(0)
  await expect(page.getByText("Rahul Verma").first()).toBeVisible()
})

test("an email that can't be sent leaves nothing behind", async ({ page, studio }) => {
  const bounced = newEmail("bounce")
  await signIn(page, studio.coach, coachApp)
  await invite(page, bounced)
  await expect(page.getByText("Couldn't send the invitation")).toBeVisible()
  const invitations = () =>
    studio.admin
      .from("client_invitations")
      .select("email, status, token_hash, expires_at")
      .eq("coach_id", studio.coach.id)
  expect(check(await invitations())).toEqual([])

  // A failed resend keeps the link they already have.
  const row = {
    email: bounced,
    status: "pending" as const,
    token_hash: randomBytes(32).toString("hex"),
    expires_at: new Date(Date.now() + 86_400_000).toISOString(),
  }
  check(
    await studio.admin
      .from("client_invitations")
      .insert({ ...row, coach_id: studio.coach.id, full_name: "Bounced" })
      .select("id")
  )
  await page.goto(`${coachApp}/clients`)
  await page.getByRole("button", { name: `Resend the invitation to ${bounced}` }).click()
  await expect(page.getByText("Couldn't resend the invitation")).toBeVisible()
  const [after] = check(await invitations())
  expect(after.token_hash).toBe(row.token_hash)
  expect(Date.parse(after.expires_at)).toBe(Date.parse(row.expires_at))
})

test("someone can be invited again after an invitation expires or is cancelled", async ({
  page,
  studio,
}) => {
  const email = newEmail()
  check(
    await studio.admin
      .from("client_invitations")
      .insert({
        coach_id: studio.coach.id,
        email,
        full_name: "Late",
        token_hash: randomBytes(32).toString("hex"),
        created_at: new Date(Date.now() - 8 * 86_400_000).toISOString(),
        expires_at: new Date(Date.now() - 86_400_000).toISOString(),
      })
      .select("id")
  )
  await signIn(page, studio.coach, coachApp)
  await invite(page, email)
  await expect(page.getByText(`Invitation sent to ${email}`)).toBeVisible()

  await page.goto(`${coachApp}/clients`)
  page.once("dialog", (dialog) => dialog.accept())
  await page.getByRole("button", { name: `Cancel the invitation to ${email}` }).click()
  await expect(page.getByText("Pending invitations")).toHaveCount(0)
  await page.goto(linkIn((await emailsTo(email))[0]))
  await expect(page.getByText("revoked by your coach")).toBeVisible()
  await invite(page, email)
  await expect(page.getByText(`Invitation sent to ${email}`)).toBeVisible()
})

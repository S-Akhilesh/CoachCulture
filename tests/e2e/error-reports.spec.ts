import { randomBytes } from "node:crypto"

import { openErrorInbox } from "./error-inbox"
import { expect, signIn, test } from "./fixtures"

const coachApp = "http://localhost:3000"

// One test, because only one inbox can be open at a time.
test("errors are reported without personal data", async ({ page, studio }) => {
  const inbox = await openErrorInbox()
  try {
    await test.step("a failure the person is told about", async () => {
      const email = `long-password-${randomBytes(6).toString("hex")}@example.com`
      // Passes our checks, but Supabase only takes 72 characters.
      const password = `Aa1!${randomBytes(40).toString("hex")}`
      await page.goto(`${coachApp}/signup`)
      await page.getByLabel("Full name").fill("Priya Raman")
      await page.getByLabel("Email").fill(email)
      await page.getByLabel("Password", { exact: true }).fill(password)
      await page.getByLabel("Confirm password").fill(password)
      await page.waitForTimeout(2500) // Faster than that looks like a bot.
      await page.getByRole("button", { name: "Create coach account" }).click()

      await expect.poll(() => inbox.find("72 characters").length).toBe(1)
      const [{ raw, report }] = inbox.find("72 characters")
      expect(report.tags).toEqual({ app: "coach", side: "server", area: "coach sign-up" })
      for (const secret of [email, password, "Priya", "Pixel", "127.0.0.1:55321"]) {
        expect(raw).not.toContain(secret)
      }
    })

    await test.step("a page that fails on the server, reported once", async () => {
      await signIn(page, studio.coach, coachApp)
      // Looks enough like an id to reach the database, which rejects it.
      await page.goto(`${coachApp}/workouts/${"-".repeat(36)}`)
      await expect(page.getByText("Couldn't load your workout plans")).toBeVisible()

      const message = "invalid input syntax for type uuid: [value]"
      await expect.poll(() => inbox.find(message).length).toBeGreaterThan(0)
      for (const { raw, report } of inbox.find(message)) {
        expect(report.tags.side).toBe("server")
        expect(report.tags.route).toContain("/workouts/[id]")
        expect(raw).not.toContain(studio.coach.id)
        expect(raw).not.toContain(studio.coach.email)
        expect(raw).not.toContain("cookie")
      }
    })

    await test.step("a crash in the browser", async () => {
      const token = randomBytes(32).toString("base64url")
      await page.goto(`/invite/${token}`)
      await expect(page.getByText("Invitation unavailable")).toBeVisible()
      // Twice, as a broken timer would, but it's one report.
      await page.evaluate((email) => {
        const crash = () => {
          throw new Error(`Chart broke for ${email}`)
        }
        setTimeout(crash)
        setTimeout(crash)
      }, studio.client.email)

      await expect.poll(() => inbox.find("Chart broke").length).toBe(1)
      const [{ raw, report }] = inbox.find("Chart broke")
      expect(report.exception.values[0].value).toBe("Chart broke for [email]")
      expect(report.tags).toEqual({ app: "client", side: "browser", route: "/invite/[token]" })
      for (const secret of [token, studio.client.email, "Pixel"]) {
        expect(raw).not.toContain(secret)
      }
    })
  } finally {
    await inbox.close()
  }
})

import { expect, test } from "./fixtures"

const site = "http://localhost:3002"

test("visitors see a published page, and nothing private", async ({ page, studio }) => {
  const username = await studio.savePortfolio({
    bio: "Ten years on the gym floor.",
    city: "Bengaluru",
    training: "both",
    yearsExperience: 10,
    whatsapp: "919876543210",
    specialities: ["Fat loss"],
    certifications: [{ name: "Personal Trainer", issuer: "ACE", year: "2016" }],
    services: [{ name: "Online coaching", description: "Weekly check-ins", price: "₹5,000" }],
    faqs: [{ question: "Do I need a gym?", answer: "No, a mat is enough." }],
  })

  const response = await page.goto(`${site}/${username}`)
  expect(response!.status()).toBe(200)
  await expect(page).toHaveTitle("Asha Rao | CoachCulture")
  await expect(page.getByRole("heading", { level: 1, name: "Asha Rao" })).toBeVisible()
  await expect(page.getByText("10 years of experience")).toBeVisible()
  await expect(page.getByText("ACE, 2016")).toBeVisible()
  await expect(page.getByText("No, a mat is enough.")).toBeHidden()
  await page.getByText("Do I need a gym?").click()
  await expect(page.getByText("No, a mat is enough.")).toBeVisible()
  await expect(page.getByRole("heading", { name: "Photos" })).toHaveCount(0)
  await expect(
    page.getByRole("link", { name: "Ask about Online coaching on WhatsApp" })
  ).toHaveAttribute("href", /^https:\/\/wa\.me\/919876543210\?text=.*Online%20coaching/)
  // Nothing sticks out sideways on a phone.
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  ).toBe(true)

  // In the first response, where apps that preview links look for it.
  const html = await response!.text()
  expect(html).toContain('property="og:title" content="Asha Rao"')
  expect(html).not.toContain("share.png")
  expect(html).not.toContain(studio.coach.email)
  expect(html).not.toContain(studio.client.id)
})

test("on a laptop the contact buttons stay in view", async ({ page, studio }) => {
  await page.setViewportSize({ width: 1440, height: 790 })
  const username = await studio.savePortfolio({
    bio: "Ten years on the gym floor.\n".repeat(40),
    whatsapp: "919876543210",
  })
  await page.goto(`${site}/${username}`)
  const button = page.getByRole("link", { name: "Message on WhatsApp" })
  await expect(button).toHaveCount(1)
  await expect(button).toBeInViewport({ ratio: 1 })
  await page.evaluate(() => window.scrollTo(0, 500))
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300)
  await expect(button).toBeInViewport({ ratio: 1 })
})

test("a page with only a name shows its contact button once", async ({ page, studio }) => {
  const username = await studio.savePortfolio({ whatsapp: "919876543210" })
  await page.goto(`${site}/${username}`)
  await expect(page.getByRole("link", { name: "Message on WhatsApp" })).toHaveCount(1)
  await expect(page.getByRole("heading", { name: "Train with Asha" })).toHaveCount(0)
})

test("old links and capitals lead to the page", async ({ page, studio }) => {
  const old = await studio.savePortfolio()
  const now = await studio.savePortfolio({ username: `new-${studio.coach.id.slice(0, 8)}` })
  for (const path of [old, now.toUpperCase()]) {
    await page.goto(`${site}/${path}`)
    await expect(page).toHaveURL(`${site}/${now}`)
    await expect(page.getByRole("heading", { level: 1, name: "Asha Rao" })).toBeVisible()
  }
})

test("a page that isn't public can't be seen", async ({ page, studio }) => {
  const username = await studio.savePortfolio()
  const seen = async (path: string) => {
    await page.goto(`${site}/${path}`)
    const heading = page.getByRole("heading", { level: 1 })
    await expect(heading).toHaveText(/Asha Rao|This page isn't available/)
    return (await heading.textContent()) === "Asha Rao"
  }
  expect(await seen(username)).toBe(true)
  expect(await seen("nobody-here")).toBe(false)
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached()
  expect(await seen("a%2Fb")).toBe(false)

  await studio.setCoachStatus(studio.coach.id, "suspended")
  expect(await seen(username)).toBe(false)
  await studio.setCoachStatus(studio.coach.id, "approved")
  expect(await seen(username)).toBe(true)
  await studio.savePortfolio({}, false)
  expect(await seen(username)).toBe(false)
  expect(await page.content()).not.toContain("Asha Rao")

  await page.goto(site)
  await expect(page).toHaveTitle(/Send the plan/)
})

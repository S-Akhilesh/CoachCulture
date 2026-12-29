import { expect, test } from "@playwright/test"

const apps = [
  { name: "coach", port: 3000, home: "Go to your dashboard" },
  { name: "client", port: 3001, home: "Go to your plan" },
  { name: "landing", port: 3002, home: "Go to CoachCulture" },
  { name: "admin", port: 3003, home: "Go to the overview" },
]

for (const { name, port, home } of apps) {
  test(`${name}: an unknown address shows our own page`, async ({ page }) => {
    const response = await page.goto(`http://localhost:${port}/no/such/page/here`)

    expect(response?.status()).toBe(404)
    await expect(page).toHaveTitle("Page not found | CoachCulture")
    await expect(
      page.getByRole("heading", { name: "This page isn't available" })
    ).toBeVisible()
    await expect(page.getByText("This page could not be found")).toHaveCount(0)
    await expect(page.getByRole("link", { name: home })).toHaveAttribute("href", "/")
  })
}

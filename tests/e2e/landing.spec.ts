import { expect, test } from "@playwright/test"

const site = "http://localhost:3002"

test("visitors can try the product on the home page", async ({ page }) => {
  await page.goto(site)
  await expect(page.getByRole("button", { name: "Start free" }).first()).toHaveAttribute("href", /\/signup$/)
  const coach = page.getByRole("region", { name: "What the coach sees" })
  const client = page.getByRole("region", { name: "What the client sees" })

  // What the coach adds reaches the client, and what the client ticks reaches the coach.
  await expect(coach.getByText("1 of 9 sets done")).toBeVisible()
  await coach.getByRole("button", { name: "Plank" }).click()
  await client.getByRole("button", { name: "Plank, set 2" }).click()
  await expect(coach.getByText("3 of 12 sets done")).toBeVisible()
  await coach.getByRole("button", { name: "Plank" }).click()
  await expect(client.getByText("Plank")).toHaveCount(0)

  await page.getByRole("button", { name: "Meals" }).click()
  await coach.getByRole("button", { name: "Grilled chicken" }).click()
  await client.getByRole("button", { name: "Ate Grilled chicken" }).click()
  await expect(coach.getByText("570 of 1020 kcal eaten")).toBeVisible()

  await page.getByRole("button", { name: "Check-ins" }).click()
  await client.getByRole("button", { name: "Energy: Very poor" }).click()
  await expect(coach.getByText("Ask Rahul about sleep and energy.")).toBeVisible()
})

test("nothing on the home page sticks out sideways on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(site)
  for (const name of ["Workouts", "Meals", "Check-ins"]) {
    await page.getByRole("button", { name }).click()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    ).toBe(0)
  }
})

for (const [name, url, title] of [
  ["home page", site, "CoachCulture: Send the plan. See it done."],
  ["coach sign-up page", "http://localhost:3000/signup", "Join CoachCulture as a coach"],
]) {
  test(`a shared link to the ${name} has a picture and text`, async ({ request }) => {
    // WhatsApp reads only the first response, and runs nothing on it.
    const html = await (await request.get(url, { headers: { "User-Agent": "WhatsApp/2.23.20.0" } })).text()
    const head = html.slice(0, html.indexOf("</head>"))
    expect(head).toContain(`property="og:title" content="${title}"`)
    expect(head).toMatch(/property="og:description" content="[^"]*Free for now\."/)

    const picture = head.match(/property="og:image" content="([^"]+)"/)![1]
    expect(picture).toBe(`${site}/share.png`)
    const response = await request.get(picture)
    expect(response.headers()["content-type"]).toBe("image/png")
    // Bigger ones may be left out.
    expect((await response.body()).length).toBeLessThan(300_000)
  })
}

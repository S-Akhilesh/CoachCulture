import type { Page } from "@playwright/test"

import { type Studio, check, expect, signIn, test } from "./fixtures"

// UTC+14: for most of the day this client's date is ahead of the server's.
const timeZone = "Pacific/Kiritimati"
test.use({ timezoneId: timeZone })

const saved = (page: Page) => page.getByRole("status").filter({ hasText: "Saved" })
const eaten = (page: Page, meal: number) =>
  page.getByRole("checkbox", { name: "Mark eaten" }).nth(meal)
const logged = (page: Page, calories: number) =>
  expect(page.getByText(`${calories} / 2000 kcal`)).toBeVisible()

async function mealLogs({ admin, client }: Studio) {
  return check(
    await admin
      .from("meal_logs")
      .select("log_date, status, items:meal_log_items(actual_quantity)")
      .eq("client_id", client.id)
  )
}

test("a client logs a meal and the coach sees it", async ({ page, studio, browser }) => {
  const [food] = studio.foods
  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/diet`)
  await logged(page, 0)

  await eaten(page, 0).click()
  await logged(page, food.calories * 2)
  await page.getByLabel(`${food.name} servings eaten`).fill("3")
  await logged(page, food.calories * 3)
  await expect(saved(page)).toBeVisible()

  await page.reload()
  await logged(page, food.calories * 3)
  await expect(page.getByLabel(`${food.name} servings eaten`)).toHaveValue("3")

  const localDay = new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date())
  expect(await mealLogs(studio)).toEqual([
    { log_date: localDay, status: "completed", items: [{ actual_quantity: 3 }] },
  ])

  const coachPage = await (await browser.newContext()).newPage()
  await signIn(coachPage, studio.coach, "http://localhost:3000")
  await expect(coachPage.getByText("Logged Breakfast")).toBeVisible()

  await eaten(page, 0).click()
  await logged(page, 0)
  await expect.poll(async () => (await mealLogs(studio))[0].status).toBe("pending")
})

test("meals eaten before a plan edit still count that day", async ({ page, studio }) => {
  const [breakfast, lunch] = studio.foods
  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/diet`)
  await eaten(page, 0).click()
  await expect(saved(page)).toBeVisible()

  await studio.saveDietPlan("Diet B")
  await page.reload()
  await expect(page.getByRole("heading", { name: "Diet B" })).toBeVisible()
  await expect(page.getByText("Eaten today, before your plan was updated")).toBeVisible()
  await logged(page, breakfast.calories * 2)

  await eaten(page, 1).click()
  await logged(page, breakfast.calories * 2 + lunch.calories * 2)
  await expect(saved(page)).toBeVisible()
  expect(await mealLogs(studio)).toHaveLength(2)
})

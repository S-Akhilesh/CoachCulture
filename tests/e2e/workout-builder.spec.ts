import { type Page } from "@playwright/test"

import { check, expect, signIn, test } from "./fixtures"

const coachApp = "http://localhost:3000"

const press = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true }).click()

const shot = (page: Page, name: string) =>
  process.env.SHOTS
    ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png`, animations: "disabled" })
    : undefined

test("a coach builds their own split and adds several exercises at once", async ({ page, studio }) => {
  await signIn(page, studio.coach, coachApp)
  await page.goto(`${coachApp}/workouts/new`)
  await page.getByLabel("Workout plan name").fill("My split")
  await press(page, "4")
  await press(page, "Push/Pull/Legs")
  await expect(page.getByLabel("Day 4")).toHaveValue("Push")
  await page.getByLabel("Day 4").fill("Arms & Abs")
  await expect(page.getByRole("button", { name: "Custom" })).toHaveAttribute("aria-pressed", "true")
  await shot(page, "details")
  await press(page, "Continue to days")

  // The list stays open, so several can be added in one go.
  await press(page, "Add exercise")
  const add = page.getByRole("button", { name: "Add", exact: true })
  await add.first().click()
  await add.first().click()
  await add.first().click()
  await expect(page.getByText("3 added to Day 1")).toBeVisible()
  await expect(page.getByRole("button", { name: "Add again" })).toHaveCount(3)
  await shot(page, "picker")

  // Every exercise can be reached, and the last one isn't cut off.
  await add.last().scrollIntoViewIfNeeded()
  await expect(add.last()).toBeInViewport({ ratio: 1 })
  await add.last().click()
  await press(page, "Done")
  await expect(page.getByText("Exercises (4)")).toBeVisible()
  await shot(page, "day")

  // Fewer days: empty ones go quietly, days with exercises only after asking.
  await press(page, "1. Details")
  await press(page, "3")
  await expect(page.getByLabel("Day 4")).toHaveCount(0)
  await press(page, "2. Days & exercises")
  await page.getByRole("button", { name: /^Day 2/ }).click()
  await press(page, "Add exercise")
  await add.first().click()
  await press(page, "Done")
  await press(page, "1. Details")
  await press(page, "1")
  await expect(page.getByText("Day 2 (1 exercise)")).toBeVisible()
  await shot(page, "confirm")
  await press(page, "Keep them")
  await expect(page.getByLabel("Day 3")).toBeVisible()

  await press(page, "3. Review")
  await expect(page.getByText("3 training days")).toBeVisible()
  await shot(page, "review")
  await press(page, "Save as Draft")
  await page.waitForURL((url) => !url.pathname.endsWith("/new"))

  const plan = check(
    await studio.admin
      .from("workout_plans")
      .select("days_per_week, workout_days(day_order, focus, is_rest_day)")
      .eq("coach_id", studio.coach.id)
      .eq("name", "My split")
      .single()
  )
  expect(plan.days_per_week).toBe(3)
  expect(
    plan.workout_days.sort((a, b) => a.day_order - b.day_order).map((day) => day.focus)
  ).toEqual(["Push", "Pull", "Legs"])
})

test("a day becomes a rest day, asking first if it has exercises", async ({ page, studio }) => {
  await signIn(page, studio.coach, coachApp)
  await page.goto(`${coachApp}/workouts/new`)
  await page.getByLabel("Workout plan name").fill("Rest")
  await press(page, "Continue to days")
  await page.getByLabel("Focus", { exact: true }).fill("Chest & Triceps")
  await press(page, "Add exercise")
  await page.getByRole("button", { name: "Add", exact: true }).first().click()
  await press(page, "Done")

  await page.getByRole("checkbox", { name: "Rest day" }).click()
  await press(page, "Keep them")
  await expect(page.getByText("Exercises (1)")).toBeVisible()
  await expect(page.getByLabel("Focus", { exact: true })).toHaveValue("Chest & Triceps")

  await page.getByRole("checkbox", { name: "Rest day" }).click()
  await press(page, "Remove")
  await expect(page.getByText("Rest day selected.")).toBeVisible()
  await press(page, "Continue to review")
  await expect(page.getByText("2 training days")).toBeVisible()
})

test("a coach adds several foods at once", async ({ page, studio }) => {
  await signIn(page, studio.coach, coachApp)
  await page.goto(`${coachApp}/diet-plans/new`)
  await page.getByLabel("Diet plan name").fill("Foods")
  await press(page, "Continue to meals")
  await page.getByRole("button", { name: /add food/i }).first().click()
  for (const index of [0, 1]) {
    await page.getByRole("button", { name: "Select", exact: true }).nth(index).click()
    await press(page, "Add food")
  }
  await expect(page.getByText(/^2 added to /)).toBeVisible()
  await shot(page, "foods")

  // Adding one from further down doesn't jump back to the top, even when it's
  // tapped before the browser has reported the scroll.
  const last = page.getByRole("button", { name: "Select", exact: true }).last()
  await last.evaluate((button: HTMLElement) => {
    button.scrollIntoView()
    button.click()
  })
  await press(page, "Add food")
  await expect(last).toBeInViewport()
  await press(page, "Done")
  await expect(page.getByText(/^Foods \(3\)/)).toBeVisible()
})

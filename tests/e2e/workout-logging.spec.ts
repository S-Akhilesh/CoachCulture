import type { Page } from "@playwright/test"

import { type Studio, check, expect, signIn, test } from "./fixtures"

const saved = (page: Page) => page.getByRole("status").filter({ hasText: "Saved" })

const tick = (page: Page, exercise: string, set: number) =>
  page.getByRole("checkbox", { name: `Mark ${exercise} set ${set} complete` }).click()

async function startWorkout(page: Page, studio: Studio) {
  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/workouts`)
  await page.getByRole("button", { name: "Start workout" }).click()
  await expect(page.getByText("Workout progress")).toBeVisible()
}

async function sessions({ admin, client }: Studio) {
  return check(
    await admin
      .from("workout_sessions")
      .select("status, notes, sets:exercise_set_logs(set_number, actual_reps, actual_weight, is_completed)")
      .eq("client_id", client.id)
  )
}

test("a client logs a workout and the coach sees it", async ({ page, studio, browser }) => {
  const [exercise] = studio.exercises
  await startWorkout(page, studio)
  await expect(page.getByRole("button", { name: "Tick a set to finish" })).toBeDisabled()

  await page.getByLabel(`${exercise} set 1 reps`).fill("11")
  await page.getByLabel(`${exercise} set 1 weight in kg`).fill("42.5")
  await tick(page, exercise, 1)
  await page.getByLabel("Session notes").fill("Felt strong")
  await expect(saved(page)).toBeVisible()

  await page.reload()
  await expect(page.getByLabel(`${exercise} set 1 weight in kg`)).toHaveValue("42.5")
  await expect(page.getByText("1/4 sets")).toBeVisible()

  // Finishing straight after an edit must include that edit.
  await tick(page, exercise, 2)
  await page.getByRole("button", { name: "Finish workout" }).click()
  await page.waitForURL(/\/workouts\/history\//)
  await expect(page.getByText("2/4 sets completed")).toBeVisible()
  await expect(page.getByText("11 reps × 42.5 kg")).toBeVisible()

  const [session, ...others] = await sessions(studio)
  expect(others).toHaveLength(0)
  expect(session).toMatchObject({ status: "completed", notes: "Felt strong" })
  expect(session.sets).toHaveLength(2)

  const coachPage = await (await browser.newContext()).newPage()
  await signIn(coachPage, studio.coach, "http://localhost:3000")
  await expect(coachPage.getByText("Completed Day 1")).toBeVisible()
})

test("a workout can be finished after the coach edits the plan", async ({ page, studio }) => {
  const [exercise] = studio.exercises
  await startWorkout(page, studio)
  await tick(page, exercise, 1)
  await expect(saved(page)).toBeVisible()

  await studio.saveWorkoutPlan("Plan B")
  await page.goto(`/${studio.client.id}/workouts`)
  await expect(page.getByRole("heading", { name: "Plan B" })).toBeVisible()
  await page.getByText("Unfinished workout from before your plan was updated").click()

  await tick(page, exercise, 2)
  await page.getByRole("button", { name: "Finish workout" }).click()
  await page.waitForURL(/\/workouts\/history\//)
  // Next.js keeps the page we came from hidden, with the same text on it.
  const shown = (text: string) => page.getByText(text).filter({ visible: true })
  await expect(shown("Plan A")).toBeVisible()
  await expect(shown(exercise)).toBeVisible()
  await expect(shown("2/4 sets completed")).toBeVisible()
})

test("a failed save keeps the edit and can be retried", async ({ page, studio, context }) => {
  const [exercise] = studio.exercises
  await startWorkout(page, studio)

  await context.setOffline(true)
  await tick(page, exercise, 1)
  await expect(page.getByText("Couldn't save.", { exact: false })).toBeVisible()
  expect((await sessions(studio))[0].sets).toHaveLength(0)

  await context.setOffline(false)
  await page.getByRole("button", { name: "Try again" }).click()
  await expect(saved(page)).toBeVisible()
  expect((await sessions(studio))[0].sets).toMatchObject([{ set_number: 1, is_completed: true }])
})

test("a discarded workout stays out of the history", async ({ page, studio }) => {
  await startWorkout(page, studio)
  await page.getByRole("button", { name: "Discard workout" }).click()
  await page.getByRole("button", { name: "Discard", exact: true }).click()
  await page.waitForURL(/\/workouts$/)

  await page.goto(`/${studio.client.id}/workouts/history`)
  await expect(page.getByText("No completed sessions yet")).toBeVisible()
  expect((await sessions(studio)).map((item) => item.status)).toEqual(["abandoned"])
})

test("another client can't open someone else's workouts", async ({ page, studio }) => {
  const other = await studio.addClient()
  await signIn(page, other)
  await page.goto(`/${studio.client.id}/workouts`)
  await expect(page).not.toHaveURL(new RegExp(studio.client.id))
})

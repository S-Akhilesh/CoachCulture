import type { Page } from "@playwright/test"

import { check, expect, signIn, test } from "./fixtures"

const coachApp = "http://localhost:3000"
const video = "aqz-KE-bpKQ"

/** Keeps the tests off YouTube. */
const stubPlayer = (page: Page) =>
  page.route("https://www.youtube-nocookie.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "player" })
  )

test("a coach adds a demo video and their client watches it", async ({ page, studio, browser }) => {
  const [exercise, other] = studio.exercises
  const { workout_plan_id: planId } = check(
    await studio.admin
      .from("workout_assignments")
      .select("workout_plan_id")
      .eq("client_id", studio.client.id)
      .single()
  )

  const coach = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage()
  await stubPlayer(coach)
  await signIn(coach, studio.coach, coachApp)
  await coach.goto(`${coachApp}/workouts/${planId}`)
  await coach.getByRole("button", { name: `Add ${exercise} video` }).click()

  const link = coach.getByLabel("YouTube link")
  await link.fill("https://vimeo.com/123456")
  await expect(coach.getByText("Paste a link to one YouTube video.")).toBeVisible()
  await expect(coach.getByRole("button", { name: "Save video" })).toBeDisabled()
  await link.fill(`https://www.youtube.com/watch?v=${video}&t=1m5s`)
  await expect(coach.getByTitle(`${exercise} preview`)).toBeVisible()
  await coach.getByRole("button", { name: "Save video" }).click()
  await expect(coach.getByRole("button", { name: `Change ${exercise} video` })).toBeVisible()

  // The plan was already assigned; the client gets the video without a new version.
  await stubPlayer(page)
  await signIn(page, studio.client)
  await page.goto(`/${studio.client.id}/workouts`)
  await page.getByRole("button", { name: `Watch ${exercise} demo` }).click()
  await expect(page.getByTitle(`${exercise} demo`)).toHaveAttribute(
    "src",
    new RegExp(`^https://www\\.youtube-nocookie\\.com/embed/${video}\\?.*start=65`)
  )
  await page.getByRole("button", { name: "Close" }).click()

  // Watching during a workout keeps what's been typed.
  await page.getByRole("button", { name: "Start workout" }).click()
  await page.getByLabel(`${exercise} set 1 weight in kg`).fill("40")
  await page.getByRole("button", { name: `Watch ${exercise} demo` }).click()
  await expect(page.getByTitle(`${exercise} demo`)).toBeVisible()
  await page.getByRole("button", { name: "Close" }).click()
  await expect(page.getByTitle(`${exercise} demo`)).toHaveCount(0)
  await expect(page.getByLabel(`${exercise} set 1 weight in kg`)).toHaveValue("40")

  // Without a video there are the written steps and a search.
  await page.getByRole("button", { name: `How to do ${other}` }).click()
  await expect(page.getByRole("button", { name: "Find a video on YouTube" })).toHaveAttribute(
    "href",
    /^https:\/\/www\.youtube\.com\/results\?search_query=how%20to%20do%20/
  )

  await coach.getByRole("button", { name: `Change ${exercise} video` }).click()
  await coach.getByRole("button", { name: "Remove video" }).click()
  await expect(coach.getByRole("button", { name: `Add ${exercise} video` })).toBeVisible()
  await page.reload()
  await expect(page.getByRole("button", { name: `How to do ${exercise}` })).toBeVisible()
})

test("a video added from the exercise library is there next time", async ({ page, studio }) => {
  const [exercise] = studio.exercises
  await stubPlayer(page)
  await signIn(page, studio.coach, coachApp)
  await page.goto(`${coachApp}/workouts/new`)
  await page.getByLabel("Workout plan name").fill("Video plan")
  await page.getByRole("button", { name: "Continue to days" }).click()
  await page.getByRole("button", { name: /add exercise/i }).first().click()
  await page.getByPlaceholder("Search exercises...").fill(exercise)
  await page.getByRole("button", { name: `Add ${exercise} video` }).click()
  await page.getByLabel("YouTube link").fill(`youtu.be/${video}`)
  await page.getByRole("button", { name: "Save video" }).click()

  // Back in the library, which kept the search.
  await expect(page.getByRole("button", { name: `Change ${exercise} video` })).toBeVisible()
  await expect(page.getByPlaceholder("Search exercises...")).toHaveValue(exercise)
  expect(
    check(await studio.admin.from("exercise_videos").select("youtube_id").eq("coach_id", studio.coach.id))
  ).toEqual([{ youtube_id: video }])
})

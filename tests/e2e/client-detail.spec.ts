import { randomBytes } from "node:crypto"

import { type Studio, check, expect, signIn, test } from "./fixtures"

const coachApp = "http://localhost:3000"

/** A finished workout, a meal and two weights, as the client app stores them. */
async function logActivity({ admin, client }: Studio) {
  const assignment = check(
    await admin
      .from("workout_assignments")
      .select("id, revision:workout_plan_revisions!inner(days:workout_revision_days(id, day_name, exercises:workout_revision_exercises(id, exercise_order)))")
      .eq("client_id", client.id)
      .single()
  ) as unknown as {
    id: string
    revision: { days: { id: string; day_name: string; exercises: { id: string; exercise_order: number }[] }[] }
  }
  const day = assignment.revision.days.find((item) => item.day_name === "Day 1")!
  const [first] = day.exercises.sort((a, b) => a.exercise_order - b.exercise_order)
  const session = check(
    await admin
      .from("workout_sessions")
      .insert({
        client_id: client.id,
        workout_assignment_id: assignment.id,
        workout_revision_day_id: day.id,
        status: "completed",
        started_at: new Date(Date.now() - 3_600_000).toISOString(),
        completed_at: new Date().toISOString(),
        notes: "Knee felt fine",
      })
      .select("id")
      .single()
  )
  check(
    await admin
      .from("exercise_set_logs")
      .insert({
        workout_session_id: session.id,
        workout_revision_exercise_id: first.id,
        set_number: 1,
        actual_reps: 11,
        actual_weight: 42.5,
        is_completed: true,
      })
      .select("id")
  )

  const diet = check(
    await admin
      .from("diet_assignments")
      .select("id, revision:diet_plan_revisions!inner(meals:diet_revision_meals(id, name, foods:diet_revision_food_items(id, food_id)))")
      .eq("client_id", client.id)
      .single()
  ) as unknown as {
    id: string
    revision: { meals: { id: string; name: string; foods: { id: string; food_id: string }[] }[] }
  }
  const meal = diet.revision.meals.find((item) => item.name === "Breakfast")!
  const log = check(
    await admin
      .from("meal_logs")
      .insert({
        client_id: client.id,
        diet_assignment_id: diet.id,
        diet_revision_meal_id: meal.id,
        log_date: new Date().toISOString().slice(0, 10),
        status: "completed",
      })
      .select("id")
      .single()
  )
  check(
    await admin
      .from("meal_log_items")
      .insert({
        meal_log_id: log.id,
        diet_revision_food_item_id: meal.foods[0].id,
        food_id: meal.foods[0].food_id,
        actual_quantity: 3,
      })
      .select("id")
  )

  check(
    await admin
      .from("progress_entries")
      .insert([
        { client_id: client.id, recorded_at: "2026-01-05T12:00:00Z", body_weight: 80, waist: 90, notes: "Start" },
        { client_id: client.id, recorded_at: "2026-02-05T12:00:00Z", body_weight: 78.5, notes: "" },
      ])
      .select("id")
  )
}

test("a coach opens a client and sees what they logged", async ({ page, studio }) => {
  await logActivity(studio)
  const [food] = studio.foods
  await signIn(page, studio.coach, coachApp)
  await expect(page.getByText(/Logged weight: (80|78.5) kg/)).toBeVisible()
  await expect(page.getByText("Logged Breakfast")).toBeVisible()

  await page.goto(`${coachApp}/clients`)
  await page.getByRole("link", { name: /^Test client/ }).click()
  await page.waitForURL(`${coachApp}/clients/${studio.client.id}`)
  await expect(page.getByText("Plan A", { exact: true })).toBeVisible()

  await expect(page.getByText("1/4 sets")).toBeVisible()
  await expect(page.getByText("11 reps × 42.5 kg")).toBeVisible()
  await expect(page.getByText("Skipped")).toHaveCount(3)
  await expect(page.getByText("Knee felt fine")).toBeVisible()

  await page.getByRole("tab", { name: "Meals" }).click()
  await expect(page.getByText(`${food.calories * 3} / 2000 kcal`)).toBeVisible()
  await expect(page.getByText("(planned 2)")).toBeVisible()

  await page.getByRole("tab", { name: "Progress" }).click()
  await expect(page.getByText("-1.5 kg")).toBeVisible()
  await expect(page.getByText("Waist 90 cm")).toBeVisible()
  await expect(page.locator(".recharts-line-dot")).toHaveCount(2)
})

test("a coach edits a client's details from their page", async ({ page, studio }) => {
  await signIn(page, studio.coach, coachApp)
  await page.goto(`${coachApp}/clients/${studio.client.id}`)
  await expect(page.getByText("No workouts logged yet.")).toBeVisible()
  await page.getByRole("button", { name: "Edit details" }).click()
  await page.getByLabel("Private notes").fill("Prefers mornings")
  await page.getByRole("button", { name: "Save changes" }).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  await expect(page.getByText("Prefers mornings")).toBeVisible()
})

test("a coach can't open another coach's client", async ({ page, studio }) => {
  await logActivity(studio)
  const { admin } = studio
  const rival = { email: `rival-${randomBytes(6).toString("hex")}@example.com`, password: randomBytes(12).toString("hex") }
  const { user } = check(await admin.auth.admin.createUser({ ...rival, email_confirm: true }))
  check(await admin.rpc("admin_set_user_role", { p_user_id: user!.id, p_role: "coach" }))

  await signIn(page, { ...rival, id: user!.id }, coachApp)
  for (const id of [studio.client.id, "nonsense"]) {
    await page.goto(`${coachApp}/clients/${id}`)
    await expect(page.getByText("Client not found")).toBeVisible()
  }

  // Taking the client over shows their weights, but not the old coach's plans.
  check(
    await admin
      .from("coach_clients")
      .update({ coach_id: user!.id })
      .eq("client_id", studio.client.id)
      .select("id")
  )
  await page.goto(`${coachApp}/clients/${studio.client.id}`)
  await expect(page.getByText("No workouts logged yet.")).toBeVisible()
  await page.getByRole("tab", { name: "Meals" }).click()
  await expect(page.getByText("No meals logged in the last 30 days.")).toBeVisible()
  await page.getByRole("tab", { name: "Progress" }).click()
  await expect(page.getByText("-1.5 kg")).toBeVisible()
})

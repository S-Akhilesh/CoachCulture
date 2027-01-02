import { check, expect, signIn, test } from "./fixtures"

const coachApp = "http://localhost:3000"

test("a coach adds, edits and deletes a custom exercise", async ({ page, studio }) => {
  await signIn(page, studio.coach, coachApp)
  await page.goto(`${coachApp}/workouts/new`)
  await page.getByLabel("Workout plan name").fill("Custom plan")
  await page.getByRole("button", { name: "Continue to days" }).click()
  await page.getByRole("button", { name: /add exercise/i }).first().click()

  await page.getByRole("button", { name: "Add custom exercise" }).click()
  await page.getByLabel("Exercise name").fill("Sled Push")
  await page.getByLabel("Category").fill("Conditioning")
  await page.getByRole("button", { name: "Add exercise", exact: true }).last().click()

  // The new category becomes a filter, and the exercise is marked as the coach's.
  await expect(page.getByRole("button", { name: "Conditioning" })).toBeVisible()
  await expect(page.getByText("Conditioning · None")).toBeVisible()

  await page.getByRole("button", { name: "Edit Sled Push" }).click()
  await page.getByLabel("Exercise name").fill("Heavy Sled Push")
  await page.getByRole("button", { name: "Save changes" }).click()
  await page.getByRole("button", { name: "Add", exact: true }).click()
  await expect(page.getByText("1 added to Day 1")).toBeVisible()
  await page.getByRole("button", { name: "Done" }).click()
  await page.getByRole("button", { name: "Continue to review" }).click()
  await page.getByRole("button", { name: /save (as )?draft/i }).click()
  await page.waitForURL((url) => !url.pathname.endsWith("/new"))

  const rows = async () =>
    check(
      await studio.admin
        .from("exercises")
        .select("name, muscle_group")
        .eq("owner_coach_id", studio.coach.id)
    )
  expect(await rows()).toEqual([{ name: "Heavy Sled Push", muscle_group: "Conditioning" }])

  // In use, so it can't be deleted.
  await page.goto(`${coachApp}/workouts/new`)
  await page.getByLabel("Workout plan name").fill("Another")
  await page.getByRole("button", { name: "Continue to days" }).click()
  await page.getByRole("button", { name: /add exercise/i }).first().click()
  await page.getByPlaceholder("Search exercises...").fill("Heavy Sled")
  await page.getByRole("button", { name: "Edit Heavy Sled Push" }).click()
  await page.getByRole("button", { name: "Delete exercise" }).click()
  await page.getByRole("button", { name: "Yes, delete it" }).click()
  await expect(page.getByText("so it can't be deleted")).toBeVisible()
  expect(await rows()).toHaveLength(1)
})

test("a coach adds a custom food with macros and micros", async ({ page, studio }) => {
  await signIn(page, studio.coach, coachApp)
  await page.goto(`${coachApp}/diet-plans/new`)
  await page.getByLabel("Diet plan name").fill("Custom diet")
  await page.getByRole("button", { name: "Continue to meals" }).click()
  await page.getByRole("button", { name: /add food/i }).first().click()

  const add = async (name: string) => {
    await page.getByRole("button", { name: "Add custom food" }).click()
    await page.getByLabel("Food name").fill(name)
    await page.getByLabel("Calories (kcal)").fill("133")
    await page.getByLabel("Protein (g)").fill("3.5")
    await page.getByLabel("Carbs (g)").fill("24")
    await page.getByLabel("Fat (g)", { exact: true }).fill("2")
    await page.getByLabel("Iron (mg)").fill("3.9")
    await page.getByRole("button", { name: "Add food", exact: true }).last().click()
  }
  await add("Ragi Dosa")
  await expect(page.getByText("133 kcal · P 3.5g · C 24g · F 2g")).toBeVisible()

  await add("ragi dosa")
  await expect(page.getByText("You already have a custom food with that name.")).toBeVisible()
  await page.getByRole("button", { name: "Cancel" }).click()

  await page.getByRole("button", { name: "Select", exact: true }).click()
  await page.getByLabel("Quantity (servings)").fill("2")
  await expect(page.getByText("Iron 7.8 mg")).toBeVisible()

  expect(
    check(
      await studio.admin
        .from("foods")
        .select("name, serving_size, serving_unit, micronutrients")
        .eq("owner_coach_id", studio.coach.id)
    )
  ).toEqual([
    { name: "Ragi Dosa", serving_size: 100, serving_unit: "g", micronutrients: { iron: 3.9 } },
  ])

  await page.getByRole("button", { name: "Back" }).last().click()
  await page.getByRole("button", { name: "Edit Ragi Dosa" }).click()
  await expect(page.getByLabel("Iron (mg)")).toHaveValue("3.9")
  await page.getByRole("button", { name: "Delete food" }).click()
  await page.getByRole("button", { name: "Yes, delete it" }).click()
  await expect(page.getByText("Deleted from your library")).toBeVisible()
  await page.getByPlaceholder("Search foods...").fill("Ragi Dosa")
  await expect(page.getByText("No foods match your search.")).toBeVisible()
})

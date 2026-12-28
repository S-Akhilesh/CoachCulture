import assert from "node:assert/strict"
import { test } from "node:test"

import type { DietPlan } from "@formfit/shared/diet-plans-data"
import {
  type ProgressEntry,
  type SavedMealLog,
  type WorkoutSession,
  getDailyMealLogNutrition,
  formatSessionDate,
  getSessionProgress,
  getWeightPoints,
  getWeightTrend,
  groupMealsByDay,
  localDateString,
  mergeSavedMeals,
  parseTargetReps,
  validateProgressEntry,
  wasDayCompletedToday,
} from "@formfit/shared/portal-data"

const food = (id: string, quantity: number) => ({
  id,
  foodId: `food-${id}`,
  name: id,
  servingSize: "100 g",
  quantity,
  baseCalories: 100,
  baseProtein: 10,
  baseCarbs: 5,
  baseFat: 2,
  notes: "",
})

const plan = {
  id: "plan",
  meals: [
    { id: "breakfast", name: "Breakfast", timing: "8:00", notes: "", foods: [food("oats", 2), food("milk", 1)] },
    { id: "lunch", name: "Lunch", timing: "13:00", notes: "", foods: [food("rice", 3)] },
  ],
} as unknown as DietPlan

const saved = (over: Partial<SavedMealLog>): SavedMealLog => ({
  date: "2026-12-28",
  mealId: "breakfast",
  mealName: "Breakfast",
  timing: "8:00",
  eaten: true,
  foods: [{ foodItemId: "oats", actualQuantity: 0.5 }] as SavedMealLog["foods"],
  ...over,
})

test("the target is the first number in a reps range", () => {
  assert.equal(parseTargetReps("8-12"), 8)
  assert.equal(parseTargetReps("10/leg"), 10)
  assert.equal(parseTargetReps("AMRAP"), 10)
})

test("dates use the local calendar day, not UTC", () => {
  // 00:30 local time is still the previous day in UTC east of Greenwich.
  assert.equal(localDateString(new Date(2026, 0, 5, 0, 30)), "2026-01-05")
  assert.equal(localDateString(new Date(2026, 0, 5, 23, 30)), "2026-01-05")
})

test("saved servings replace the prescribed ones, the rest stay as planned", () => {
  const [breakfast, lunch] = mergeSavedMeals(plan, "2026-12-28", [saved({})])
  assert.equal(breakfast.eaten, true)
  assert.deepEqual(breakfast.foods.map((item) => item.actualQuantity), [0.5, 1])
  assert.equal(lunch.eaten, false)
})

test("logs from another day or an older plan version aren't mixed in", () => {
  const meals = mergeSavedMeals(plan, "2026-12-28", [
    saved({ date: "2026-12-27" }),
    saved({ mealId: "old-breakfast" }),
  ])
  assert.ok(meals.every((meal) => !meal.eaten))
})

test("only eaten meals count towards the day", () => {
  const meals = mergeSavedMeals(plan, "2026-12-28", [saved({})])
  assert.deepEqual(getDailyMealLogNutrition({ meals }), {
    calories: 150,
    protein: 15,
    carbs: 7.5,
    fat: 3,
  })
  assert.equal(getDailyMealLogNutrition(null).calories, 0)
})

const session = (over: Partial<WorkoutSession>) =>
  ({
    clientId: "me",
    dayId: "day",
    status: "completed",
    startedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
    exercises: [
      { completed: true, sets: [{ completed: true }, { completed: true }] },
      { completed: false, sets: [{ completed: true }, { completed: false }] },
    ],
    ...over,
  }) as unknown as WorkoutSession

test("progress counts ticked sets", () => {
  const progress = getSessionProgress(session({}))
  assert.equal(progress.completedSets, 3)
  assert.equal(progress.totalSets, 4)
  assert.equal(progress.percent, 75)
})

test("a day is done today only when this client finished it today", () => {
  const yesterday = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()
  assert.equal(wasDayCompletedToday([session({})], "day", "me"), true)
  assert.equal(wasDayCompletedToday([session({ status: "in_progress" })], "day", "me"), false)
  assert.equal(wasDayCompletedToday([session({ clientId: "other" })], "day", "me"), false)
  assert.equal(
    wasDayCompletedToday([session({ startedAt: yesterday, completedAt: yesterday })], "day", "me"),
    false
  )
})

const entry = (over: Partial<ProgressEntry> = {}): ProgressEntry => ({
  id: "pe-1",
  clientId: "me",
  date: "2026-12-20",
  weight: 72.5,
  waist: null,
  chest: null,
  hips: null,
  notes: "",
  createdAt: "2026-12-20T08:00:00Z",
  ...over,
})

test("a date without a time shows as that same day everywhere", () => {
  assert.match(formatSessionDate("2026-12-20"), /Dec 20/)
})

test("progress entries are checked before saving", () => {
  assert.equal(validateProgressEntry(entry(), "2026-12-28"), null)
  assert.match(validateProgressEntry(entry({ date: "2026-12-29" }), "2026-12-28")!, /future/)
  assert.match(validateProgressEntry(entry({ date: "soon" }), "2026-12-28")!, /valid date/)
  assert.match(validateProgressEntry(entry({ weight: 0 }), "2026-12-28")!, /weight/)
  assert.match(validateProgressEntry(entry({ weight: NaN }), "2026-12-28")!, /weight/)
  assert.match(validateProgressEntry(entry({ waist: 900 }), "2026-12-28")!, /Measurements/)
})

test("the trend runs from the oldest to the newest entry, even within a day", () => {
  const entries = [
    entry({ weight: 70, createdAt: "2026-12-20T20:00:00Z" }),
    entry({ weight: 74, createdAt: "2026-12-20T07:00:00Z" }),
  ]
  assert.equal(getWeightTrend(entries)?.delta, -4)
  assert.equal(getWeightTrend(entries.slice(1)), null)
})

test("meals are grouped by day, newest first, without the ones not eaten", () => {
  const meal = (date: string, mealId: string, eaten: boolean, actualQuantity = 1): SavedMealLog => ({
    date,
    mealId,
    mealName: mealId,
    timing: "",
    eaten,
    calorieTarget: 2000,
    foods: [
      {
        foodItemId: mealId,
        name: mealId,
        servingSize: "100 g",
        prescribedQuantity: 1,
        actualQuantity,
        baseCalories: 100,
        baseProtein: 10,
        baseCarbs: 5,
        baseFat: 2,
      },
    ],
  })
  const days = groupMealsByDay([
    meal("2026-01-01", "breakfast", true),
    meal("2026-01-02", "breakfast", true, 2),
    meal("2026-01-03", "breakfast", false),
    meal("2026-01-02", "lunch", true),
  ])
  assert.deepEqual(
    days.map((day) => [day.date, day.meals.length, day.nutrition.calories, day.calorieTarget]),
    [
      ["2026-01-02", 2, 300, 2000],
      ["2026-01-01", 1, 100, 2000],
    ]
  )
})

test("weight chart points run oldest to newest", () => {
  const entry = (date: string, weight: number) => ({ date, weight, createdAt: date }) as ProgressEntry
  assert.deepEqual(
    getWeightPoints([entry("2026-01-09", 79), entry("2026-01-02", 81)]).map((point) => point.weight),
    [81, 79]
  )
})

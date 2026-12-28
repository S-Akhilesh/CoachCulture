import "server-only"

import { type SavedMealLog } from "../portal-data"
import { createClient } from "../supabase/server"
import { formatServing } from "../coach/libraries"

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * What a client logged around now. "Today" depends on their time zone, which
 * only the browser knows, so this covers yesterday to tomorrow in UTC and the
 * page picks its own day.
 */
export async function getRecentMealLogs(
  clientId: string
): Promise<SavedMealLog[]> {
  return getMealLogs(clientId, { days: 1 })
}

/** Meals from `days` ago on, in plan order. */
export async function getMealLogs(
  clientId: string,
  {
    days,
    coachId,
  }: {
    days: number
    /** Only meals from plans this coach assigned. */
    coachId?: string
  }
): Promise<SavedMealLog[]> {
  const supabase = await createClient()
  let query = supabase
    .from("meal_logs")
    .select(
      `
      log_date, status,
      assignment:diet_assignments!inner ( coach_id ),
      meal:diet_revision_meals!inner (
        id, name, timing, meal_order,
        revision:diet_plan_revisions ( daily_calories )
      ),
      items:meal_log_items (
        diet_revision_food_item_id, actual_quantity,
        prescribed:diet_revision_food_items ( quantity, item_order ),
        food:foods ( name, serving_size, serving_unit, calories, protein, carbohydrates, fat )
      )
    `
    )
    .eq("client_id", clientId)
    .gte("log_date", new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10))

  if (coachId) query = query.eq("assignment.coach_id", coachId)

  const { data, error } = await query

  if (error) throw new Error(error.message)

  return [...data]
    .sort((a, b) => a.meal.meal_order - b.meal.meal_order)
    .map((row) => ({
      date: row.log_date,
      mealId: row.meal.id,
      mealName: row.meal.name,
      timing: row.meal.timing,
      eaten: row.status === "completed",
      calorieTarget: Number(row.meal.revision?.daily_calories ?? 0) || null,
      foods: [...row.items]
        .sort(
          (a, b) =>
            (a.prescribed?.item_order ?? 0) - (b.prescribed?.item_order ?? 0)
        )
        .map((item) => ({
          foodItemId: item.diet_revision_food_item_id,
          name: item.food?.name ?? "Unknown food",
          servingSize: item.food
            ? formatServing(Number(item.food.serving_size), item.food.serving_unit)
            : "",
          prescribedQuantity: Number(item.prescribed?.quantity ?? 0),
          actualQuantity: Number(item.actual_quantity),
          baseCalories: Math.round(Number(item.food?.calories ?? 0)),
          baseProtein: Number(item.food?.protein ?? 0),
          baseCarbs: Number(item.food?.carbohydrates ?? 0),
          baseFat: Number(item.food?.fat ?? 0),
        })),
    }))
}

import "server-only"

import type { DietGoal, DietMeal, DietPlan } from "../diet-plans-data"
import { createClient } from "../supabase/server"
import { formatServing } from "./libraries"

/**
 * Coach diet plans: the editable workspace (diet_plans, _meals, _food_items)
 * plus each plan's active assignments. Runs with the coach's session, so
 * row-level security limits it to their own plans.
 */

const PLAN_SELECT = `
  id, name, goal, description, status, updated_at,
  daily_calories, protein_target, carbs_target, fat_target,
  meals:diet_meals (
    id, name, meal_order, timing, notes,
    foods:diet_food_items (
      id, item_order, quantity, coach_notes,
      food:foods ( id, name, serving_size, serving_unit, calories, protein, carbohydrates, fat )
    )
  ),
  assignments:diet_assignments ( client_id, status )
`

type PlanRow = {
  id: string
  name: string
  goal: string
  description: string
  status: "draft" | "active"
  updated_at: string
  daily_calories: number | null
  protein_target: number | null
  carbs_target: number | null
  fat_target: number | null
  meals: {
    id: string
    name: string
    meal_order: number
    timing: string
    notes: string
    foods: {
      id: string
      item_order: number
      quantity: number
      coach_notes: string
      food: {
        id: string
        name: string
        serving_size: number
        serving_unit: string
        calories: number
        protein: number
        carbohydrates: number
        fat: number
      } | null
    }[]
  }[]
  assignments: { client_id: string; status: string }[]
}

function toDietPlan(row: PlanRow): DietPlan {
  const meals: DietMeal[] = [...row.meals]
    .sort((a, b) => a.meal_order - b.meal_order)
    .map((meal) => ({
      id: meal.id,
      name: meal.name,
      timing: meal.timing,
      notes: meal.notes,
      foods: [...meal.foods]
        .sort((a, b) => a.item_order - b.item_order)
        .map((item) => ({
          id: item.id,
          foodId: item.food?.id ?? "",
          name: item.food?.name ?? "Unknown food",
          servingSize: item.food
            ? formatServing(Number(item.food.serving_size), item.food.serving_unit)
            : "",
          quantity: Number(item.quantity),
          baseCalories: Math.round(Number(item.food?.calories ?? 0)),
          baseProtein: Number(item.food?.protein ?? 0),
          baseCarbs: Number(item.food?.carbohydrates ?? 0),
          baseFat: Number(item.food?.fat ?? 0),
          notes: item.coach_notes,
        })),
    }))

  return {
    id: row.id,
    name: row.name,
    // Stored as text; the builder offers a fixed list.
    goal: row.goal as DietGoal,
    description: row.description,
    calorieTarget: Number(row.daily_calories ?? 0),
    proteinTarget: Number(row.protein_target ?? 0),
    carbsTarget: Number(row.carbs_target ?? 0),
    fatTarget: Number(row.fat_target ?? 0),
    status: row.status,
    meals,
    assignedClientIds: row.assignments
      .filter((assignment) => assignment.status === "active")
      .map((assignment) => assignment.client_id),
    updatedAt: row.updated_at.slice(0, 10),
  }
}

export async function listDietPlans(coachId: string): Promise<DietPlan[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("diet_plans")
    .select(PLAN_SELECT)
    .eq("coach_id", coachId)
    .is("archived_at", null)
    .order("updated_at", { ascending: false })
    .overrideTypes<PlanRow[], { merge: false }>()

  if (error) throw new Error(error.message)
  return data.map(toDietPlan)
}

export async function getDietPlan(
  coachId: string,
  planId: string
): Promise<DietPlan | null> {
  if (!/^[0-9a-f-]{36}$/i.test(planId)) return null

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("diet_plans")
    .select(PLAN_SELECT)
    .eq("coach_id", coachId)
    .eq("id", planId)
    .is("archived_at", null)
    .overrideTypes<PlanRow[], { merge: false }>()

  if (error) throw new Error(error.message)
  const row = data[0]
  return row ? toDietPlan(row) : null
}

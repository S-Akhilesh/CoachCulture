import "server-only"

import { formatServing } from "../coach/libraries"
import type { DietGoal, DietPlan } from "../diet-plans-data"
import { pickVideo } from "../exercise-demos"
import { createClient } from "../supabase/server"
import type { WorkoutGoal, WorkoutPlan } from "../workouts-data"

/**
 * The plans a client currently follows. Clients never read the coach's
 * editable workspace: each active assignment points at an immutable published
 * revision, and row-level security limits these reads to the client's own
 * assignments.
 *
 * `id` is the plan's id; day, exercise, meal and food ids are revision row ids,
 * which is what workout and meal logs reference.
 */

export async function getActiveWorkoutPlan(
  clientId: string
): Promise<WorkoutPlan | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("workout_assignments")
    .select(
      `
      workout_plan_id, coach_id,
      revision:workout_plan_revisions!inner (
        name, goal, description, published_at,
        days:workout_revision_days (
          id, day_name, day_order, focus, is_rest_day,
          exercises:workout_revision_exercises (
            id, exercise_order, sets, reps, rest_seconds, coach_notes,
            exercise:exercises (
              id, name, muscle_group, equipment, instructions,
              videos:exercise_videos ( coach_id, youtube_id, start_seconds )
            )
          )
        )
      )
    `
    )
    .eq("client_id", clientId)
    .eq("status", "active")
    .maybeSingle()

  if (error) throw new Error(error.message)
  if (!data) return null

  const { revision } = data
  const days = [...revision.days]
    .sort((a, b) => a.day_order - b.day_order)
    .map((day) => ({
      id: day.id,
      name: day.day_name,
      focus: day.focus || (day.is_rest_day ? "Rest / Recovery" : "Full Body"),
      isRestDay: day.is_rest_day,
      exercises: [...day.exercises]
        .sort((a, b) => a.exercise_order - b.exercise_order)
        .map((item) => ({
          id: item.id,
          libraryExerciseId: item.exercise?.id ?? "",
          name: item.exercise?.name ?? "Unknown exercise",
          muscleGroup: item.exercise?.muscle_group || "Other",
          equipment: item.exercise?.equipment || "None",
          sets: item.sets,
          reps: item.reps,
          restSeconds: item.rest_seconds ?? 0,
          notes: item.coach_notes,
          demo: {
            video: pickVideo(item.exercise?.videos, data.coach_id),
            instructions: item.exercise?.instructions ?? "",
          },
        })),
    }))

  return {
    id: data.workout_plan_id,
    name: revision.name,
    goal: revision.goal as WorkoutGoal,
    description: revision.description,
    // Revisions don't store the coach's days-per-week figure.
    daysPerWeek: days.filter((day) => !day.isRestDay).length,
    status: "active",
    days,
    assignedClientIds: [clientId],
    updatedAt: revision.published_at.slice(0, 10),
  }
}

export async function getActiveDietPlan(
  clientId: string
): Promise<DietPlan | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("diet_assignments")
    .select(
      `
      diet_plan_id,
      revision:diet_plan_revisions!inner (
        name, goal, description, published_at,
        daily_calories, protein_target, carbs_target, fat_target,
        meals:diet_revision_meals (
          id, name, meal_order, timing, notes,
          foods:diet_revision_food_items (
            id, item_order, quantity, coach_notes,
            food:foods ( id, name, serving_size, serving_unit, calories, protein, carbohydrates, fat )
          )
        )
      )
    `
    )
    .eq("client_id", clientId)
    .eq("status", "active")
    .maybeSingle()

  if (error) throw new Error(error.message)
  if (!data) return null

  const { revision } = data
  return {
    id: data.diet_plan_id,
    name: revision.name,
    goal: revision.goal as DietGoal,
    description: revision.description,
    calorieTarget: Number(revision.daily_calories ?? 0),
    proteinTarget: Number(revision.protein_target ?? 0),
    carbsTarget: Number(revision.carbs_target ?? 0),
    fatTarget: Number(revision.fat_target ?? 0),
    status: "active",
    meals: [...revision.meals]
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
              ? formatServing(
                  Number(item.food.serving_size),
                  item.food.serving_unit
                )
              : "",
            quantity: Number(item.quantity),
            baseCalories: Math.round(Number(item.food?.calories ?? 0)),
            baseProtein: Number(item.food?.protein ?? 0),
            baseCarbs: Number(item.food?.carbohydrates ?? 0),
            baseFat: Number(item.food?.fat ?? 0),
            notes: item.coach_notes,
          })),
      })),
    assignedClientIds: [clientId],
    updatedAt: revision.published_at.slice(0, 10),
  }
}

/** The goal the coach set for this client, or "" when there isn't one. */
export async function getClientFitnessGoal(clientId: string): Promise<string> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("coach_clients")
    .select("fitness_goal")
    .eq("client_id", clientId)
    .eq("status", "active")
    .maybeSingle()

  if (error) throw new Error(error.message)
  return data?.fitness_goal ?? ""
}

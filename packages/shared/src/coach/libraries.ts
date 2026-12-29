import "server-only"

import type { FoodLibraryItem } from "../diet-plans-data"
import { type ExerciseVideo, pickVideo } from "../exercise-demos"
import { type Micronutrients, readMicronutrients } from "../library-items"
import { createClient } from "../supabase/server"
import type { ExerciseLibraryItem } from "../workouts-data"

/**
 * Exercise and food libraries: the shared catalogue (owner_coach_id IS NULL)
 * plus the signed-in coach's own items. Row-level security does the scoping,
 * so these must run with the coach's session.
 */

export type LibrarySource = "global" | "mine"

export type ExerciseLibraryEntry = ExerciseLibraryItem & {
  source: LibrarySource
  video: ExerciseVideo | null
}
export type FoodLibraryEntry = FoodLibraryItem & {
  source: LibrarySource
  servingAmount: number
  servingUnit: string
  micronutrients: Micronutrients
}

export async function listExerciseLibrary(
  coachId: string
): Promise<ExerciseLibraryEntry[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("exercises")
    .select("id, name, muscle_group, equipment, owner_coach_id, videos:exercise_videos ( coach_id, youtube_id, start_seconds )")
    .or(`owner_coach_id.is.null,owner_coach_id.eq.${coachId}`)
    .order("muscle_group")
    .order("name")

  if (error) throw new Error(error.message)

  return data.map((row) => ({
    id: row.id,
    name: row.name,
    muscleGroup: row.muscle_group || "Other",
    equipment: row.equipment || "None",
    source: row.owner_coach_id ? "mine" : "global",
    video: pickVideo(row.videos, coachId),
  }))
}

export function formatServing(size: number, unit: string): string {
  const amount = Number.isInteger(size) ? String(size) : String(Number(size.toFixed(2)))
  return `${amount} ${unit}`.trim()
}

export async function listFoodLibrary(coachId: string): Promise<FoodLibraryEntry[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("foods")
    .select(
      "id, name, serving_size, serving_unit, calories, protein, carbohydrates, fat, micronutrients, owner_coach_id"
    )
    .or(`owner_coach_id.is.null,owner_coach_id.eq.${coachId}`)
    .order("name")

  if (error) throw new Error(error.message)

  return data.map((row) => ({
    id: row.id,
    name: row.name,
    servingSize: formatServing(Number(row.serving_size), row.serving_unit),
    calories: Math.round(Number(row.calories)),
    protein: Number(row.protein),
    carbs: Number(row.carbohydrates),
    fat: Number(row.fat),
    servingAmount: Number(row.serving_size),
    servingUnit: row.serving_unit,
    micronutrients: readMicronutrients(row.micronutrients),
    source: row.owner_coach_id ? "mine" : "global",
  }))
}

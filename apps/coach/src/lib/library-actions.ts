"use server"

import { revalidatePath } from "next/cache"

import {
  type ExerciseInput,
  type FoodInput,
  parseExerciseInput,
  parseFoodInput,
} from "@formfit/shared/library-items"
import { parseYouTubeLink } from "@formfit/shared/exercise-demos"
import { reportError } from "@formfit/shared/monitoring/server"
import { createClient } from "@formfit/shared/supabase/server"

import {
  type PlanActionResult,
  SESSION_EXPIRED,
  UUID_RE,
  getCoachId,
} from "@/lib/plan-action-utils"

/**
 * A coach's own exercises and foods. The shared library (no owner) can't be
 * changed here: every query is limited to the coach's rows, as is row-level
 * security.
 */

type Kind = "exercise" | "food"

const gone = (kind: Kind) => ({
  ok: false as const,
  error: `This ${kind} is no longer in your library.`,
})

function failed(kind: Kind, error: { code?: string; message: string }) {
  if (error.code === "23505") {
    return { ok: false as const, error: `You already have a custom ${kind} with that name.` }
  }
  if (error.code === "23503") {
    return {
      ok: false as const,
      error: `This ${kind} is used in a plan or a client's history, so it can't be deleted.`,
    }
  }
  reportError("save library item", error)
  return { ok: false as const, error: "Something went wrong saving your changes. Try again." }
}

/** Adds an exercise, or changes one of the coach's own when given its id. */
export async function saveCustomExercise(
  id: string | null,
  input: ExerciseInput
): Promise<PlanActionResult> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (id !== null && !UUID_RE.test(String(id))) return gone("exercise")

  const parsed = parseExerciseInput(input)
  if (!parsed.ok) return parsed
  const row = {
    name: parsed.value.name,
    muscle_group: parsed.value.category,
    equipment: parsed.value.equipment,
  }

  const supabase = await createClient()
  const table = supabase.from("exercises")
  const { data, error } = id
    ? await table.update(row).eq("id", id).eq("owner_coach_id", coachId).select("id")
    : await table.insert({ ...row, owner_coach_id: coachId }).select("id")
  if (error) return failed("exercise", error)
  if (data.length === 0) return gone("exercise")

  if (id) revalidatePath("/workouts", "layout")
  return { ok: true }
}

/** Adds a food, or changes one of the coach's own when given its id. */
export async function saveCustomFood(
  id: string | null,
  input: FoodInput
): Promise<PlanActionResult> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (id !== null && !UUID_RE.test(String(id))) return gone("food")

  const parsed = parseFoodInput(input)
  if (!parsed.ok) return parsed
  const food = parsed.value
  const row = {
    name: food.name,
    serving_size: food.servingAmount,
    serving_unit: food.servingUnit,
    calories: food.calories,
    protein: food.protein,
    carbohydrates: food.carbs,
    fat: food.fat,
    micronutrients: food.micronutrients,
  }

  const supabase = await createClient()
  const table = supabase.from("foods")
  const { data, error } = id
    ? await table.update(row).eq("id", id).eq("owner_coach_id", coachId).select("id")
    : await table.insert({ ...row, owner_coach_id: coachId }).select("id")
  if (error) return failed("food", error)
  if (data.length === 0) return gone("food")

  if (id) revalidatePath("/diet-plans", "layout")
  return { ok: true }
}

/** Sets the coach's demo video for a shared or own exercise; an empty link removes it. */
export async function saveExerciseVideo(
  exerciseId: string,
  link: string
): Promise<PlanActionResult> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (!UUID_RE.test(String(exerciseId))) return gone("exercise")

  const supabase = await createClient()
  const table = supabase.from("exercise_videos")
  let error
  if (link === "") {
    ;({ error } = await table.delete().eq("coach_id", coachId).eq("exercise_id", exerciseId))
  } else {
    const video = parseYouTubeLink(link)
    if (!video) return { ok: false, error: "Paste a link to one YouTube video." }
    ;({ error } = await table.upsert({
      coach_id: coachId,
      exercise_id: exerciseId,
      youtube_id: video.id,
      start_seconds: video.start,
    }))
  }
  // Row-level security refuses exercises that aren't shared or the coach's own.
  if (error?.code === "42501" || error?.code === "23503") return gone("exercise")
  if (error) return failed("exercise", error)

  revalidatePath("/workouts", "layout")
  return { ok: true }
}

export async function deleteCustomItem(kind: Kind, id: string): Promise<PlanActionResult> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (!UUID_RE.test(String(id))) return gone(kind)

  const supabase = await createClient()
  const { data, error } = await supabase
    .from(kind === "food" ? "foods" : "exercises")
    .delete()
    .eq("id", id)
    .eq("owner_coach_id", coachId)
    .select("id")
  if (error) return failed(kind, error)
  if (data.length === 0) return gone(kind)
  return { ok: true }
}

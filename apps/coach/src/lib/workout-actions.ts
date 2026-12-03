"use server"

import { createClient } from "@formfit/shared/supabase/server"
import {
  type WorkoutPlanDraft,
  validateWorkoutPlanDraft,
} from "@formfit/shared/workouts-data"
import { getWorkoutPlan } from "@formfit/shared/coach/workouts"

import {
  type PlanActionResult,
  PLAN_GONE,
  SESSION_EXPIRED,
  UUID_RE,
  cleanClientIds,
  friendlyError,
  getCoachId,
  revalidatePlans,
} from "@/lib/plan-action-utils"

const revalidateWorkouts = (planId?: string) => revalidatePlans("/workouts", planId)

/** Rebuilds the draft from known fields only: server actions accept any POST body. */
function sanitizeDraft(input: WorkoutPlanDraft): WorkoutPlanDraft {
  const text = (value: unknown) => (typeof value === "string" ? value : "")
  const int = (value: unknown, fallback: number) => {
    const number = Number(value)
    return Number.isFinite(number) ? Math.round(number) : fallback
  }

  const days = Array.isArray(input?.days) ? input.days : []

  return {
    name: text(input?.name).trim(),
    goal: text(input?.goal).trim() as WorkoutPlanDraft["goal"],
    description: text(input?.description).trim(),
    daysPerWeek: int(input?.daysPerWeek, 3),
    status: "draft",
    assignedClientIds: [],
    days: days.map((day) => {
      const isRestDay = day?.isRestDay === true
      const exercises = Array.isArray(day?.exercises) ? day.exercises : []
      return {
        id: "",
        name: text(day?.name).trim(),
        focus: text(day?.focus).trim(),
        isRestDay,
        exercises: isRestDay
          ? []
          : exercises.map((exercise) => ({
              id: "",
              libraryExerciseId: text(exercise?.libraryExerciseId),
              name: text(exercise?.name),
              muscleGroup: "",
              equipment: "",
              sets: int(exercise?.sets, 3),
              reps: text(exercise?.reps).trim(),
              restSeconds: int(exercise?.restSeconds, 0),
              notes: text(exercise?.notes).trim(),
            })),
      }
    }),
  }
}

export async function saveWorkoutPlan(
  planId: string | null,
  input: WorkoutPlanDraft,
  publish: boolean
): Promise<PlanActionResult<{ id: string }>> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (planId !== null && !UUID_RE.test(planId)) {
    return { ok: false, error: PLAN_GONE }
  }

  const draft = sanitizeDraft(input)
  const problem = validateWorkoutPlanDraft(draft)
  if (problem) return { ok: false, error: problem }

  for (const day of draft.days) {
    for (const exercise of day.exercises) {
      if (!UUID_RE.test(exercise.libraryExerciseId)) {
        return {
          ok: false,
          error: `${exercise.name || "An exercise"} isn't from your library. Remove it and add it again.`,
        }
      }
    }
  }

  const payload = {
    name: draft.name,
    goal: draft.goal,
    description: draft.description,
    daysPerWeek: draft.daysPerWeek,
    days: draft.days.map((day, index) => ({
      name: day.name || `Day ${index + 1}`,
      focus: day.focus,
      isRestDay: day.isRestDay,
      exercises: day.exercises.map((exercise) => ({
        exerciseId: exercise.libraryExerciseId,
        sets: exercise.sets,
        reps: exercise.reps,
        restSeconds: exercise.restSeconds,
        notes: exercise.notes,
      })),
    })),
  }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("save_workout_plan", {
    p_plan_id: planId,
    p_plan: payload,
    p_publish: publish === true,
  })

  if (error || !data) return { ok: false, error: friendlyError(error?.message ?? "no id") }

  revalidateWorkouts(data)
  return { ok: true, data: { id: data } }
}

export async function duplicateWorkoutPlan(
  planId: string
): Promise<PlanActionResult<{ id: string; name: string }>> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (!UUID_RE.test(planId)) return { ok: false, error: "This plan no longer exists." }

  const source = await getWorkoutPlan(coachId, planId).catch(() => null)
  if (!source) return { ok: false, error: PLAN_GONE }

  const name = `${source.name} (Copy)`.slice(0, 120)
  const result = await saveWorkoutPlan(null, { ...source, name }, false)
  if (!result.ok) return result
  return { ok: true, data: { id: result.data.id, name } }
}

export async function deleteWorkoutPlan(
  planId: string
): Promise<PlanActionResult<{ outcome: "deleted" | "archived" }>> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (!UUID_RE.test(planId)) return { ok: false, error: "This plan no longer exists." }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("delete_workout_plan", {
    p_plan_id: planId,
  })
  if (error) return { ok: false, error: friendlyError(error.message) }

  revalidateWorkouts(planId)
  return { ok: true, data: { outcome: data === "archived" ? "archived" : "deleted" } }
}

export async function setWorkoutPlanClients(
  planId: string,
  clientIds: string[]
): Promise<PlanActionResult> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (!UUID_RE.test(planId)) return { ok: false, error: "This plan no longer exists." }

  const ids = cleanClientIds(clientIds)
  if (!ids) return { ok: false, error: "Some of those clients aren't on your roster." }

  const supabase = await createClient()
  const { error } = await supabase.rpc("set_workout_plan_clients", {
    p_plan_id: planId,
    p_client_ids: ids,
  })
  if (error) return { ok: false, error: friendlyError(error.message) }

  revalidateWorkouts(planId)
  return { ok: true }
}

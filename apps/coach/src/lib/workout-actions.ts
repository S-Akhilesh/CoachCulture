"use server"

import { revalidatePath } from "next/cache"

import { requireCoachProfile } from "@formfit/shared/supabase/auth"
import { createClient } from "@formfit/shared/supabase/server"
import {
  type WorkoutPlanDraft,
  validateWorkoutPlanDraft,
} from "@formfit/shared/workouts-data"
import { getWorkoutPlan } from "@formfit/shared/coach/workouts"

export type WorkoutActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string }

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const SESSION_EXPIRED = "Your session expired. Sign in again."

async function getCoachId(): Promise<string | null> {
  try {
    const coach = await requireCoachProfile()
    return coach.user.id
  } catch {
    return null
  }
}

// Database messages we raise on purpose, rewritten for coaches. Anything else
// is logged and replaced with a generic message.
const KNOWN_ERRORS: [RegExp, string][] = [
  [/workout plan not found/i, "This plan no longer exists. Refresh the page."],
  [/unknown exercise/i, "One of the exercises is no longer in your library. Remove it and try again."],
  [/publish the plan before assigning/i, "Publish the plan before assigning it to clients."],
  [/not on your active roster|active coach relationship/i, "One of those clients is inactive or no longer on your roster."],
  [/unassign every client/i, "Unassign every client from this plan before deleting it."],
  [/workout_assignments_one_active_per_client/i, "One of those clients already follows a plan from another coach."],
]

function friendlyError(message: string): string {
  for (const [pattern, text] of KNOWN_ERRORS) {
    if (pattern.test(message)) return text
  }
  console.error("[workout-actions]", message)
  return "Something went wrong saving your changes. Try again."
}

function revalidateWorkouts(planId?: string) {
  revalidatePath("/workouts")
  if (planId) revalidatePath(`/workouts/${planId}`)
  revalidatePath("/clients")
  revalidatePath("/")
}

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
): Promise<WorkoutActionResult<{ id: string }>> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (planId !== null && !UUID_RE.test(planId)) {
    return { ok: false, error: "This plan no longer exists. Refresh the page." }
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
): Promise<WorkoutActionResult<{ id: string; name: string }>> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (!UUID_RE.test(planId)) return { ok: false, error: "This plan no longer exists." }

  const source = await getWorkoutPlan(coachId, planId).catch(() => null)
  if (!source) return { ok: false, error: "This plan no longer exists. Refresh the page." }

  const name = `${source.name} (Copy)`.slice(0, 120)
  const result = await saveWorkoutPlan(null, { ...source, name }, false)
  if (!result.ok) return result
  return { ok: true, data: { id: result.data.id, name } }
}

export async function deleteWorkoutPlan(
  planId: string
): Promise<WorkoutActionResult<{ outcome: "deleted" | "archived" }>> {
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
): Promise<WorkoutActionResult> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: SESSION_EXPIRED }
  if (!UUID_RE.test(planId)) return { ok: false, error: "This plan no longer exists." }

  const ids = Array.isArray(clientIds) ? [...new Set(clientIds)] : []
  if (ids.length > 500 || ids.some((id) => typeof id !== "string" || !UUID_RE.test(id))) {
    return { ok: false, error: "Some of those clients aren't on your roster." }
  }

  const supabase = await createClient()
  const { error } = await supabase.rpc("set_workout_plan_clients", {
    p_plan_id: planId,
    p_client_ids: ids,
  })
  if (error) return { ok: false, error: friendlyError(error.message) }

  revalidateWorkouts(planId)
  return { ok: true }
}

"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { createClient } from "@formfit/shared/supabase/server"

import {
  type LogActionResult,
  SESSION_EXPIRED,
  getClientId,
  isUuid,
  optionalNumber,
  saveFailed,
} from "@/lib/log-action-utils"

export type SetChange = {
  exerciseId: string
  setNumber: number
  actualReps: number | null
  actualWeight: number | null
  completed: boolean
}

export type WorkoutChanges = { sets: SetChange[]; notes?: string }

const UNIQUE_VIOLATION = "23505"
const WORKOUT_CLOSED = "This workout is already finished or discarded."

function revalidatePortal(clientId: string) {
  revalidatePath(`/${clientId}`, "layout")
}

/** Opens a workout for a plan day, or continues the open one, and goes to it. */
export async function startWorkout(dayId: string): Promise<LogActionResult> {
  const clientId = await getClientId()
  if (!clientId) return { ok: false, error: SESSION_EXPIRED }
  if (!isUuid(dayId)) return { ok: false, error: "This workout no longer exists." }

  const supabase = await createClient()
  const [assignment, day] = await Promise.all([
    supabase
      .from("workout_assignments")
      .select("id, workout_plan_revision_id")
      .eq("client_id", clientId)
      .eq("status", "active")
      .maybeSingle(),
    supabase
      .from("workout_revision_days")
      .select("revision_id, is_rest_day")
      .eq("id", dayId)
      .maybeSingle(),
  ])
  if (assignment.error) return saveFailed(assignment.error.message)
  if (day.error) return saveFailed(day.error.message)

  if (
    !assignment.data ||
    !day.data ||
    day.data.revision_id !== assignment.data.workout_plan_revision_id
  ) {
    revalidatePortal(clientId)
    return {
      ok: false,
      error: "Your coach updated this plan. Open Workouts to see the latest version.",
    }
  }
  if (day.data.is_rest_day) {
    return { ok: false, error: "This is a rest day, so there's nothing to log." }
  }

  const { error } = await supabase.from("workout_sessions").insert({
    client_id: clientId,
    workout_assignment_id: assignment.data.id,
    workout_revision_day_id: dayId,
  })
  // One open workout per day: a duplicate means it was already started.
  if (error && error.code !== UNIQUE_VIOLATION) return saveFailed(error.message)

  revalidatePortal(clientId)
  redirect(`/${clientId}/workouts/session/${dayId}`)
}

/** Saves the sets and notes that changed since the last save. */
export async function saveWorkout(
  sessionId: string,
  changes: WorkoutChanges
): Promise<LogActionResult> {
  const clientId = await getClientId()
  if (!clientId) return { ok: false, error: SESSION_EXPIRED }
  if (!isUuid(sessionId)) return { ok: false, error: WORKOUT_CLOSED }

  // Server actions accept any POST body, so rebuild the rows field by field.
  const input = Array.isArray(changes?.sets) ? changes.sets : []
  if (input.length > 1000) return { ok: false, error: "Too many sets at once." }

  const rows = []
  for (const set of input) {
    const reps = optionalNumber(set?.actualReps, 1000)
    const weight = optionalNumber(set?.actualWeight, 2000)
    if (reps === undefined || (reps !== null && !Number.isInteger(reps))) {
      return { ok: false, error: "Reps must be a whole number from 0 to 1000." }
    }
    if (weight === undefined) {
      return { ok: false, error: "Weight must be between 0 and 2000 kg." }
    }
    if (
      !isUuid(set?.exerciseId) ||
      !Number.isInteger(set.setNumber) ||
      set.setNumber < 1 ||
      set.setNumber > 50
    ) {
      return { ok: false, error: "That set isn't part of this workout." }
    }
    rows.push({
      workout_session_id: sessionId,
      workout_revision_exercise_id: set.exerciseId,
      set_number: set.setNumber,
      actual_reps: reps,
      actual_weight: weight,
      is_completed: set.completed === true,
    })
  }

  const supabase = await createClient()
  const { data: session, error: sessionError } = await supabase
    .from("workout_sessions")
    .select("id")
    .eq("id", sessionId)
    .eq("client_id", clientId)
    .eq("status", "in_progress")
    .maybeSingle()
  if (sessionError) return saveFailed(sessionError.message)
  if (!session) return { ok: false, error: WORKOUT_CLOSED }

  if (rows.length > 0) {
    const { error } = await supabase.from("exercise_set_logs").upsert(rows, {
      onConflict:
        "workout_session_id,workout_revision_exercise_id,set_number",
    })
    if (error) return saveFailed(error.message)
  }

  if (typeof changes?.notes === "string") {
    const { error } = await supabase
      .from("workout_sessions")
      .update({ notes: changes.notes.slice(0, 2000) })
      .eq("id", sessionId)
      .eq("client_id", clientId)
    if (error) return saveFailed(error.message)
  }

  // Keeps cached pages from showing this workout as it was before the save.
  revalidatePortal(clientId)
  return { ok: true }
}

async function closeWorkout(
  sessionId: string,
  status: "completed" | "abandoned"
): Promise<LogActionResult> {
  const clientId = await getClientId()
  if (!clientId) return { ok: false, error: SESSION_EXPIRED }
  if (!isUuid(sessionId)) return { ok: false, error: WORKOUT_CLOSED }

  const destination =
    status === "completed"
      ? `/${clientId}/workouts/history/${sessionId}`
      : `/${clientId}/workouts`

  const supabase = await createClient()
  const { data: session, error: readError } = await supabase
    .from("workout_sessions")
    .select("status, started_at, sets:exercise_set_logs ( is_completed )")
    .eq("id", sessionId)
    .eq("client_id", clientId)
    .maybeSingle()
  if (readError) return saveFailed(readError.message)
  if (!session) return { ok: false, error: WORKOUT_CLOSED }
  // A repeated tap after it already went through is fine.
  if (session.status === status) redirect(destination)
  if (session.status !== "in_progress") return { ok: false, error: WORKOUT_CLOSED }

  if (status === "completed" && !session.sets.some((set) => set.is_completed)) {
    return { ok: false, error: "Tick off at least one set before finishing." }
  }

  const { error } = await supabase
    .from("workout_sessions")
    .update({
      status,
      // The start time comes from the database clock, which can be ahead of ours.
      completed_at:
        status === "completed"
          ? new Date(
              Math.max(Date.now(), Date.parse(session.started_at))
            ).toISOString()
          : null,
    })
    .eq("id", sessionId)
    .eq("client_id", clientId)
    .eq("status", "in_progress")
  if (error) return saveFailed(error.message)

  revalidatePortal(clientId)
  redirect(destination)
}

export async function finishWorkout(sessionId: string) {
  return closeWorkout(sessionId, "completed")
}

export async function discardWorkout(sessionId: string) {
  return closeWorkout(sessionId, "abandoned")
}

import "server-only"

import { pickVideo } from "../exercise-demos"
import {
  type WorkoutExerciseLog,
  type WorkoutSession,
  parseTargetReps,
} from "../portal-data"
import { createClient } from "../supabase/server"

/**
 * A client's logged workouts. A session keeps the plan revision it was started
 * from, so its exercises stay the same even if the coach edits the plan later.
 * Only sets the client touched have a row; the rest come from the revision.
 */

/** How many workouts the history page goes back. */
const HISTORY_LIMIT = 100

type SessionFilter = {
  sessionId?: string
  openDayId?: string
  /** Only workouts from plans this coach assigned. */
  coachId?: string
  limit?: number
}

async function fetchSessions(clientId: string, filter: SessionFilter = {}) {
  const supabase = await createClient()
  let query = supabase
    .from("workout_sessions")
    .select(
      `
      id, client_id, status, started_at, completed_at, notes,
      assignment:workout_assignments!inner ( coach_id ),
      day:workout_revision_days!inner (
        id, day_name, focus,
        revision:workout_plan_revisions!inner ( workout_plan_id, name ),
        exercises:workout_revision_exercises (
          id, exercise_order, sets, reps, rest_seconds, coach_notes,
          exercise:exercises (
            name, muscle_group, instructions,
            videos:exercise_videos ( coach_id, youtube_id, start_seconds )
          )
        )
      ),
      sets:exercise_set_logs (
        workout_revision_exercise_id, set_number, actual_reps, actual_weight, is_completed
      )
    `
    )
    .eq("client_id", clientId)
    .neq("status", "abandoned")

  if (filter.coachId) query = query.eq("assignment.coach_id", filter.coachId)
  if (filter.sessionId) query = query.eq("id", filter.sessionId)
  if (filter.openDayId) {
    query = query
      .eq("workout_revision_day_id", filter.openDayId)
      .eq("status", "in_progress")
  }

  const { data, error } = await query
    .order("started_at", { ascending: false })
    .limit(filter.limit ?? HISTORY_LIMIT)

  if (error) throw new Error(error.message)
  return data
}

type SessionRow = Awaited<ReturnType<typeof fetchSessions>>[number]

function toWorkoutSession(row: SessionRow): WorkoutSession {
  const inProgress = row.status === "in_progress"
  const logged = new Map(
    row.sets.map((set) => [
      `${set.workout_revision_exercise_id}:${set.set_number}`,
      set,
    ])
  )

  const exercises: WorkoutExerciseLog[] = [...row.day.exercises]
    .sort((a, b) => a.exercise_order - b.exercise_order)
    .map((item) => {
      const sets = Array.from({ length: Math.max(1, item.sets) }, (_, index) => {
        const setNumber = index + 1
        const saved = logged.get(`${item.id}:${setNumber}`)
        return {
          setNumber,
          prescribedReps: item.reps,
          // Suggest the target while training; never present it as logged after.
          actualReps: saved
            ? saved.actual_reps
            : inProgress
              ? parseTargetReps(item.reps)
              : null,
          actualWeight:
            saved?.actual_weight == null ? null : Number(saved.actual_weight),
          completed: saved?.is_completed ?? false,
        }
      })
      return {
        exerciseId: item.id,
        name: item.exercise?.name ?? "Unknown exercise",
        muscleGroup: item.exercise?.muscle_group || "Other",
        prescribedSets: item.sets,
        prescribedReps: item.reps,
        restSeconds: item.rest_seconds ?? 0,
        coachNotes: item.coach_notes,
        ...(inProgress
          ? {
              demo: {
                video: pickVideo(item.exercise?.videos, row.assignment.coach_id),
                instructions: item.exercise?.instructions ?? "",
              },
            }
          : {}),
        completed: sets.every((set) => set.completed),
        sets,
      }
    })

  return {
    id: row.id,
    clientId: row.client_id,
    planId: row.day.revision.workout_plan_id,
    planName: row.day.revision.name,
    dayId: row.day.id,
    dayName: row.day.day_name,
    dayFocus: row.day.focus || "Full Body",
    startedAt: row.started_at,
    completedAt: row.completed_at,
    status: inProgress ? "in_progress" : "completed",
    notes: row.notes,
    exercises,
  }
}

/** Finished and unfinished workouts, newest first. Discarded ones are left out. */
export async function getWorkoutSessions(
  clientId: string,
  filter: Pick<SessionFilter, "coachId" | "limit"> = {}
): Promise<WorkoutSession[]> {
  return (await fetchSessions(clientId, filter)).map(toWorkoutSession)
}

export async function getWorkoutSession(
  clientId: string,
  sessionId: string
): Promise<WorkoutSession | null> {
  const [row] = await fetchSessions(clientId, { sessionId })
  return row ? toWorkoutSession(row) : null
}

/** The unfinished workout for a plan day, if there is one. */
export async function getOpenWorkoutSession(
  clientId: string,
  dayId: string
): Promise<WorkoutSession | null> {
  const [row] = await fetchSessions(clientId, { openDayId: dayId })
  return row ? toWorkoutSession(row) : null
}

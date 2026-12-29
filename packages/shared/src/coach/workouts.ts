import "server-only"

import { pickVideo } from "../exercise-demos"
import { createClient } from "../supabase/server"
import type {
  WorkoutDay,
  WorkoutGoal,
  WorkoutPlan,
} from "../workouts-data"

/**
 * Coach workout plans. Reads the editable workspace (workout_plans, _days,
 * _exercises) plus each plan's active assignments. Runs with the coach's
 * session, so row-level security limits it to their own plans.
 */

const PLAN_SELECT = `
  id, name, goal, description, status, days_per_week, updated_at,
  days:workout_days (
    id, day_name, day_order, focus, is_rest_day,
    exercises:workout_exercises (
      id, exercise_order, sets, reps, rest_seconds, coach_notes,
      exercise:exercises (
        id, name, muscle_group, equipment, instructions,
        videos:exercise_videos ( coach_id, youtube_id, start_seconds )
      )
    )
  ),
  assignments:workout_assignments ( client_id, status )
`

type PlanRow = {
  id: string
  name: string
  goal: string
  description: string
  status: "draft" | "active"
  days_per_week: number
  updated_at: string
  days: {
    id: string
    day_name: string
    day_order: number
    focus: string
    is_rest_day: boolean
    exercises: {
      id: string
      exercise_order: number
      sets: number
      reps: string
      rest_seconds: number | null
      coach_notes: string
      exercise: {
        id: string
        name: string
        muscle_group: string
        equipment: string
        instructions: string
        videos: { coach_id: string; youtube_id: string; start_seconds: number }[]
      } | null
    }[]
  }[]
  assignments: { client_id: string; status: string }[]
}

function toWorkoutPlan(row: PlanRow, coachId: string): WorkoutPlan {
  const days: WorkoutDay[] = [...row.days]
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
            video: pickVideo(item.exercise?.videos, coachId),
            instructions: item.exercise?.instructions ?? "",
          },
        })),
    }))

  return {
    id: row.id,
    name: row.name,
    // Stored as text; the builder offers a fixed list.
    goal: row.goal as WorkoutGoal,
    description: row.description,
    daysPerWeek: row.days_per_week,
    status: row.status,
    days,
    assignedClientIds: row.assignments
      .filter((assignment) => assignment.status === "active")
      .map((assignment) => assignment.client_id),
    updatedAt: row.updated_at.slice(0, 10),
  }
}

export async function listWorkoutPlans(coachId: string): Promise<WorkoutPlan[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("workout_plans")
    .select(PLAN_SELECT)
    .eq("coach_id", coachId)
    .is("archived_at", null)
    .order("updated_at", { ascending: false })
    .overrideTypes<PlanRow[], { merge: false }>()

  if (error) throw new Error(error.message)
  return data.map((row) => toWorkoutPlan(row, coachId))
}

export async function getWorkoutPlan(
  coachId: string,
  planId: string
): Promise<WorkoutPlan | null> {
  if (!/^[0-9a-f-]{36}$/i.test(planId)) return null

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("workout_plans")
    .select(PLAN_SELECT)
    .eq("coach_id", coachId)
    .eq("id", planId)
    .is("archived_at", null)
    .overrideTypes<PlanRow[], { merge: false }>()

  if (error) throw new Error(error.message)
  const row = data[0]
  return row ? toWorkoutPlan(row, coachId) : null
}

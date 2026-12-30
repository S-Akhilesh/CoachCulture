import "server-only"

import type { CheckIn } from "../check-ins"
import { getCheckIns } from "../check-ins-store"
import { getMealLogs } from "../client/meal-logs"
import { getProgressEntries } from "../client/progress"
import { getProgressPhotos } from "../client/progress-photos"
import { getWorkoutSessions } from "../client/workout-sessions"
import type { Client } from "../clients-data"
import {
  type MealDay,
  type ProgressEntry,
  type WorkoutSession,
  groupMealsByDay,
} from "../portal-data"
import type { ProgressPhoto } from "../progress-photos"
import { getCoachClient } from "./clients"

/** How far back a client's page goes. */
export const WORKOUT_LIMIT = 30
export const MEAL_DAYS = 30

export type ClientActivity = {
  client: Client
  sessions: WorkoutSession[]
  mealDays: MealDay[]
  progress: ProgressEntry[]
  photos: ProgressPhoto[]
  checkIns: CheckIn[]
}

/**
 * A client and what they logged, or null if they aren't on this coach's roster.
 * Workouts and meals are limited to this coach's own plans, so a client's
 * history with a previous coach never shows up.
 */
export async function getClientActivity(
  coachId: string,
  clientId: string
): Promise<ClientActivity | null> {
  const [client, sessions, meals, progress, photos, checkIns] = await Promise.all([
    getCoachClient(coachId, clientId),
    getWorkoutSessions(clientId, { coachId, limit: WORKOUT_LIMIT }),
    getMealLogs(clientId, { coachId, days: MEAL_DAYS }),
    getProgressEntries(clientId),
    getProgressPhotos(clientId),
    getCheckIns(clientId),
  ])
  if (!client) return null
  return { client, sessions, mealDays: groupMealsByDay(meals), progress, photos, checkIns }
}

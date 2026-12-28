import "server-only"

import type { Client, PendingInvitation } from "../clients-data"
import { createClient } from "../supabase/server"

/**
 * Coach roster queries. Run with the signed-in coach's session, so row-level
 * security limits every read to that coach's own clients and invitations.
 * Callers must already have verified the coach (requireCoachProfile).
 */

export async function listCoachClients(coachId: string): Promise<Client[]> {
  return fetchClients(coachId)
}

/** One of the coach's clients, or null if they aren't on the roster. */
export async function getCoachClient(
  coachId: string,
  clientId: string
): Promise<Client | null> {
  const [client] = await fetchClients(coachId, clientId)
  return client ?? null
}

async function fetchClients(
  coachId: string,
  clientId?: string
): Promise<Client[]> {
  const supabase = await createClient()
  const only = clientId ? { client_id: clientId } : {}

  const [relationships, workouts, diets] = await Promise.all([
    supabase
      .from("coach_clients")
      .select(
        "client_id, status, fitness_goal, start_date, created_at, private:coach_client_notes(notes), client:profiles!coach_clients_client_id_fkey(full_name, email, phone)"
      )
      .match({ coach_id: coachId, ...only })
      .order("created_at", { ascending: false }),
    supabase
      .from("workout_assignments")
      .select("client_id, plan:workout_plans!workout_assignments_workout_plan_id_fkey(name)")
      .match({ coach_id: coachId, status: "active", ...only }),
    supabase
      .from("diet_assignments")
      .select("client_id, plan:diet_plans!diet_assignments_diet_plan_id_fkey(name)")
      .match({ coach_id: coachId, status: "active", ...only }),
  ])

  if (relationships.error) throw new Error(relationships.error.message)
  if (workouts.error) throw new Error(workouts.error.message)
  if (diets.error) throw new Error(diets.error.message)

  const workoutByClient = new Map(
    workouts.data.map((row) => [row.client_id, row.plan?.name ?? null])
  )
  const dietByClient = new Map(
    diets.data.map((row) => [row.client_id, row.plan?.name ?? null])
  )

  return relationships.data.map((row) => ({
    id: row.client_id,
    fullName: row.client?.full_name || row.client?.email || "Unnamed client",
    email: row.client?.email ?? "",
    phone: row.client?.phone ?? "",
    fitnessGoal: row.fitness_goal,
    status: row.status,
    startDate: row.start_date,
    notes: row.private?.notes ?? "",
    assignedWorkoutPlan: workoutByClient.get(row.client_id) ?? null,
    assignedDietPlan: dietByClient.get(row.client_id) ?? null,
  }))
}

export async function listPendingInvitations(
  coachId: string
): Promise<PendingInvitation[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("client_invitations")
    .select("id, full_name, email, created_at, expires_at")
    .eq("coach_id", coachId)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })

  if (error) throw new Error(error.message)

  return data.map((row) => ({
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  }))
}

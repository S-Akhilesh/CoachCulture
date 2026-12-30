import "server-only"

import { listCheckIns } from "../check-ins-store"
import { listConversations } from "../messages-store"
import { createClient } from "../supabase/server"

/**
 * Everything the coach dashboard shows, computed from real rows. Runs with the
 * coach's session, so row-level security scopes every read; client activity
 * (workout sessions, meal logs) is further limited to this coach's own
 * assignments, so a client's history with a previous coach never shows up.
 */

export type DashboardKpis = {
  activeClients: number
  pendingInvites: number
  publishedPlans: number
  workoutsLast7Days: number
}

export type AttentionItem = {
  id: string
  kind: "unread" | "check-ins" | "no-plans" | "no-workout" | "no-diet" | "invite-expiring"
  title: string
  detail: string
  href: string
}

export type ActivityEvent = {
  id: string
  kind:
    | "joined"
    | "invited"
    | "workout-assigned"
    | "diet-assigned"
    | "workout-completed"
    | "meal-logged"
    | "weight-logged"
  /** Null until an invited person has joined. */
  clientId: string | null
  clientName: string
  description: string
  at: string
}

export type DashboardData = {
  /** When this was computed (ms since epoch); "time ago" labels count from it. */
  generatedAt: number
  kpis: DashboardKpis
  /** completed_at of every workout finished in the last 8 days, for the chart. */
  completedWorkoutTimes: string[]
  attention: AttentionItem[]
  attentionOverflow: number
  activity: ActivityEvent[]
}

const DAY_MS = 24 * 60 * 60 * 1000
const MAX_ATTENTION = 6
const MAX_ACTIVITY = 8

function check<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data as T
}

export async function getDashboardData(coachId: string): Promise<DashboardData> {
  const supabase = await createClient()
  const now = Date.now()
  const chartSince = new Date(now - 8 * DAY_MS).toISOString()

  const [
    relationshipsResult,
    invitationsResult,
    activeWorkoutsResult,
    activeDietsResult,
    recentWorkoutAssignmentsResult,
    recentDietAssignmentsResult,
    workoutPlansResult,
    dietPlansResult,
    sessionsResult,
    mealsResult,
    weightsResult,
    conversations,
    checkIns,
  ] = await Promise.all([
    supabase
      .from("coach_clients")
      .select(
        "client_id, status, created_at, client:profiles!coach_clients_client_id_fkey(full_name, email)"
      )
      .eq("coach_id", coachId),
    supabase
      .from("client_invitations")
      .select("id, full_name, email, status, created_at, expires_at")
      .eq("coach_id", coachId)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("workout_assignments")
      .select("client_id")
      .eq("coach_id", coachId)
      .eq("status", "active"),
    supabase
      .from("diet_assignments")
      .select("client_id")
      .eq("coach_id", coachId)
      .eq("status", "active"),
    supabase
      .from("workout_assignments")
      .select(
        "id, client_id, assigned_at, plan:workout_plans!workout_assignments_workout_plan_id_fkey(name)"
      )
      .eq("coach_id", coachId)
      .order("assigned_at", { ascending: false })
      .limit(MAX_ACTIVITY),
    supabase
      .from("diet_assignments")
      .select(
        "id, client_id, assigned_at, plan:diet_plans!diet_assignments_diet_plan_id_fkey(name)"
      )
      .eq("coach_id", coachId)
      .order("assigned_at", { ascending: false })
      .limit(MAX_ACTIVITY),
    supabase
      .from("workout_plans")
      .select("id", { count: "exact", head: true })
      .eq("coach_id", coachId)
      .eq("status", "active")
      .is("archived_at", null),
    supabase
      .from("diet_plans")
      .select("id", { count: "exact", head: true })
      .eq("coach_id", coachId)
      .eq("status", "active")
      .is("archived_at", null),
    supabase
      .from("workout_sessions")
      .select(
        "id, client_id, completed_at, workout_assignments!inner(coach_id), workout_revision_days(day_name)"
      )
      .eq("workout_assignments.coach_id", coachId)
      .eq("status", "completed")
      .gte("completed_at", chartSince)
      .order("completed_at", { ascending: false })
      .limit(1000),
    supabase
      .from("meal_logs")
      .select(
        "id, client_id, logged_at, diet_assignments!inner(coach_id), diet_revision_meals(name)"
      )
      .eq("diet_assignments.coach_id", coachId)
      .eq("status", "completed")
      .order("logged_at", { ascending: false })
      .limit(MAX_ACTIVITY),
    supabase
      .from("progress_entries")
      .select("id, client_id, body_weight, created_at")
      .not("body_weight", "is", null)
      .order("created_at", { ascending: false })
      .limit(50),
    listConversations(),
    listCheckIns(),
  ])

  const relationships = check(relationshipsResult)
  const invitations = check(invitationsResult)
  const activeWorkouts = check(activeWorkoutsResult)
  const activeDiets = check(activeDietsResult)
  const recentWorkoutAssignments = check(recentWorkoutAssignmentsResult)
  const recentDietAssignments = check(recentDietAssignmentsResult)
  const sessions = check(sessionsResult)
  const meals = check(mealsResult)
  const weights = check(weightsResult)
  if (workoutPlansResult.error) throw new Error(workoutPlansResult.error.message)
  if (dietPlansResult.error) throw new Error(dietPlansResult.error.message)

  const nameOf = new Map(
    relationships.map((row) => [
      row.client_id,
      row.client?.full_name || row.client?.email || "A client",
    ])
  )
  const clientName = (id: string) => nameOf.get(id) ?? "A client"

  const activeClients = relationships.filter((row) => row.status === "active")
  const pendingInvites = invitations.filter(
    (invite) => invite.status === "pending" && Date.parse(invite.expires_at) > now
  )
  const weekAgo = now - 7 * DAY_MS

  // --- Needs attention -----------------------------------------------------
  const onWorkout = new Set(activeWorkouts.map((row) => row.client_id))
  const onDiet = new Set(activeDiets.map((row) => row.client_id))
  const attention: AttentionItem[] = conversations
    .filter((chat) => chat.unread > 0)
    .map((chat) => ({
      id: `unread-${chat.clientId}`,
      kind: "unread",
      title: chat.name,
      detail: chat.unread === 1 ? "1 unread message" : `${chat.unread} unread messages`,
      href: `/messages/${chat.clientId}`,
    }))

  const newCheckIns = checkIns.filter(({ checkIn }) => checkIn && !checkIn.seen)
  if (newCheckIns.length > 0) {
    attention.push({
      id: "check-ins",
      kind: "check-ins",
      title: newCheckIns.length === 1 ? "1 new check-in" : `${newCheckIns.length} new check-ins`,
      detail: newCheckIns.map(({ name }) => name).join(", "),
      href: "/check-ins",
    })
  }

  for (const row of activeClients) {
    const name = clientName(row.client_id)
    const hasWorkout = onWorkout.has(row.client_id)
    const hasDiet = onDiet.has(row.client_id)
    if (hasWorkout && hasDiet) continue
    attention.push(
      !hasWorkout && !hasDiet
        ? {
            id: `plans-${row.client_id}`,
            kind: "no-plans",
            title: name,
            detail: "No workout or diet plan yet",
            href: "/workouts",
          }
        : !hasWorkout
          ? {
              id: `workout-${row.client_id}`,
              kind: "no-workout",
              title: name,
              detail: "No workout plan assigned",
              href: "/workouts",
            }
          : {
              id: `diet-${row.client_id}`,
              kind: "no-diet",
              title: name,
              detail: "No diet plan assigned",
              href: "/diet-plans",
            }
    )
  }

  for (const invite of pendingInvites) {
    const hoursLeft = (Date.parse(invite.expires_at) - now) / (60 * 60 * 1000)
    if (hoursLeft > 48) continue
    attention.push({
      id: `invite-${invite.id}`,
      kind: "invite-expiring",
      title: invite.full_name || invite.email,
      detail:
        hoursLeft < 1
          ? "Invite expires within the hour"
          : `Invite expires in ${Math.round(hoursLeft)} hours`,
      href: "/clients",
    })
  }

  // --- Recent activity -----------------------------------------------------
  // Only the latest weight per client: several can be added in one go.
  const activeIds = new Set(activeClients.map((row) => row.client_id))
  const latestWeights = new Map<string, (typeof weights)[number]>()
  for (const row of weights) {
    if (activeIds.has(row.client_id) && !latestWeights.has(row.client_id)) {
      latestWeights.set(row.client_id, row)
    }
  }

  const activity: ActivityEvent[] = [
    ...relationships.map((row) => ({
      id: `joined-${row.client_id}`,
      kind: "joined" as const,
      clientId: row.client_id,
      clientName: clientName(row.client_id),
      description: "Joined your roster",
      at: row.created_at,
    })),
    ...invitations
      .filter((invite) => invite.status === "pending")
      .map((invite) => ({
        id: `invited-${invite.id}`,
        kind: "invited" as const,
        clientId: null,
        clientName: invite.full_name || invite.email,
        description: "Invitation sent",
        at: invite.created_at,
      })),
    ...recentWorkoutAssignments.map((row) => ({
      id: `wa-${row.id}`,
      kind: "workout-assigned" as const,
      clientId: row.client_id,
      clientName: clientName(row.client_id),
      description: `Assigned workout plan “${row.plan?.name ?? "Untitled"}”`,
      at: row.assigned_at,
    })),
    ...recentDietAssignments.map((row) => ({
      id: `da-${row.id}`,
      kind: "diet-assigned" as const,
      clientId: row.client_id,
      clientName: clientName(row.client_id),
      description: `Assigned diet plan “${row.plan?.name ?? "Untitled"}”`,
      at: row.assigned_at,
    })),
    ...sessions.slice(0, MAX_ACTIVITY).map((row) => ({
      id: `ws-${row.id}`,
      kind: "workout-completed" as const,
      clientId: row.client_id,
      clientName: clientName(row.client_id),
      description: row.workout_revision_days?.day_name
        ? `Completed ${row.workout_revision_days.day_name}`
        : "Completed a workout",
      at: row.completed_at ?? "",
    })),
    ...meals.map((row) => ({
      id: `ml-${row.id}`,
      kind: "meal-logged" as const,
      clientId: row.client_id,
      clientName: clientName(row.client_id),
      description: row.diet_revision_meals?.name
        ? `Logged ${row.diet_revision_meals.name}`
        : "Logged a meal",
      at: row.logged_at,
    })),
    ...[...latestWeights.values()].map((row) => ({
      id: `pe-${row.id}`,
      kind: "weight-logged" as const,
      clientId: row.client_id,
      clientName: clientName(row.client_id),
      description: `Logged weight: ${Number(row.body_weight)} kg`,
      at: row.created_at,
    })),
  ]
    .filter((event) => event.at)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, MAX_ACTIVITY)

  return {
    generatedAt: now,
    kpis: {
      activeClients: activeClients.length,
      pendingInvites: pendingInvites.length,
      publishedPlans: (workoutPlansResult.count ?? 0) + (dietPlansResult.count ?? 0),
      workoutsLast7Days: sessions.filter(
        (row) => row.completed_at && Date.parse(row.completed_at) >= weekAgo
      ).length,
    },
    completedWorkoutTimes: sessions
      .map((row) => row.completed_at)
      .filter((value): value is string => Boolean(value)),
    attention: attention.slice(0, MAX_ATTENTION),
    attentionOverflow: Math.max(0, attention.length - MAX_ATTENTION),
    activity,
  }
}

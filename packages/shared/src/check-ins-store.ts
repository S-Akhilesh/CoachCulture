import "server-only"

import {
  type CheckIn,
  type CheckInAnswers,
  type ClientCheckIn,
  checkInProblem,
} from "./check-ins"
import { reportError } from "./monitoring/server"
import { createClient } from "./supabase/server"

/**
 * Runs with the signed-in person's session, so the rules in
 * 20270107120000_check_ins.sql decide what they can see and change.
 */

type Row = {
  week: string
  training: number
  food: number
  sleep: number
  energy: number
  notes: string
  created_at: string
  seen_at: string | null
}

const toCheckIn = (row: Row, weight: number | null): CheckIn => ({
  week: row.week,
  ratings: { training: row.training, food: row.food, sleep: row.sleep, energy: row.energy },
  notes: row.notes,
  weight: weight === null ? null : Number(weight),
  at: row.created_at,
  seen: row.seen_at !== null,
})

/** A client's check-ins, the latest first. */
export async function getCheckIns(clientId: string, limit = 26): Promise<CheckIn[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("check_ins")
    .select(
      "week, training, food, sleep, energy, notes, created_at, seen_at, entry:progress_entries!check_ins_progress_entry_id_fkey(body_weight)"
    )
    .eq("client_id", clientId)
    .order("week", { ascending: false })
    .limit(limit)
  if (error) throw new Error(error.message)
  return data.map(({ entry, ...row }) => toCheckIn(row, entry?.body_weight ?? null))
}

/** The week to check in for, and whether to ask the client signed in about it. */
export async function getMyCheckInWeek(): Promise<{ week: string; expected: boolean }> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("my_check_in_week").single()
  if (error) throw new Error(error.message)
  return data
}

/** This week for each of the coach's clients: who answered, then who hasn't. */
export async function listCheckIns(): Promise<ClientCheckIn[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("list_check_ins")
  if (error) throw new Error(error.message)
  return data.map(({ client_id, full_name, email, weight, ...row }) => ({
    clientId: client_id,
    name: full_name || email || "Unnamed client",
    week: row.week,
    checkIn: row.created_at === null ? null : toCheckIn(row as Row, weight),
  }))
}

export async function saveCheckIn(
  answers: CheckInAnswers
): Promise<{ ok: true } | { ok: false; error: string }> {
  // Server actions accept any POST body.
  const problem = answers ? checkInProblem(answers) : "Choose your answers."
  if (problem) return { ok: false, error: problem }

  const { week, ratings, notes, weight } = answers
  const supabase = await createClient()
  const { error } = await supabase.rpc("save_check_in", {
    p_week: week,
    p_training: ratings.training,
    p_food: ratings.food,
    p_sleep: ratings.sleep,
    p_energy: ratings.energy,
    p_notes: notes,
    p_weight: weight,
  })
  if (!error) return { ok: true }
  if (error.code === "22023") {
    return { ok: false, error: "A new week has started. Refresh the page to check in for it." }
  }
  if (error.code === "42501") {
    return { ok: false, error: "You need an active coach to check in." }
  }
  reportError("save check-in", error)
  return { ok: false, error: "Couldn't save. Check your connection and try again." }
}

/** Not worth interrupting anyone if it fails: they stay marked as new. */
export async function markCheckInsSeen(clientIds: string[]): Promise<void> {
  if (!Array.isArray(clientIds) || clientIds.length === 0 || clientIds.length > 1000) return
  const supabase = await createClient()
  const { error } = await supabase.rpc("mark_check_ins_seen", { p_client_ids: clientIds })
  if (error) reportError("mark check-ins seen", error)
}

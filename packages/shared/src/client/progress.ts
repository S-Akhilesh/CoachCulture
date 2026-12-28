import "server-only"

import { type ProgressEntry } from "../portal-data"
import { createClient } from "../supabase/server"

/**
 * A client's weight and measurements, newest first. An entry is for a calendar
 * day, so recorded_at holds noon UTC on that day and its date part is the day
 * the client picked, whatever their time zone.
 */
export async function getProgressEntries(
  clientId: string,
  limit = 365
): Promise<ProgressEntry[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("progress_entries")
    .select("id, client_id, recorded_at, body_weight, waist, chest, hips, notes, created_at")
    .eq("client_id", clientId)
    .not("body_weight", "is", null)
    .order("recorded_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit)

  if (error) throw new Error(error.message)

  const optional = (value: number | null) => (value == null ? null : Number(value))
  return data.map((row) => ({
    id: row.id,
    clientId: row.client_id,
    date: new Date(row.recorded_at).toISOString().slice(0, 10),
    weight: Number(row.body_weight),
    waist: optional(row.waist),
    chest: optional(row.chest),
    hips: optional(row.hips),
    notes: row.notes,
    createdAt: row.created_at,
  }))
}

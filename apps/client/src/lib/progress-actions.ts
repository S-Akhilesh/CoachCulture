"use server"

import { revalidatePath } from "next/cache"

import { reportError } from "@formfit/shared/monitoring/server"
import {
  type ProgressEntry,
  validateProgressEntry,
} from "@formfit/shared/portal-data"
import { createClient } from "@formfit/shared/supabase/server"

import {
  type LogActionResult,
  SESSION_EXPIRED,
  getClientId,
  isUuid,
  saveFailed,
} from "@/lib/log-action-utils"

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Adds entries made in the browser. Each keeps the id it was created with, so
 * sending one again after a dropped connection doesn't add it twice.
 */
export async function saveProgressEntries(
  entries: ProgressEntry[]
): Promise<LogActionResult> {
  const clientId = await getClientId()
  if (!clientId) return { ok: false, error: SESSION_EXPIRED }

  // Server actions accept any POST body, so check every field.
  const input = Array.isArray(entries) ? entries : []
  if (input.length > 1000) return { ok: false, error: "Too many entries at once." }

  // The client's own day can be one ahead of UTC's.
  const lastDay = new Date(Date.now() + DAY_MS).toISOString().slice(0, 10)
  const rows = []
  for (const entry of input) {
    const id = String(entry?.id ?? "").replace(/^pe-/, "")
    const problem = isUuid(id)
      ? validateProgressEntry(entry, lastDay)
      : "That entry isn't valid."
    if (problem) return { ok: false, error: problem }
    rows.push({
      id,
      client_id: clientId,
      recorded_at: `${entry.date}T12:00:00Z`,
      body_weight: entry.weight,
      waist: entry.waist,
      chest: entry.chest,
      hips: entry.hips,
      notes: entry.notes,
    })
  }

  const supabase = await createClient()
  const { error } = await supabase
    .from("progress_entries")
    .upsert(rows, { onConflict: "id", ignoreDuplicates: true })
  if (error) return saveFailed(error.message)

  revalidatePath(`/${clientId}`, "layout")
  return { ok: true }
}

export async function deleteProgressEntry(
  entryId: string
): Promise<LogActionResult> {
  const clientId = await getClientId()
  if (!clientId) return { ok: false, error: SESSION_EXPIRED }
  if (!isUuid(entryId)) return { ok: false, error: "That entry isn't valid." }

  const supabase = await createClient()
  const { error } = await supabase
    .from("progress_entries")
    .delete()
    .eq("id", entryId)
    .eq("client_id", clientId)
  if (error) {
    reportError("delete progress entry", error)
    return { ok: false, error: "Couldn't delete the entry. Try again." }
  }

  revalidatePath(`/${clientId}`, "layout")
  return { ok: true }
}

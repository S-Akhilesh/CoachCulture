"use server"

import { revalidatePath } from "next/cache"

import {
  type ClientDetailsErrors,
  type ClientDetailsValues,
  validateClientDetails,
} from "@formfit/shared/clients-data"
import { reportError } from "@formfit/shared/monitoring/server"
import { requireCoachProfile } from "@formfit/shared/supabase/auth"
import { createClient } from "@formfit/shared/supabase/server"

export type ClientActionResult =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: ClientDetailsErrors }

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function getCoachId(): Promise<string | null> {
  try {
    const coach = await requireCoachProfile()
    return coach.user.id
  } catch {
    return null
  }
}

export async function updateClientDetails(
  clientId: string,
  input: ClientDetailsValues
): Promise<ClientActionResult> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: "Your session expired. Sign in again." }
  if (!UUID_RE.test(clientId)) return { ok: false, error: "Unknown client." }

  // Server actions are reachable by direct POST, so never trust the shape.
  const values: ClientDetailsValues = {
    fitnessGoal: String(input?.fitnessGoal ?? "").trim(),
    status: input?.status === "inactive" ? "inactive" : "active",
    startDate: String(input?.startDate ?? ""),
    notes: String(input?.notes ?? "").trim(),
  }

  const fieldErrors = validateClientDetails(values)
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, error: "Check the highlighted fields.", fieldErrors }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("coach_clients")
    .update({
      fitness_goal: values.fitnessGoal,
      status: values.status,
      start_date: values.startDate,
    })
    .eq("coach_id", coachId)
    .eq("client_id", clientId)
    .select("id")

  if (error) {
    reportError("save client details", error)
    return { ok: false, error: "Couldn't save changes. Try again." }
  }
  const relationship = data[0]
  if (!relationship) return { ok: false, error: "Client not found." }

  // Notes live apart from coach_clients because clients can read that row.
  const { error: notesError } = await supabase
    .from("coach_client_notes")
    .upsert({ coach_client_id: relationship.id, notes: values.notes })

  if (notesError) {
    reportError("save client notes", notesError)
    return { ok: false, error: "Couldn't save the notes. Try again." }
  }

  revalidatePath("/clients")
  revalidatePath(`/clients/${clientId}`)
  revalidatePath("/")
  return { ok: true }
}

export async function revokeInvitation(
  invitationId: string
): Promise<ClientActionResult> {
  const coachId = await getCoachId()
  if (!coachId) return { ok: false, error: "Your session expired. Sign in again." }
  if (!UUID_RE.test(invitationId)) return { ok: false, error: "Unknown invitation." }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from("client_invitations")
    .update({ status: "revoked", revoked_at: new Date().toISOString() })
    .eq("id", invitationId)
    .eq("coach_id", coachId)
    .eq("status", "pending")
    .select("id")

  if (error) {
    reportError("cancel invitation", error)
    return { ok: false, error: "Couldn't cancel the invitation. Try again." }
  }
  if (!data || data.length === 0) {
    return { ok: false, error: "That invitation was already used or cancelled." }
  }

  revalidatePath("/clients")
  return { ok: true }
}

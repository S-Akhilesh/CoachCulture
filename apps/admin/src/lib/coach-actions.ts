"use server"

import { revalidatePath } from "next/cache"

import { reportError } from "@formfit/shared/monitoring/server"
import type { CoachStatus } from "@formfit/shared/supabase/auth"
import { createClient } from "@formfit/shared/supabase/server"

import { COACH_STATUSES } from "@/lib/coaches"

type Result = { ok: true } | { ok: false; error: string }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Runs as the signed-in admin. The database checks they are one, that the
 * change makes sense, and writes the log entry along with it.
 */
export async function setCoachStatus(
  coachId: string,
  status: CoachStatus,
  reason: string
): Promise<Result> {
  // Server actions are reachable by direct POST, so never trust the shape.
  if (
    typeof coachId !== "string" ||
    !UUID_RE.test(coachId) ||
    !COACH_STATUSES.some((item) => item.value === status)
  ) {
    return { ok: false, error: "Unknown coach. Refresh the page." }
  }
  const note = String(reason ?? "").trim()
  if (note.length > 500) return { ok: false, error: "Keep the reason under 500 characters." }

  const supabase = await createClient()
  const { error } = await supabase.rpc("admin_set_coach_status", {
    p_coach_id: coachId,
    p_status: status,
    p_reason: note,
  })

  if (error) {
    if (error.code === "42501") return { ok: false, error: "Your session expired. Sign in again." }
    if (error.code === "22023") return { ok: false, error: "Add a reason." }
    if (error.code === "55000") {
      return { ok: false, error: "This coach's status has changed. Refresh the page." }
    }
    reportError("change coach status", error)
    return { ok: false, error: "Couldn't save the change. Try again." }
  }

  revalidatePath("/coaches")
  revalidatePath("/activity")
  return { ok: true }
}

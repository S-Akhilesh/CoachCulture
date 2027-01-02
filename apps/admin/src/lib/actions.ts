"use server"

import { revalidatePath } from "next/cache"

import { reportAuthFailure, reportError } from "@formfit/shared/monitoring/server"
import { createAdminClient } from "@formfit/shared/supabase/admin"
import type { CoachStatus } from "@formfit/shared/supabase/auth"
import { sendPasswordResetFor } from "@formfit/shared/supabase/password-reset"
import { createClient } from "@formfit/shared/supabase/server"

import { type Result, UUID_RE, adminError } from "@/lib/action-result"
import { tellCoachTheyAreApproved } from "@/lib/coach-approved"
import { COACH_TABS } from "@/lib/lists"

// These run as the signed-in admin. The database checks they are one, that the
// change makes sense, and writes the log entry along with it. Server actions
// are reachable by direct POST, so never trust the shape of what comes in.

const STALE: Result = { ok: false, error: "This has changed since. Refresh the page." }

const isId = (value: unknown): value is string => typeof value === "string" && UUID_RE.test(value)

function cleanReason(reason: unknown): string | null {
  const text = String(reason ?? "").trim()
  return text.length <= 500 ? text : null
}

export async function setCoachStatus(
  coachId: string,
  status: CoachStatus,
  reason: string
): Promise<Result> {
  if (!isId(coachId) || !COACH_TABS.some((item) => item.status === status)) return STALE
  const cleaned = cleanReason(reason)
  if (cleaned === null) return { ok: false, error: "Keep the reason under 500 characters." }

  const supabase = await createClient()
  const { error } = await supabase.rpc("admin_set_coach_status", {
    p_coach_id: coachId,
    p_status: status,
    p_reason: cleaned,
  })
  if (error) {
    return adminError("change coach status", error, "This coach's status has changed. Refresh the page.")
  }

  const note = status === "approved" ? await tellCoachTheyAreApproved(coachId) : undefined
  revalidatePath("/", "layout")
  return { ok: true, note }
}

export type CoachOption = { id: string; name: string; email: string }

/** Approved coaches to choose from. Null when they couldn't be loaded. */
export async function findCoaches(search: string): Promise<CoachOption[] | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("admin_list_coaches", {
    p_status: "approved",
    p_search: String(search ?? "").slice(0, 100),
    p_limit: 20,
  })
  if (error) {
    adminError("find coaches", error, "")
    return null
  }
  return data.map((coach) => ({
    id: coach.id,
    name: coach.full_name || coach.email,
    email: coach.email,
  }))
}

export async function moveClient(
  clientId: string,
  coachId: string,
  reason: string
): Promise<Result> {
  if (!isId(clientId) || !isId(coachId)) return STALE
  const note = cleanReason(reason)
  if (note === null) return { ok: false, error: "Keep the reason under 500 characters." }

  const supabase = await createClient()
  const { error } = await supabase.rpc("admin_move_client", {
    p_client_id: clientId,
    p_coach_id: coachId,
    p_reason: note,
  })
  if (error) {
    return adminError(
      "move client",
      error,
      "They're already with this coach, or the coach is no longer active. Refresh the page."
    )
  }

  revalidatePath("/", "layout")
  return { ok: true }
}

export async function cancelInvitation(invitationId: string): Promise<Result> {
  if (!isId(invitationId)) return STALE

  const supabase = await createClient()
  const { error } = await supabase.rpc("admin_cancel_invitation", {
    p_invitation_id: invitationId,
  })
  if (error) {
    return adminError("cancel invitation", error, "This invitation was already used or cancelled.")
  }

  revalidatePath("/", "layout")
  return { ok: true }
}

export async function sendPasswordReset(userId: string): Promise<Result> {
  if (!isId(userId)) return STALE

  // Checked first: a link to the wrong place is worse than none.
  const coach = process.env.NEXT_PUBLIC_COACH_APP_URL?.replace(/\/$/, "")
  const client = process.env.NEXT_PUBLIC_CLIENT_APP_URL?.replace(/\/$/, "")
  if (!coach || !client) {
    return { ok: false, error: "The coach and client app addresses aren't set up for this app." }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .rpc("admin_request_password_reset", { p_user_id: userId })
    .single()
  if (error) {
    return adminError(
      "request password reset",
      error,
      "This account belongs to an admin, so its password can't be reset here."
    )
  }
  revalidatePath("/activity")

  const { error: emailError } = await sendPasswordResetFor(data.email, data.role === "coach" ? coach : client)
  if (emailError) {
    if (emailError.code === "over_email_send_rate_limit") {
      return { ok: false, error: "An email was just sent. Wait a minute before sending another." }
    }
    reportAuthFailure("send password reset for someone", emailError)
    return { ok: false, error: "Couldn't send the email. Try again later." }
  }
  return { ok: true }
}

export async function setPortfolioHidden(
  coachId: string,
  hidden: boolean,
  reason: string
): Promise<Result> {
  if (!isId(coachId) || typeof hidden !== "boolean") return STALE
  const note = cleanReason(reason)
  if (note === null) return { ok: false, error: "Keep the reason under 500 characters." }

  const supabase = await createClient()
  const { error } = await supabase.rpc("admin_set_portfolio_hidden", {
    p_coach_id: coachId,
    p_hidden: hidden,
    p_reason: note,
  })
  if (error) {
    return adminError("hide portfolio", error, "This page has already changed. Refresh the list.")
  }

  revalidatePath("/", "layout")
  return { ok: true }
}

/** On or off the landing site's home page. */
export async function setPortfolioFeatured(coachId: string, featured: boolean): Promise<Result> {
  if (!isId(coachId) || typeof featured !== "boolean") return STALE

  const supabase = await createClient()
  const { error } = await supabase.rpc("admin_set_portfolio_featured", {
    p_coach_id: coachId,
    p_featured: featured,
  })
  if (error?.code === "54000") {
    return { ok: false, error: "The home page already shows 6 coaches. Take one off first." }
  }
  if (error) {
    return adminError("feature portfolio", error, "This page has already changed. Refresh the list.")
  }

  revalidatePath("/", "layout")
  return { ok: true }
}

/** Where people's pictures are, each in a folder named after their id. */
const PICTURE_BUCKETS = ["progress-photos", "portfolio"]

async function removePictures(userId: string): Promise<boolean> {
  const { storage } = createAdminClient()
  for (const name of PICTURE_BUCKETS) {
    const bucket = storage.from(name)
    // A page at a time. Nobody can have anywhere near this many.
    for (let page = 0; page < 10; page++) {
      const { data: files, error: listError } = await bucket.list(userId, { limit: 100 })
      if (listError) {
        reportError("list pictures of a deleted account", listError)
        return false
      }
      if (files.length === 0) break
      const { error } = await bucket.remove(files.map((file) => `${userId}/${file.name}`))
      if (error) {
        reportError("remove pictures of a deleted account", error)
        return false
      }
    }
  }
  return true
}

/** For good. The database refuses admins, and coaches who still have clients. */
export async function deleteAccount(userId: string, reason: string): Promise<Result> {
  if (!isId(userId)) return STALE
  const note = cleanReason(reason)
  if (note === null) return { ok: false, error: "Keep the reason under 500 characters." }
  if (!note) return { ok: false, error: "Add a reason." }

  const refused = (error: { code?: string; message: string }): Result =>
    error.code === "23503"
      ? {
          ok: false,
          error:
            "This coach still has clients. Search for the coach under Clients, move everyone listed, then try again.",
        }
      : adminError(
          "delete account",
          error,
          "This account belongs to an admin or is already deleted, so it can't be deleted here."
        )

  // The pictures go with the service role, so ask the database first whether
  // this admin may do this. They go before the account: if this stops halfway,
  // the account is still in the list to try again.
  const supabase = await createClient()
  const { error: checkError } = await supabase.rpc("admin_check_delete_account", {
    p_user_id: userId,
  })
  if (checkError) return refused(checkError)
  if (!(await removePictures(userId))) {
    return { ok: false, error: "Couldn't delete their pictures, so the account is still there. Try again." }
  }

  const { error } = await supabase.rpc("admin_delete_account", {
    p_user_id: userId,
    p_reason: note,
  })
  if (error) return refused(error)
  revalidatePath("/", "layout")

  // Anything they uploaded in between. Nothing can be added from here on.
  if (!(await removePictures(userId))) {
    return {
      ok: false,
      error: `The account is deleted, but a picture may be left. In Supabase Storage, delete the folder ${userId} from ${PICTURE_BUCKETS.join(" and ")}.`,
    }
  }
  return { ok: true }
}

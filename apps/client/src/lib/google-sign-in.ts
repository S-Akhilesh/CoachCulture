import "server-only"

import type { User } from "@supabase/supabase-js"

import { reportError } from "@formfit/shared/monitoring/server"
import { takeGoogleFlow, turnAway } from "@formfit/shared/supabase/google"
import {
  adminCreateCoachClientLink,
  adminMarkInvitationAccepted,
  adminUpdateProfileName,
} from "@formfit/shared/supabase/provisioning"
import { createClient } from "@formfit/shared/supabase/server"

import { openInvitation } from "@/lib/invitations"

/** Back to the page they started from, saying what went wrong. */
function backTo(flow: string, error: string) {
  const page = flow === "login" ? "/login" : `/invite/${encodeURIComponent(flow)}`
  return `${page}?error=${error}`
}

/** They changed their mind, or Google or Supabase refused. */
export async function cancelGoogleSignIn(): Promise<string> {
  return backTo(await takeGoogleFlow(), "google")
}

/** Decides where someone goes when Google sends them back, signed in. */
export async function finishGoogleSignIn(user: User): Promise<string> {
  const flow = await takeGoogleFlow()
  const refuse = async (error: string) => {
    await turnAway(user)
    return backTo(flow, error)
  }

  try {
    const supabase = await createClient()
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("role, full_name, coach:coach_clients!coach_clients_client_id_fkey(status)")
      .eq("id", user.id)
      .single()
    if (error) throw new Error(error.message)
    if (profile.role !== "client") return await refuse("client_required")

    if (flow === "login") {
      if (profile.coach?.status === "active") return `/${user.id}`
      return await refuse(profile.coach ? "no_coach" : "no_account")
    }

    if (profile.coach) return await refuse("linked")
    const opened = await openInvitation(flow)
    if ("error" in opened) return await refuse("unavailable")
    const { invitation } = opened
    // The coach chose who to invite. A link on its own doesn't let in anyone else.
    if (user.email?.toLowerCase() !== invitation.email.toLowerCase()) {
      return await refuse("google_email")
    }

    if (!profile.full_name) await adminUpdateProfileName(user.id, invitation.full_name)
    await adminCreateCoachClientLink(invitation.coach_id, user.id)
    await adminMarkInvitationAccepted(invitation.id, user.id)
    return `/${user.id}`
  } catch (error) {
    reportError("finish Google sign-in", error)
    return await refuse("google")
  }
}

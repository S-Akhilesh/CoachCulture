import "server-only"

import type { User } from "@supabase/supabase-js"

import { reportError } from "@formfit/shared/monitoring/server"
import { isUnusedAccount, takeGoogleFlow, turnAway } from "@formfit/shared/supabase/google"
import { adminSetUserRole } from "@formfit/shared/supabase/provisioning"
import { enforceRateLimit, getRequestClientKey } from "@formfit/shared/supabase/rate-limit"
import { createClient } from "@formfit/shared/supabase/server"

/** Decides where someone goes when Google sends them back, signed in. */
export async function finishGoogleSignIn(user: User): Promise<string> {
  const flow = await takeGoogleFlow()
  try {
    const supabase = await createClient()
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single()
    if (error) throw new Error(error.message)
    if (profile.role === "coach") return "/"

    if (!(await isUnusedAccount(user.id))) {
      await turnAway(user)
      return "/login?error=coach_required"
    }
    // Only the sign-up page explains what a coach account is and agrees to.
    if (flow !== "signup") {
      await turnAway(user)
      return "/login?error=no_account"
    }

    const rate = await enforceRateLimit({
      bucket: "coach_signup",
      subjects: ["google", await getRequestClientKey()],
    })
    if (!rate.ok) {
      await turnAway(user)
      return "/login?error=too_many"
    }
    // They still wait for an admin's approval, like every new coach.
    await adminSetUserRole(user.id, "coach")
    return "/"
  } catch (error) {
    reportError("finish Google sign-in", error)
    await turnAway(user)
    return "/login?error=google"
  }
}

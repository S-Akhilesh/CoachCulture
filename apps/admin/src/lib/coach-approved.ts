import "server-only"

import { sendEmail } from "@formfit/shared/email/send"
import { coachApprovedEmail } from "@formfit/shared/email/templates"
import { reportError } from "@formfit/shared/monitoring/server"
import { createAdminClient } from "@formfit/shared/supabase/admin"

/**
 * Emails a coach that they can start, right after an admin approved them. Does
 * nothing when a suspended coach was reactivated. Returns what the admin should
 * know if the coach wasn't told. Call it only once the database has accepted the
 * change: this reads with the service role.
 */
export async function tellCoachTheyAreApproved(coachId: string): Promise<string | undefined> {
  try {
    const admin = createAdminClient()
    const [change, account, profile] = await Promise.all([
      admin
        .from("admin_actions")
        .select("action")
        .eq("target_id", coachId)
        .order("id", { ascending: false })
        .limit(1)
        .single(),
      admin.auth.admin.getUserById(coachId),
      admin.from("profiles").select("full_name").eq("id", coachId).single(),
    ])
    const error = change.error ?? account.error ?? profile.error
    if (error) throw new Error(error.message)
    if (change.data?.action !== "approve_coach") return

    const user = account.data.user
    // Until it's confirmed, the address could be someone else's.
    if (!user?.email || !user.email_confirmed_at) {
      return "They haven't confirmed their email yet, so we didn't email them."
    }

    const url = process.env.NEXT_PUBLIC_COACH_APP_URL?.replace(/\/$/, "")
    if (!url) throw new Error("NEXT_PUBLIC_COACH_APP_URL is not set")
    await sendEmail({
      to: user.email,
      ...coachApprovedEmail({ name: profile.data?.full_name ?? "", url }),
    })
  } catch (error) {
    reportError("email a coach that they're approved", error)
    return "We couldn't email them, so let them know yourself."
  }
}

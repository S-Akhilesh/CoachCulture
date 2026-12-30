import "server-only"

import { sendEmail } from "@formfit/shared/email/send"
import { coachRequestEmail } from "@formfit/shared/email/templates"
import { reportError } from "@formfit/shared/monitoring/server"
import { createAdminClient } from "@formfit/shared/supabase/admin"

import { getAdminAppUrl } from "@/lib/app-urls"

/**
 * Emails every admin that a coach is waiting for approval, once. If nobody could
 * be emailed, the coach's next visit tries again. Never throws.
 */
export async function tellAdminsAboutCoach(coach: { id: string; name: string; email: string }) {
  try {
    const admin = createAdminClient()
    const setEmailedAt = (at: string | null) =>
      admin.from("coach_access").update({ admins_emailed_at: at }).eq("coach_id", coach.id)

    // Claimed before sending, so two visits at once don't both send it.
    const claim = await setEmailedAt(new Date().toISOString())
      .eq("status", "pending")
      .is("admins_emailed_at", null)
      .select("coach_id")
    if (claim.error) throw new Error(claim.error.message)
    if (claim.data.length === 0) return

    let sent = 0
    try {
      for (const to of await adminEmails()) {
        try {
          await sendEmail({
            to,
            ...coachRequestEmail({ ...coach, url: `${getAdminAppUrl()}/coaches` }),
          })
          sent += 1
        } catch (error) {
          reportError("email an admin about a new coach", error)
        }
      }
    } finally {
      if (sent === 0) {
        const { error } = await setEmailedAt(null)
        if (error) reportError("retry the email about a new coach", error)
      }
    }
  } catch (error) {
    reportError("tell admins about a new coach", error)
  }
}

async function adminEmails(): Promise<string[]> {
  const admin = createAdminClient()
  const admins = await admin.from("platform_admins").select("user_id")
  if (admins.error) throw new Error(admins.error.message)

  const profiles = await admin
    .from("profiles")
    .select("email")
    .in("id", admins.data.map((row) => row.user_id))
  if (profiles.error) throw new Error(profiles.error.message)
  return profiles.data.map((row) => row.email)
}

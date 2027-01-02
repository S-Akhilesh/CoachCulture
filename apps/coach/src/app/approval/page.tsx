import { redirect } from "next/navigation"
import { after, connection } from "next/server"

import { reportError } from "@formfit/shared/monitoring/server"
import { getAuthenticatedProfile, isApprovedCoach } from "@formfit/shared/supabase/auth"
import { createClient } from "@formfit/shared/supabase/server"

import { AuthShell } from "@/components/auth/auth-shell"
import { HeardFromQuestion } from "@/components/auth/heard-from-question"
import { SignOutButton } from "@/components/auth/sign-out-button"
import { tellAdminsAboutCoach } from "@/lib/coach-request"

export const instant = false

/** Where signed-in coaches land until an admin lets them work. */
const messages = {
  pending: {
    title: "Waiting for approval",
    description:
      "Thanks for signing up. We're reviewing your account and will email you once it's approved.",
  },
  rejected: {
    title: "Account not approved",
    description:
      "We couldn't approve this coach account. If you think that's a mistake, contact CoachCulture.",
  },
  suspended: {
    title: "Account suspended",
    description:
      "Your coach account is on hold. Your clients can still see their plans and history. Contact CoachCulture to reopen it.",
  },
}

async function hasAnswered(coachId: string) {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("coach_access")
    .select("heard_from")
    .eq("coach_id", coachId)
    .maybeSingle()
  // Not worth bothering anyone about: the question just isn't shown.
  if (error) reportError("check how a coach heard about us", error)
  return !data || data.heard_from !== null
}

export default async function ApprovalPage() {
  await connection()
  const session = await getAuthenticatedProfile()

  if (!session || session.profile.role !== "coach") redirect("/login")
  if (isApprovedCoach(session)) redirect("/")

  const status = session.coachStatus
  // Every new coach lands here once their email is confirmed, however they signed up.
  if (status === "pending") {
    const { id, full_name: name, email } = session.profile
    after(() => tellAdminsAboutCoach({ id, name, email }))
  }
  const ask = status === "pending" && !(await hasAnswered(session.profile.id))
  const message = messages[status && status !== "approved" ? status : "pending"]

  return (
    <AuthShell title={message.title} description={message.description}>
      {ask ? (
        <div className="mb-6 border-b border-border pb-6">
          <HeardFromQuestion />
        </div>
      ) : null}
      <p className="text-center text-sm text-muted-foreground">
        Signed in as <span className="break-all text-foreground">{session.profile.email}</span>
      </p>
      <div className="mx-auto mt-2 w-fit">
        <SignOutButton />
      </div>
    </AuthShell>
  )
}

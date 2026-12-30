import { redirect } from "next/navigation"
import { after, connection } from "next/server"

import { getAuthenticatedProfile, isApprovedCoach } from "@formfit/shared/supabase/auth"

import { AuthShell } from "@/components/auth/auth-shell"
import { SignOutButton } from "@/components/auth/sign-out-button"
import { tellAdminsAboutCoach } from "@/lib/coach-request"

export const instant = false

/** Where signed-in coaches land until an admin lets them work. */
const messages = {
  pending: {
    title: "Waiting for approval",
    description:
      "Thanks for signing up. We're reviewing your account. Once it's approved, refresh this page to open your studio.",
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
  const message = messages[status && status !== "approved" ? status : "pending"]

  return (
    <AuthShell title={message.title} description={message.description}>
      <p className="text-center text-sm text-muted-foreground">
        Signed in as <span className="break-all text-foreground">{session.profile.email}</span>
      </p>
      <div className="mx-auto mt-2 w-fit">
        <SignOutButton />
      </div>
    </AuthShell>
  )
}

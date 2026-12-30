import Link from "next/link"
import { redirect } from "next/navigation"

import { reportError } from "@formfit/shared/monitoring/server"
import {
  hashInviteToken,
  isInviteExpired,
} from "@formfit/shared/supabase/invitations"
import {
  adminFindInvitationByTokenHash,
  adminMarkInvitationExpired,
} from "@formfit/shared/supabase/provisioning"

import { GoogleSignIn } from "@formfit/ui/google-button"

import { AuthForm } from "@/components/auth/auth-form"
import { AuthShell } from "@/components/auth/auth-shell"
import { getLandingUrl } from "@/lib/app-urls"
import { acceptClientInvitation, acceptInvitationWithGoogle } from "@/lib/auth-actions"

export const instant = false

function googleErrorMessage(error: string | undefined, email: string) {
  switch (error) {
    case "google":
      return "Google sign-in didn't finish. Try again, or choose a password below."
    case "google_email":
      return `This invitation is for ${email}. Choose the Google account with that address, or ask your coach to invite the one you use.`
    case "client_required":
      return "That Google email belongs to a coach account."
    case "linked":
      return "That Google account is already linked to a coach."
    case "unavailable":
      return "This coach can't take on clients right now. Contact them for help."
    case "too_many":
      return "Too many attempts. Please wait and try again."
    default:
      return null
  }
}

export default async function AcceptInvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ error?: string }>
}) {
  const { token } = await params
  const { error: errorCode } = await searchParams

  if (!token) {
    redirect("/login")
  }

  let errorMessage: string | null = null
  let email = ""
  let fullName = ""

  try {
    const invitation = await adminFindInvitationByTokenHash(
      hashInviteToken(token)
    )

    if (!invitation) {
      errorMessage = "This invitation link is invalid."
    } else if (invitation.status === "accepted") {
      errorMessage = "This invitation has already been used."
    } else if (invitation.status === "revoked") {
      errorMessage = "This invitation was revoked by your coach."
    } else if (
      invitation.status === "expired" ||
      isInviteExpired(invitation.expires_at)
    ) {
      if (invitation.status === "pending") {
        await adminMarkInvitationExpired(invitation.id)
      }
      errorMessage = "This invitation has expired."
    } else if (invitation.status !== "pending") {
      errorMessage = "This invitation cannot be accepted."
    } else {
      email = invitation.email
      fullName = invitation.full_name
    }
  } catch (error) {
    reportError("open invitation", error)
    errorMessage =
      error instanceof Error
        ? error.message
        : "Unable to verify this invitation."
  }

  if (errorMessage) {
    return (
      <AuthShell title="Invitation unavailable" description={errorMessage}>
        <p className="text-center text-sm text-muted-foreground">
          <Link href="/login" className="font-medium text-primary hover:underline">
            Go to sign in
          </Link>
        </p>
      </AuthShell>
    )
  }

  const problem = googleErrorMessage(errorCode, email)

  return (
    <AuthShell
      title="Join your coach"
      description="Create your CoachCulture client account to access your personalized program."
    >
      <div className="space-y-4">
        {problem ? (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {problem}
          </p>
        ) : null}
        <p className="text-sm text-muted-foreground">
          By accepting, you agree to our{" "}
          <a
            href={`${getLandingUrl()}/terms`}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-primary underline underline-offset-4"
          >
            terms of service
          </a>{" "}
          and that CoachCulture stores your plans, logs, check-ins, measurements,
          photos and messages and shows them to your coach. You must be 18 or over. Read the{" "}
          <a
            href={`${getLandingUrl()}/privacy`}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-primary underline underline-offset-4"
          >
            privacy policy
          </a>.
        </p>
        <GoogleSignIn action={acceptInvitationWithGoogle}>
          <input type="hidden" name="token" value={token} />
        </GoogleSignIn>
        <AuthForm
          action={acceptClientInvitation}
          submitLabel="Accept invitation"
          hiddenFields={{ token }}
          fields={[
            {
              name: "fullName",
              label: "Full name",
              autoComplete: "name",
              defaultValue: fullName,
            },
            {
              name: "email",
              label: "Email",
              type: "email",
              defaultValue: email,
              readOnly: true,
              required: false,
            },
            {
              name: "password",
              label: "Password",
              type: "password",
              autoComplete: "new-password",
            },
            {
              name: "confirmPassword",
              label: "Confirm password",
              type: "password",
              autoComplete: "new-password",
            },
          ]}
          footer={
            <p className="text-center text-xs">
              Already registered? Use Google or your existing password to link this
              invitation to your account.
            </p>
          }
        />
      </div>
    </AuthShell>
  )
}

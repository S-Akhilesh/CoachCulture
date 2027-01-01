import type { Metadata } from "next"
import Link from "next/link"

import { GoogleSignIn } from "@formfit/ui/google-button"

import { AuthForm } from "@/components/auth/auth-form"
import { AuthShell } from "@/components/auth/auth-shell"
import { getLandingUrl } from "@/lib/app-urls"
import { signUpCoach, signUpCoachWithGoogle } from "@/lib/auth-actions"

const title = "Join CoachCulture as a coach"
const description = "Send plans, track clients and chat, all in one place. Free for now."

// Coaches are sent this link, so it gets a picture and text when it's shared.
export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "CoachCulture",
    title,
    description,
    images: [
      {
        url: `${getLandingUrl()}/share.png`,
        width: 1200,
        height: 630,
        alt: "CoachCulture. Send the plan. See it done.",
      },
    ],
  },
  twitter: { card: "summary_large_image" },
}

export default function CoachSignupPage() {
  return (
    <AuthShell
      title="Create coach account"
      description="For coaches only. We review each new account before it opens. If you're a client, use the invite link from your coach instead."
    >
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          By creating an account, you agree to our{" "}
          <a
            href={`${getLandingUrl()}/terms`}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-primary underline underline-offset-4"
          >
            terms of service
          </a>{" "}
          and to how we use your information, explained in our{" "}
          <a
            href={`${getLandingUrl()}/privacy`}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-primary underline underline-offset-4"
          >
            privacy policy
          </a>.
        </p>
        <GoogleSignIn action={signUpCoachWithGoogle} />
        <AuthForm
          action={signUpCoach}
          stopBots
          submitLabel="Create coach account"
          fields={[
            {
              name: "fullName",
              label: "Full name",
              autoComplete: "name",
              placeholder: "Alex Coach",
            },
            {
              name: "email",
              label: "Email",
              type: "email",
              autoComplete: "email",
              placeholder: "you@studio.com",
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
            <p className="text-center">
              Already have an account?{" "}
              <Link href="/login" className="font-medium text-primary hover:underline">
                Sign in
              </Link>
            </p>
          }
        />
      </div>
    </AuthShell>
  )
}

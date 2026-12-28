import { redirect } from "next/navigation"

import { createClient } from "@formfit/shared/supabase/server"

import { CodeForm, SetupForm } from "@/components/sign-in-forms"
import { SignInShell } from "@/components/sign-in-shell"
import { SignOutButton } from "@/components/sign-out-button"
import { getAdminState } from "@/lib/admin-session"

export const instant = false

export default async function VerifyPage() {
  const state = await getAdminState()
  if (state.step === "password") redirect("/login")
  if (state.step === "done") redirect("/coaches")

  const supabase = await createClient()
  const { data, error } = await supabase.auth.mfa.listFactors()
  if (error) throw new Error(error.message)
  const isSetUp = data.totp.length > 0

  return (
    <SignInShell
      title={isSetUp ? "Enter your code" : "Protect your admin account"}
      description={
        isSetUp
          ? "Open your authenticator app and enter the code for CoachCulture Admin."
          : "Admin sign-in needs a code from your phone as well as your password. You set this up once."
      }
    >
      {isSetUp ? <CodeForm /> : <SetupForm />}
      <div className="mt-3 text-center">
        <SignOutButton label="Use a different account" />
      </div>
    </SignInShell>
  )
}

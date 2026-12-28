import { redirect } from "next/navigation"

import { PasswordForm } from "@/components/sign-in-forms"
import { SignInShell } from "@/components/sign-in-shell"
import { getAdminState } from "@/lib/admin-session"

export const instant = false

export default async function LoginPage() {
  const state = await getAdminState()
  if (state.step === "code") redirect("/verify")
  if (state.step === "done") redirect("/coaches")

  return (
    <SignInShell title="Admin sign in" description="For the people who run CoachCulture.">
      <PasswordForm />
    </SignInShell>
  )
}

"use server"

import { redirect } from "next/navigation"

import { reportAuthFailure, reportError } from "@formfit/shared/monitoring/server"
import {
  enforceRateLimit,
  getRequestClientKey,
} from "@formfit/shared/supabase/rate-limit"
import { createClient } from "@formfit/shared/supabase/server"

import { getAdminState } from "@/lib/admin-session"

export type SignInState = { error?: string }

export type SetupState = { error?: string; setup?: { qrCode: string; secret: string } }

// The same answer for a wrong password and for someone who isn't an admin, so
// this page doesn't reveal which accounts exist or run the platform.
const WRONG = "Email or password is incorrect."

export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase()
  const password = String(formData.get("password") ?? "")
  if (!email || !password) return { error: "Enter your email and password." }

  const rate = await enforceRateLimit({
    bucket: "admin_login",
    subjects: [email, await getRequestClientKey()],
  })
  if (!rate.ok) return { error: rate.error }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    reportAuthFailure("admin sign in", error)
    return { error: WRONG }
  }

  const { data: admin, error: adminError } = await supabase
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", data.user.id)
    .maybeSingle()

  if (adminError || !admin) {
    await supabase.auth.signOut({ scope: "local" })
    if (!adminError) return { error: WRONG }
    reportError("admin sign in", adminError)
    return { error: "Couldn't sign you in. Try again." }
  }

  redirect("/verify")
}

/** First sign-in only: links an authenticator app to the account. */
export async function startSetup(): Promise<SetupState> {
  const state = await getAdminState()
  if (state.step !== "code") redirect("/login")

  const supabase = await createClient()
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors()
  if (listError) {
    reportError("list authenticator apps", listError)
    return { error: "Couldn't start the setup. Try again." }
  }
  if (factors.totp.length > 0) redirect("/verify")

  // Left over from a setup that wasn't finished; its secret can't be shown again.
  for (const factor of factors.all) {
    await supabase.auth.mfa.unenroll({ factorId: factor.id })
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "CoachCulture Admin",
    friendlyName: "Authenticator app",
  })
  if (error) {
    reportError("set up authenticator app", error)
    return { error: "Couldn't start the setup. Try again." }
  }

  return { setup: { qrCode: data.totp.qr_code, secret: data.totp.secret } }
}

export async function verifyCode(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const code = String(formData.get("code") ?? "").replace(/\s/g, "")

  const state = await getAdminState()
  if (state.step !== "code") redirect("/login")
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code from your authenticator app." }

  // Per account, not per address: six digits can be guessed from many places.
  const rate = await enforceRateLimit({ bucket: "admin_code", subjects: [state.userId] })
  if (!rate.ok) return { error: rate.error }

  const supabase = await createClient()
  const { data: factors, error: listError } = await supabase.auth.mfa.listFactors()
  if (listError) {
    reportError("list authenticator apps", listError)
    return { error: "Couldn't check the code. Try again." }
  }

  // Once an app is linked, only that one counts.
  const factor = factors.totp[0] ?? factors.all.find((item) => item.factor_type === "totp")
  if (!factor) redirect("/verify")

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code })
  if (error) {
    reportAuthFailure("admin code", error)
    return { error: "That code didn't work. Wait for the next one and try again." }
  }

  redirect("/coaches")
}

export async function signOut() {
  const supabase = await createClient()
  // Only here: the same person may be signed in to the coach app.
  await supabase.auth.signOut({ scope: "local" })
  redirect("/login")
}

import "server-only"

import { cache } from "react"
import { redirect } from "next/navigation"
import { connection } from "next/server"

import { createClient } from "@formfit/shared/supabase/server"

type AdminState =
  | { step: "password" }
  | { step: "code"; userId: string }
  | { step: "done"; userId: string; email: string }

/**
 * How far someone has got with signing in. This decides which page to show;
 * the database checks the same things again (is_admin) before it answers.
 */
export const getAdminState = cache(async (): Promise<AdminState> => {
  await connection()
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data) return { step: "password" }

  const { data: admin, error } = await supabase
    .from("platform_admins")
    .select("user_id")
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!admin) return { step: "password" }

  const { sub: userId, aal, email = "" } = data.claims
  return aal === "aal2" ? { step: "done", userId, email } : { step: "code", userId }
})

/** For pages and their data: sends anyone who isn't fully signed in to finish. */
export async function requireAdminPage(): Promise<{ email: string }> {
  const state = await getAdminState()
  if (state.step === "password") redirect("/login")
  if (state.step === "code") redirect("/verify")
  return { email: state.email }
}

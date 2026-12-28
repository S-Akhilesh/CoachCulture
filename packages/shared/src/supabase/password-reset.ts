import "server-only"

import { createClient } from "@supabase/supabase-js"

import { getSupabasePublicConfig } from "./env"

/**
 * Emails a reset link on someone else's behalf. The usual server client ties
 * the link to the browser that asked for it, which here is the admin's, so this
 * one doesn't: the link carries its own session to /auth/update-password.
 */
export async function sendPasswordResetFor(email: string, appOrigin: string) {
  const { url, publishableKey } = getSupabasePublicConfig()
  const supabase = createClient(url, publishableKey, {
    auth: { flowType: "implicit", autoRefreshToken: false, persistSession: false },
  })
  return supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${appOrigin}/auth/update-password`,
  })
}

import "server-only"

import { cookies } from "next/headers"

import { reportAuthFailure, reportError } from "../monitoring/server"
import { createAdminClient } from "./admin"
import { createClient } from "./server"

/**
 * What someone was doing when they went to Google: "login", "signup", or the
 * token of the invitation they are accepting. In a cookie, because an address
 * would put the token in Supabase's logs.
 */
const FLOW_COOKIE = "google_flow"
const FLOW_SECONDS = 10 * 60

/** Where to send someone to choose their Google account, or null if we can't. */
export async function googleSignInUrl(origin: string, flow: string): Promise<string | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback`,
      // Otherwise a wrong choice is repeated without asking.
      queryParams: { prompt: "select_account" },
    },
  })
  if (error) {
    reportAuthFailure("start Google sign-in", error)
    return null
  }

  const cookieStore = await cookies()
  cookieStore.set(FLOW_COOKIE, flow, {
    httpOnly: true,
    secure: origin.startsWith("https:"),
    sameSite: "lax",
    maxAge: FLOW_SECONDS,
    path: "/auth/callback",
  })
  return data.url
}

/** Route handlers only. Works once. */
export async function takeGoogleFlow(): Promise<string> {
  const cookieStore = await cookies()
  const flow = cookieStore.get(FLOW_COOKIE)?.value
  cookieStore.delete({ name: FLOW_COOKIE, path: "/auth/callback" })
  return flow || "login"
}

/**
 * Whether an account has only just been made and never used. Supabase makes one
 * for anybody who chooses a Google account, invited or not.
 */
export async function isUnusedAccount(userId: string): Promise<boolean> {
  const admin = createAdminClient()
  const none = { count: "exact", head: true } as const
  const [profile, ...rest] = await Promise.all([
    admin.from("profiles").select("id", none).eq("id", userId).eq("role", "client"),
    admin.from("platform_admins").select("user_id", none).eq("user_id", userId),
    admin.from("coach_clients").select("id", none).eq("client_id", userId),
    admin.from("client_invitations").select("id", none).eq("accepted_by", userId),
    admin.from("workout_assignments").select("id", none).eq("client_id", userId),
    admin.from("diet_assignments").select("id", none).eq("client_id", userId),
    admin.from("progress_entries").select("id", none).eq("client_id", userId),
    admin.from("progress_photos").select("id", none).eq("client_id", userId),
  ])
  for (const { error } of [profile, ...rest]) {
    if (error) throw new Error(error.message)
  }
  return profile.count === 1 && rest.every(({ count }) => count === 0)
}

/**
 * Signs out someone who has no business in this app. If choosing Google is all
 * they ever did, their account goes too, so we don't keep a stranger's details.
 */
export async function turnAway(user: { id: string; created_at: string }) {
  const supabase = await createClient()
  // Only here: they may be signed in elsewhere for good reason.
  await supabase.auth.signOut({ scope: "local" })

  const isNew = Date.now() - new Date(user.created_at).getTime() < 60 * 60 * 1000
  if (!isNew) return
  try {
    if (!(await isUnusedAccount(user.id))) return
    const { error } = await createAdminClient().auth.admin.deleteUser(user.id)
    if (error) throw error
  } catch (error) {
    reportError("remove unused Google account", error)
  }
}

import { cache } from "react"

import { hasSupabasePublicConfig } from "./env"
import { createClient as createServerClient } from "./server"
import type { Database } from "./types"

export type UserRole = Database["public"]["Enums"]["user_role"]

export type Profile = Database["public"]["Tables"]["profiles"]["Row"]

export type CoachStatus = Database["public"]["Enums"]["coach_access_status"]

export type AuthUser = {
  id: string
  email: string | undefined
}

export type AuthenticatedProfile = {
  user: AuthUser
  profile: Profile
  /** Whether an admin lets this coach work. Null for clients. */
  coachStatus: CoachStatus | null
}

export class AuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "AuthError"
  }
}

/**
 * Who is signed in, for showing pages. Verifies the token's signature here
 * instead of asking the auth server, so a session ended elsewhere can last
 * until its token expires, as it does for the database's own access rules.
 */
export async function getAuthUser(): Promise<AuthUser | null> {
  // Allow prerender/CI builds without env; treat as signed out.
  if (!hasSupabasePublicConfig()) return null

  const supabase = await createServerClient()
  const { data, error } = await supabase.auth.getClaims()

  if (error || !data) return null

  return { id: data.claims.sub, email: data.claims.email }
}

/** Who is signed in, confirmed by the auth server. For anything that changes data. */
async function getConfirmedUser(): Promise<AuthUser | null> {
  if (!hasSupabasePublicConfig()) return null

  const supabase = await createServerClient()
  const { data, error } = await supabase.auth.getUser()

  if (error || !data.user) return null

  return {
    id: data.user.id,
    email: data.user.email,
  }
}

async function getProfile(
  userId: string
): Promise<Pick<AuthenticatedProfile, "profile" | "coachStatus"> | null> {
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from("profiles")
    .select("*, coach_access(status)")
    .eq("id", userId)
    .maybeSingle()

  if (error) {
    throw new AuthError(error.message)
  }
  if (!data) return null

  const { coach_access, ...profile } = data
  return { profile, coachStatus: coach_access?.status ?? null }
}

/** Layout and page render in the same request, so they share one lookup. */
export const getAuthenticatedProfile = cache(
  async (): Promise<AuthenticatedProfile | null> => withProfile(await getAuthUser())
)

async function withProfile(
  user: AuthUser | null
): Promise<AuthenticatedProfile | null> {
  if (!user) return null

  const found = await getProfile(user.id)
  if (!found) return null

  return { user, ...found }
}

export async function requireAuthenticatedProfile(): Promise<AuthenticatedProfile> {
  const session = await withProfile(await getConfirmedUser())
  if (!session) {
    throw new AuthError("Authentication required")
  }
  return session
}

/**
 * A coach an admin has approved and not suspended. The database applies the
 * same rule (is_coach), so pages must not expect data for anyone else.
 */
export function isApprovedCoach(session: AuthenticatedProfile): boolean {
  return session.profile.role === "coach" && session.coachStatus === "approved"
}

export async function requireCoachProfile(): Promise<AuthenticatedProfile> {
  const session = await requireAuthenticatedProfile()
  if (!isApprovedCoach(session)) {
    throw new AuthError("Coach access required")
  }
  return session
}

export async function requireClientProfile(): Promise<AuthenticatedProfile> {
  const session = await requireAuthenticatedProfile()
  if (session.profile.role !== "client") {
    throw new AuthError("Client access required")
  }
  return session
}

export async function clientHasActiveCoach(clientId: string): Promise<boolean> {
  if (!hasSupabasePublicConfig()) return false

  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from("coach_clients")
    .select("id")
    .eq("client_id", clientId)
    .eq("status", "active")
    .maybeSingle()

  if (error) {
    throw new AuthError(error.message)
  }

  return Boolean(data)
}

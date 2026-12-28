import "server-only"

import { reportError } from "@formfit/shared/monitoring/server"
import { getAuthenticatedProfile, isApprovedCoach } from "@formfit/shared/supabase/auth"

/** Returns the coach's user id, or null when the request isn't from an approved coach. */
export async function getApiCoachId(): Promise<string | null> {
  const session = await getAuthenticatedProfile()
  if (!session || !isApprovedCoach(session)) return null
  return session.user.id
}

export function unauthorized() {
  return Response.json({ error: "Coach sign-in required." }, { status: 401 })
}

export function serverError(message: string) {
  reportError("load library", message)
  return Response.json({ error: "Couldn't load the library." }, { status: 500 })
}

/** Library data is per-coach and changes when they add items; the pickers keep it in memory. */
export const NO_STORE = { "Cache-Control": "private, no-store" }

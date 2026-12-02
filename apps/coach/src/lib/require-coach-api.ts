import "server-only"

import { getAuthenticatedProfile } from "@formfit/shared/supabase/auth"

/** Returns the coach's user id, or null when the request isn't from a signed-in coach. */
export async function getApiCoachId(): Promise<string | null> {
  const session = await getAuthenticatedProfile()
  if (!session || session.profile.role !== "coach") return null
  return session.user.id
}

export function unauthorized() {
  return Response.json({ error: "Coach sign-in required." }, { status: 401 })
}

export function serverError(message: string) {
  console.error(message)
  return Response.json({ error: "Couldn't load the library." }, { status: 500 })
}

/** Library data is per-coach: only the browser may cache it, briefly. */
export const PRIVATE_CACHE = { "Cache-Control": "private, max-age=60" }

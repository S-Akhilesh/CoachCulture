import "server-only"

import { cache } from "react"
import { redirect } from "next/navigation"
import { connection } from "next/server"

import { isDemoModeEnabled, isMockClientId } from "@formfit/shared/demo-mode"
import { getAuthenticatedProfile } from "@formfit/shared/supabase/auth"

/** Layout and page render in the same request, so share one session lookup. */
export const getPortalSession = cache(getAuthenticatedProfile)

/**
 * Who a /[clientId] page is for: a signed-in client's own id, or null for the
 * development-only demo portal, which reads sample data in the browser. Pages
 * check this themselves because a layout doesn't re-run on every navigation.
 */
export async function getPageClientId(
  params: Promise<{ clientId: string }>
): Promise<string | null> {
  await connection()
  const { clientId } = await params
  const session = await getPortalSession()

  if (!session) {
    if (isDemoModeEnabled() && isMockClientId(clientId)) return null
    redirect("/login")
  }
  if (session.profile.role !== "client") {
    redirect("/login?error=client_required")
  }
  if (clientId !== session.user.id) redirect(`/${session.user.id}`)
  return session.user.id
}

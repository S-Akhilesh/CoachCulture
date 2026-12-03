import "server-only"

import { redirect } from "next/navigation"
import { connection } from "next/server"

import { getAuthenticatedProfile } from "@formfit/shared/supabase/auth"

/**
 * For data components inside <Suspense> on coach pages: always request-time
 * (builds without Supabase env must not try to prerender session reads), and
 * sends anyone who isn't a signed-in coach to /login.
 */
export async function getPageCoachId(): Promise<string> {
  await connection()
  const session = await getAuthenticatedProfile()
  if (!session || session.profile.role !== "coach") redirect("/login")
  return session.user.id
}

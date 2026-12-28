import "server-only"

import { redirect } from "next/navigation"
import { connection } from "next/server"

import { getAuthenticatedProfile, isApprovedCoach } from "@formfit/shared/supabase/auth"

/**
 * For data components inside <Suspense> on coach pages: always request-time
 * (builds without Supabase env must not try to prerender session reads), and
 * sends anyone who isn't a signed-in, approved coach away.
 */
export async function getPageCoachId(): Promise<string> {
  await connection()
  const session = await getAuthenticatedProfile()
  if (!session || session.profile.role !== "coach") redirect("/login")
  if (!isApprovedCoach(session)) redirect("/approval")
  return session.user.id
}

import "server-only"

import { revalidatePath } from "next/cache"

import { reportError } from "@formfit/shared/monitoring/server"
import { requireCoachProfile } from "@formfit/shared/supabase/auth"

/** Shared plumbing for the workout and diet plan server actions. */

export type PlanActionResult<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : { data: T }))
  | { ok: false; error: string }

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const SESSION_EXPIRED = "Your session expired. Sign in again."
export const PLAN_GONE = "This plan no longer exists. Refresh the page."

export async function getCoachId(): Promise<string | null> {
  try {
    const coach = await requireCoachProfile()
    return coach.user.id
  } catch {
    return null
  }
}

// Database messages we raise on purpose, rewritten for coaches. Anything else
// is logged and replaced with a generic message.
const KNOWN_ERRORS: [RegExp, string][] = [
  [/(workout|diet) plan not found/i, PLAN_GONE],
  [/unknown exercise/i, "One of the exercises is no longer in your library. Remove it and try again."],
  [/unknown food/i, "One of the foods is no longer in your library. Remove it and try again."],
  [/publish the plan before assigning/i, "Publish the plan before assigning it to clients."],
  [/not on your active roster|active coach relationship/i, "One of those clients is inactive or no longer on your roster."],
  [/unassign every client/i, "Unassign every client from this plan before deleting it."],
  [/one_active_per_client/i, "One of those clients already follows a plan from another coach."],
]

export function friendlyError(message: string): string {
  for (const [pattern, text] of KNOWN_ERRORS) {
    if (pattern.test(message)) return text
  }
  reportError("save plan", message)
  return "Something went wrong saving your changes. Try again."
}

/** Refreshes every page that shows plans or their assignments. */
export function revalidatePlans(section: "/workouts" | "/diet-plans", planId?: string) {
  revalidatePath(section)
  if (planId) revalidatePath(`${section}/${planId}`)
  revalidatePath("/clients")
  revalidatePath("/")
}

export function cleanClientIds(clientIds: unknown): string[] | null {
  const ids = Array.isArray(clientIds) ? [...new Set(clientIds)] : []
  if (ids.length > 500 || ids.some((id) => typeof id !== "string" || !UUID_RE.test(id))) {
    return null
  }
  return ids as string[]
}

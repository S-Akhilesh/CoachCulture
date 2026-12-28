import "server-only"

import { reportError } from "@formfit/shared/monitoring/server"
import { requireClientProfile } from "@formfit/shared/supabase/auth"

/** Shared plumbing for the workout and meal logging server actions. */

export type LogActionResult = { ok: true } | { ok: false; error: string }

export const SESSION_EXPIRED = "Your session expired. Sign in again."

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value)
}

export async function getClientId(): Promise<string | null> {
  try {
    return (await requireClientProfile()).user.id
  } catch {
    return null
  }
}

/** Null or a number from 0 to max; undefined when it is anything else. */
export function optionalNumber(
  value: unknown,
  max: number
): number | null | undefined {
  if (value === null) return null
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined
  return value >= 0 && value <= max ? value : undefined
}

export function saveFailed(message: string): { ok: false; error: string } {
  reportError("save log", message)
  return { ok: false, error: "Couldn't save. Check your connection and try again." }
}

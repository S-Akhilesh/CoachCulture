import "server-only"

import { reportError } from "@formfit/shared/monitoring/server"

/** `note` is for something that worked, but not all of it. */
export type Result = { ok: true; note?: string } | { ok: false; error: string }

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** What went wrong in an admin_* database function, in words for the admin. */
export function adminError(
  action: string,
  error: { code?: string; message: string },
  /** For a change that no longer makes sense (55000). */
  conflict: string
): Result {
  if (error.code === "42501") return { ok: false, error: "Your session expired. Sign in again." }
  if (error.code === "22023") return { ok: false, error: "Add a reason." }
  if (error.code === "55000") return { ok: false, error: conflict }
  reportError(action, error)
  return { ok: false, error: "Something went wrong. Try again." }
}

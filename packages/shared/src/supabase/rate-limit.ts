import "server-only"

import { reportError } from "../monitoring/server"
import { createAdminClient } from "./admin"
import { type RateLimitBucket, rateLimitChecks } from "./rate-limit-rules"

/**
 * Durable rate limit using Postgres (`auth_rate_limits`) via service role.
 * Suitable for multi-instance deployments. Requires migration
 * `20261110150000_auth_rate_limits.sql` (do not auto-push).
 *
 * If the table is missing:
 * - development: allow and warn once
 * - production: deny (fail closed)
 */
export async function enforceRateLimit(input: {
  bucket: RateLimitBucket
  subjects: string[]
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const checks = rateLimitChecks(input.bucket, input.subjects)

  try {
    const admin = createAdminClient()
    // Table types land after migration + supabase:types
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const table = () => (admin as any).from("auth_rate_limits")
    const rows = checks.map(({ bucket, subject_hash }) => ({ bucket, subject_hash }))

    const counts = await Promise.all(
      checks.map(({ windowSeconds }, i) =>
        table()
          .select("id", { count: "exact", head: true })
          .eq("bucket", rows[i].bucket)
          .eq("subject_hash", rows[i].subject_hash)
          .gte("created_at", new Date(Date.now() - windowSeconds * 1000).toISOString())
      )
    )
    const countError = counts.find(({ error }) => error)?.error
    if (countError) {
      return handleMissingTable(countError)
    }

    if (counts.some(({ count }, i) => (count ?? 0) >= checks[i].limit)) {
      return {
        ok: false,
        error: "Too many attempts. Please wait and try again.",
      }
    }

    const { error: insertError } = await table().insert(rows)

    if (insertError) {
      return handleMissingTable(insertError)
    }

    return { ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : "rate limit error"
    if (/auth_rate_limits|schema cache|does not exist/i.test(message)) {
      return handleMissingTable({ message })
    }
    reportError("rate limit", message)
    if (process.env.NODE_ENV === "production") {
      return { ok: false, error: "Unable to process request. Try again later." }
    }
    return { ok: true }
  }
}

let warnedMissingTable = false

function handleMissingTable(error: {
  message: string
  code?: string
}): { ok: true } | { ok: false; error: string } {
  const missing =
    /auth_rate_limits|schema cache|does not exist|Could not find the table/i.test(
      error.message
    ) ||
    error.code === "42P01" ||
    error.code === "PGRST205"

  if (!missing) {
    reportError("rate limit", error)
    if (process.env.NODE_ENV === "production") {
      return { ok: false, error: "Unable to process request. Try again later." }
    }
    return { ok: true }
  }

  if (!warnedMissingTable) {
    warnedMissingTable = true
    console.warn(
      "[formfit] auth_rate_limits table missing. Apply migration 20261110150000_auth_rate_limits.sql. " +
        (process.env.NODE_ENV === "production"
          ? "Failing closed in production."
          : "Allowing requests in development.")
    )
  }

  if (process.env.NODE_ENV === "production") {
    return {
      ok: false,
      error: "Authentication temporarily unavailable. Contact support.",
    }
  }

  return { ok: true }
}

export async function getRequestClientKey(): Promise<string> {
  try {
    const { headers } = await import("next/headers")
    const headerStore = await headers()
    const forwarded = headerStore.get("x-forwarded-for")
    if (forwarded) {
      return forwarded.split(",")[0]?.trim() || "unknown"
    }
    return headerStore.get("x-real-ip")?.trim() || "unknown"
  } catch {
    return "unknown"
  }
}

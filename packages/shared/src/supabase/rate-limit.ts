import "server-only"

import { createHash } from "node:crypto"

import { reportError } from "../monitoring/server"
import { createAdminClient } from "./admin"

export type RateLimitBucket =
  | "login"
  | "coach_signup"
  | "password_reset"
  | "invite_create"
  | "invite_accept"
  | "admin_login"
  | "admin_code"

type Limit = { limit: number; windowSeconds: number }

type RateLimitConfig = Limit & {
  /**
   * A second limit on the first subject alone (an email, or a coach), however
   * many networks or recipients are involved. Generous, because anyone can use
   * up somebody else's.
   */
  overall?: Limit
}

const HOUR = 60 * 60

const DEFAULTS: Record<RateLimitBucket, RateLimitConfig> = {
  login: { limit: 20, windowSeconds: 15 * 60, overall: { limit: 60, windowSeconds: HOUR } },
  coach_signup: { limit: 5, windowSeconds: HOUR },
  password_reset: { limit: 5, windowSeconds: HOUR, overall: { limit: 10, windowSeconds: HOUR } },
  // Each one is an email, so these also protect the person receiving them.
  invite_create: { limit: 5, windowSeconds: HOUR, overall: { limit: 50, windowSeconds: 24 * HOUR } },
  invite_accept: { limit: 20, windowSeconds: HOUR },
  admin_login: { limit: 10, windowSeconds: 15 * 60, overall: { limit: 30, windowSeconds: HOUR } },
  admin_code: { limit: 10, windowSeconds: 15 * 60 },
}

function subjectHash(parts: string[]): string {
  return createHash("sha256")
    .update(parts.join("|"), "utf8")
    .digest("hex")
}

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
  const { overall, ...combined } = DEFAULTS[input.bucket]
  const subjects = input.subjects.map((s) => s.trim().toLowerCase())
  const checks = [{ ...combined, bucket: input.bucket as string, subjects }]
  if (overall) {
    checks.push({ ...overall, bucket: `${input.bucket}_overall`, subjects: subjects.slice(0, 1) })
  }

  try {
    const admin = createAdminClient()
    // Table types land after migration + supabase:types
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const table = () => (admin as any).from("auth_rate_limits")
    const rows = checks.map(({ bucket, subjects }) => ({
      bucket,
      subject_hash: subjectHash([bucket, ...subjects]),
    }))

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

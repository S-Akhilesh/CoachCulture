import { createHash } from "node:crypto"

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
  /** The same for the last subject alone (a network), whatever email it tries. */
  perNetwork?: Limit
  /** Everyone together, in case many networks are used at once. */
  total?: Limit
}

const HOUR = 60 * 60

const DEFAULTS: Record<RateLimitBucket, RateLimitConfig> = {
  login: { limit: 20, windowSeconds: 15 * 60, overall: { limit: 60, windowSeconds: HOUR } },
  // Each one emails whoever's address was typed in. People on one phone network can
  // share an address, so it isn't too strict.
  coach_signup: {
    limit: 5,
    windowSeconds: HOUR,
    perNetwork: { limit: 10, windowSeconds: HOUR },
    total: { limit: 40, windowSeconds: HOUR },
  },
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

/** Every limit that applies to one attempt. Each is counted under its own hash. */
export function rateLimitChecks(name: RateLimitBucket, parts: string[]) {
  const { overall, perNetwork, total, ...combined } = DEFAULTS[name]
  const subjects = parts.map((s) => s.trim().toLowerCase())
  const checks = [{ ...combined, bucket: name as string, subjects }]
  if (overall) {
    checks.push({ ...overall, bucket: `${name}_overall`, subjects: subjects.slice(0, 1) })
  }
  if (perNetwork) {
    checks.push({ ...perNetwork, bucket: `${name}_network`, subjects: subjects.slice(-1) })
  }
  if (total) checks.push({ ...total, bucket: `${name}_total`, subjects: [] })
  return checks.map((check) => ({
    ...check,
    subject_hash: subjectHash([check.bucket, ...check.subjects]),
  }))
}

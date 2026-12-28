import type { ErrorEvent } from "@sentry/core"

/**
 * What an error report may contain. These apps hold health data, so a report
 * is rebuilt from the few fields listed here instead of removing the bad ones
 * from whatever the SDK collected: no user, cookies, headers, form contents,
 * breadcrumbs, variables or location.
 */
export function cleanEvent(event: ErrorEvent): ErrorEvent {
  return {
    type: undefined,
    event_id: event.event_id,
    timestamp: event.timestamp,
    platform: event.platform,
    level: event.level,
    environment: event.environment,
    release: event.release,
    fingerprint: event.fingerprint,
    // Without an address, Sentry looks up the sender's own and stores their
    // city. Its "never infer the IP" setting still keeps the city.
    user: { ip_address: "0.0.0.0" },
    tags: Object.fromEntries(
      ALLOWED_TAGS.flatMap((name) => {
        const value = event.tags?.[name]
        return value == null ? [] : [[name, cleanText(String(value))]]
      })
    ),
    exception: {
      values: event.exception?.values?.map((item) => ({
        type: item.type,
        value: cleanText(item.value ?? ""),
        stacktrace: {
          frames: item.stacktrace?.frames?.map((frame) => ({
            filename: frame.filename && cleanUrl(frame.filename),
            function: frame.function,
            lineno: frame.lineno,
            colno: frame.colno,
            in_app: frame.in_app,
          })),
        },
      })),
    },
  }
}

const ALLOWED_TAGS = ["app", "side", "area", "route", "kind", "code"] as const
export type ReportTags = Partial<Record<(typeof ALLOWED_TAGS)[number], string>>

const MAX_LENGTH = 500

/** Drops the query string, and the secret part of an invite link. */
export function cleanUrl(url: string): string {
  return url
    .replace(/[?#][^]*$/, "")
    .replace(/\/invite\/[^/\s"')]+/g, "/invite/[token]")
}

/** Removes what could identify someone, or what they typed, from a message. */
export function cleanText(text: string): string {
  return (
    text
      .replace(/https?:\/\/[^\s"')]+/g, cleanUrl)
      .replace(/\/invite\/[^/\s"')]+/g, "/invite/[token]")
      // How Postgres and JSON.parse quote the values they reject.
      .replace(/(Failing row contains)[^]*/, "$1 [values]")
      .replace(/(invalid (?:input|byte)[^:]*:)[^]*/, "$1 [value]")
      .replace(/=\([^)]*\)/g, "=([value])")
      .replace(/"[^"]*"(\.*) is not valid JSON/, "[value] is not valid JSON")
      .replace(/[^\s@"'(<=:]+@[^\s@"')>]+\.[a-z]{2,}/gi, "[email]")
      .replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi, "[id]")
      .replace(/(?=[\w-]*\d)[\w-]{24,}/g, "[token]")
      .slice(0, MAX_LENGTH)
  )
}

const NOISE = [
  // Supabase's client reads the clock while Next.js prepares a page. Harmless.
  /unstable value .+ while prerendering/,
  // Next.js cancels requests still running when a page is prepared early.
  /During prerendering, .+ rejects when the prerender is complete/,
  /^NEXT_/,
  /ResizeObserver loop/,
  /(operation|signal|request) (was|is) aborted/i,
]

/** Things that aren't problems anyone can fix. */
export function isNoise(error: unknown): boolean {
  if (error instanceof Error && error.name === "AbortError") return true
  const message = errorMessage(error)
  return NOISE.some((pattern) => pattern.test(message))
}

export function errorMessage(error: unknown): string {
  if (typeof error === "string") return error
  if (typeof error === "object" && error && "message" in error) {
    return String(error.message)
  }
  return "Unknown error"
}

/** Supabase reports problems as plain objects; reports need a real Error. */
export function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(errorMessage(error))
}

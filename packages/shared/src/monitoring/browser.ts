import { errorMessage, isNoise, toError } from "./clean-event"
import { SENTRY_DSN } from "./config"

/**
 * Error reports from the browser. Sentry's code is only downloaded when
 * something breaks, so it doesn't slow down pages that work.
 */

const MAX_PER_PAGE_LOAD = 10
const seen = new Set<string>()

// Someone's connection dropping isn't a fault in the app.
const OFFLINE = /^(Failed to fetch|Load failed|NetworkError|The network connection|network error)/i

export function reportBrowserError(error: unknown) {
  if (!SENTRY_DSN || isNoise(error)) return
  // Errors with a digest happened on the server, which reports them itself.
  if (typeof error === "object" && error && "digest" in error) return

  const message = errorMessage(error)
  if (OFFLINE.test(message)) return
  if (seen.has(message) || seen.size >= MAX_PER_PAGE_LOAD) return
  seen.add(message)

  const path = window.location.pathname
  import("./browser-client")
    .then(({ sendBrowserError }) => sendBrowserError(toError(error), path))
    .catch(() => {})
}

/** Call once, before the app starts. */
export function watchBrowserErrors() {
  window.addEventListener("error", (event) => {
    if (event.error) reportBrowserError(event.error)
  })
  window.addEventListener("unhandledrejection", (event) => {
    reportBrowserError(event.reason)
  })
}

import {
  Scope,
  createStackParser,
  createTransport,
} from "@sentry/core"
import { ServerRuntimeClient, nodeStackLineParser } from "@sentry/core/server"
import type { Instrumentation } from "next"
import { after } from "next/server"

import {
  type ReportTags,
  cleanText,
  errorMessage,
  isNoise,
  toError,
} from "./clean-event"
import { APP_NAME, SENTRY_DSN, clientOptions } from "./config"

/**
 * Error reports from the server. Uses Sentry's core directly: its Next.js
 * package also loads performance tracing on every server start.
 */

const FLUSH_MS = 2000

let client: ServerRuntimeClient | null = null

function getClient() {
  if (!SENTRY_DSN || process.env.NEXT_PHASE === "phase-production-build") return null
  client ??= new ServerRuntimeClient({
    ...clientOptions,
    platform: "node",
    stackParser: createStackParser(nodeStackLineParser()),
    transport: (options) =>
      createTransport(options, async (request) => {
        const response = await fetch(options.url, {
          method: "POST",
          body: request.body as BodyInit,
          headers: options.headers,
          cache: "no-store",
        })
        // Read to the end so the connection can be reused.
        await response.arrayBuffer()
        return {
          statusCode: response.status,
          headers: {
            "x-sentry-rate-limits": response.headers.get("X-Sentry-Rate-Limits"),
            "retry-after": response.headers.get("Retry-After"),
          },
        }
      }),
  })
  return client
}

function capture(
  sentry: ServerRuntimeClient,
  error: unknown,
  tags: ReportTags,
  fingerprint?: string[]
) {
  const scope = new Scope()
  scope.setTags({ app: APP_NAME, side: "server", ...tags })
  if (fingerprint) scope.setFingerprint(fingerprint)
  sentry.captureException(toError(error), undefined, scope)
}

/** Next.js calls this for errors no one caught: pages, routes and actions. */
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  _request,
  context
) => {
  const sentry = getClient()
  if (!sentry || isNoise(error)) return
  capture(sentry, error, { route: context.routePath, kind: context.routeType })
  await sentry.flush(FLUSH_MS)
}

/** For a failure that was handled, so the person only sees a friendly message. */
export function reportError(area: string, error: unknown) {
  if (isNoise(error)) return
  console.error(`[${area}]`, errorMessage(error))

  const sentry = getClient()
  if (!sentry) return
  const code =
    typeof error === "object" && error && "code" in error && error.code
      ? { code: String(error.code) }
      : {}
  capture(sentry, error, { area, ...code }, [
    APP_NAME,
    area,
    cleanText(errorMessage(error)),
  ])

  const send = async () => {
    await sentry.flush(FLUSH_MS)
  }
  try {
    // Sends once the person has their answer.
    after(send)
  } catch {
    void send()
  }
}

/** A wrong password isn't a fault; the auth service failing is. */
export function reportAuthFailure(
  area: string,
  error: { message: string; status?: number }
) {
  if (!error.status || error.status >= 500) reportError(area, error)
}

import "server-only"

import { reportError } from "../monitoring/server"
import { createClient } from "../supabase/server"

/**
 * Answers for /api/notifications in both apps. The database works out whose
 * device it is from who is signed in, and refuses anyone who isn't.
 */

const answer = (status: number) =>
  Response.json({ ok: status === 200 }, { status, headers: { "Cache-Control": "no-store" } })

const text = (value: unknown) => (typeof value === "string" ? value : "")

async function run(
  what: string,
  request: Request,
  call: (
    supabase: Awaited<ReturnType<typeof createClient>>,
    device: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
  ) => PromiseLike<{ error: { code: string; message: string } | null }>
) {
  const device = await request.json().catch(() => null)
  if (typeof device !== "object" || device === null) return answer(400)

  const { error } = await call(await createClient(), device)
  if (!error) return answer(200)
  if (error.code === "42501") return answer(401)
  reportError(what, new Error(error.message))
  return answer(error.code === "23514" ? 400 : 500)
}

/** Turns notifications on for this device. Takes a browser's PushSubscription. */
export const POST = (request: Request) =>
  run("save notification device", request, (supabase, { endpoint, keys }) =>
    supabase.rpc("save_push_device", {
      p_endpoint: text(endpoint),
      p_p256dh: text(keys?.p256dh),
      p_auth: text(keys?.auth),
    })
  )

export const DELETE = (request: Request) =>
  run("remove notification device", request, (supabase, { endpoint }) =>
    supabase.rpc("remove_push_device", { p_endpoint: text(endpoint) })
  )

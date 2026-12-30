import "server-only"

import { generateRequestDetails } from "web-push"

import { reportError } from "../monitoring/server"
import { createAdminClient } from "../supabase/admin"

/** What sw.js is told. Encrypted on the way, but shown on lock screens. */
export type Alert = {
  title: string
  body: string
  /** The page a tap opens. A newer notification for the same page replaces the last one. */
  path: string
  /** Apple stops sending to an app that gets one and shows nothing. */
  always: boolean
}

/** Tells the other person's devices about a message that was just sent. */
export async function alertAboutMessage(id: string, senderId: string): Promise<void> {
  const publicKey = process.env.NEXT_PUBLIC_PUSH_PUBLIC_KEY
  const privateKey = process.env.PUSH_PRIVATE_KEY
  if (!publicKey || !privateKey) return

  try {
    const admin = createAdminClient()
    const { data, error } = await admin.rpc("claim_message_alert", {
      p_id: id,
      p_sender_id: senderId,
    })
    if (error) throw new Error(error.message)

    await Promise.all(
      data.map(async ({ endpoint, p256dh, auth, ...message }) => {
        const alert: Alert = {
          title: message.sender_name || (message.from_coach ? "Your coach" : "Your client"),
          // Never the words: a chat can be about someone's health.
          body: "Sent you a message",
          path: message.from_coach
            ? `/${message.client_id}/messages`
            : `/messages/${message.client_id}`,
          always: new URL(endpoint).hostname.endsWith(".apple.com"),
        }
        const request = generateRequestDetails(
          { endpoint, keys: { p256dh, auth } },
          JSON.stringify(alert),
          {
            vapidDetails: { subject: "https://coachculture.in", publicKey, privateKey },
            TTL: 86_400,
            urgency: "high",
            // While a phone is off, only the last one per chat waits for it.
            topic: message.client_id.replaceAll("-", ""),
          }
        )
        const { "Content-Length": _, ...headers } = request.headers
        // Only the browser tests set another address (tests/e2e/fake-push.ts).
        const test = process.env.PUSH_TEST_URL
        const response = await fetch(test ? `${test}?to=${encodeURIComponent(endpoint)}` : endpoint, {
          method: "POST",
          headers: Object.entries(headers).map(([name, value]): [string, string] => [name, String(value)]),
          body: new Uint8Array(request.body),
          redirect: "error",
          signal: AbortSignal.timeout(10_000),
        })
        if (response.status === 404 || response.status === 410) {
          // The app was removed or its permission taken away.
          await admin.from("push_devices").delete().eq("endpoint", endpoint)
        } else if (!response.ok) {
          reportError("send notification", new Error(`Push service answered ${response.status}`))
        }
      })
    )
  } catch (error) {
    reportError("send notification", error)
  }
}

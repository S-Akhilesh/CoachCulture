import "server-only"

import { generateRequestDetails } from "web-push"

import { reportError } from "../monitoring/server"
import { createAdminClient } from "../supabase/admin"

/** What sw.js is told. Encrypted on the way, but shown on lock screens. */
type Alert = {
  title: string
  body: string
  /** The page a tap opens. A newer notification for the same page replaces the last one. */
  path: string
}

type Device = { endpoint: string; p256dh: string; auth: string }

const keys = () => {
  const publicKey = process.env.NEXT_PUBLIC_PUSH_PUBLIC_KEY
  const privateKey = process.env.PUSH_PRIVATE_KEY
  return publicKey && privateKey
    ? { subject: "https://coachculture.in", publicKey, privateKey }
    : null
}

/** `topic`: while a phone is off, only the last one of each topic waits for it. */
async function send({ endpoint, p256dh, auth }: Device, alert: Alert, topic: string) {
  const vapidDetails = keys()
  if (!vapidDetails) return
  // Apple stops sending to an app that gets one and shows nothing.
  const always = new URL(endpoint).hostname.endsWith(".apple.com")
  const request = generateRequestDetails(
    { endpoint, keys: { p256dh, auth } },
    JSON.stringify({ ...alert, always }),
    { vapidDetails, TTL: 86_400, urgency: "high", topic }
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
    await createAdminClient().from("push_devices").delete().eq("endpoint", endpoint)
  } else if (!response.ok) {
    throw new Error(`Push service answered ${response.status}`)
  }
}

/** Sends to each device. One that fails doesn't stop the others. */
async function sendAll(sending: Promise<void>[]) {
  for (const result of await Promise.allSettled(sending)) {
    if (result.status === "rejected") reportError("send notification", result.reason)
  }
}

/** Tells the other person's devices about a message that was just sent. */
export async function alertAboutMessage(id: string, senderId: string): Promise<void> {
  if (!keys()) return
  try {
    const { data, error } = await createAdminClient().rpc("claim_message_alert", {
      p_id: id,
      p_sender_id: senderId,
    })
    if (error) throw new Error(error.message)

    await sendAll(
      data.map(({ sender_name, from_coach, client_id, ...device }) =>
        send(
          device,
          {
            title: sender_name || (from_coach ? "Your coach" : "Your client"),
            // Never the words: a chat can be about someone's health.
            body: "Sent you a message",
            path: from_coach ? `/${client_id}/messages` : `/messages/${client_id}`,
          },
          client_id.replaceAll("-", "")
        )
      )
    )
  } catch (error) {
    reportError("send notification", error)
  }
}

/**
 * Reminds clients who haven't checked in this week. The database decides whether
 * it is time and answers once per client, so calling this more often is harmless.
 */
export async function remindAboutCheckIns(now?: string): Promise<void> {
  if (!keys()) return
  const { data, error } = await createAdminClient().rpc("claim_check_in_reminders", {
    p_now: now,
  })
  if (error) throw new Error(error.message)

  await sendAll(
    data.map(({ client_id, ...device }) =>
      send(
        device,
        {
          title: "How was your week?",
          body: "Check in with your coach. It takes a minute.",
          path: `/${client_id}/check-in`,
        },
        "check-in"
      )
    )
  )
}

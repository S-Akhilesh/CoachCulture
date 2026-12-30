import { createECDH, randomBytes } from "node:crypto"
import type { IncomingHttpHeaders } from "node:http"

import type { Page } from "@playwright/test"
import ece from "http_ece"

/** Stands in for Google's and Apple's notification services, and keeps what it was sent. */
export const FAKE_PUSH = "http://127.0.0.1:3996"

export type SentPush = { to: string; headers: IncomingHttpHeaders; body: string }

/** A phone or computer that can get notifications, and unlock them. */
export function fakeDevice(service = "https://fcm.googleapis.com/fcm/send/", ending = "") {
  const keys = createECDH("prime256v1")
  const p256dh = keys.generateKeys("base64url")
  const auth = randomBytes(16).toString("base64url")
  const endpoint = `${service}${randomBytes(8).toString("hex")}${ending}`

  return {
    endpoint,
    /** Gives the page this device. The permission question is answered by the browser context. */
    use: (page: Page) =>
      page.addInitScript(
        ({ endpoint, keys }) => {
          const subscription = {
            endpoint,
            toJSON: () => ({ endpoint, expirationTime: null, keys }),
            unsubscribe: async () => {
              localStorage.removeItem("fake-push")
              return true
            },
          }
          PushManager.prototype.getSubscription = async () =>
            (localStorage.getItem("fake-push") ? subscription : null) as PushSubscription | null
          PushManager.prototype.subscribe = async () => {
            localStorage.setItem("fake-push", "on")
            return subscription as unknown as PushSubscription
          }
        },
        { endpoint, keys: { p256dh, auth } }
      ),
    /** What it was sent, unlocked. */
    received: async () => {
      const sent: SentPush[] = await (
        await fetch(`${FAKE_PUSH}/?to=${encodeURIComponent(endpoint)}`)
      ).json()
      return sent.map(({ headers, body }) => ({
        headers,
        alert: JSON.parse(
          ece
            .decrypt(Buffer.from(body, "base64"), {
              version: "aes128gcm",
              privateKey: keys,
              authSecret: auth,
            })
            .toString()
        ) as { title: string; body: string; path: string; always: boolean },
      }))
    },
  }
}

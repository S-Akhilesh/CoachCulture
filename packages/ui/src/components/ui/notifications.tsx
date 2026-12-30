"use client"

import { useState, useSyncExternalStore } from "react"
import { Bell, Download, Share, X } from "lucide-react"

import { Button } from "./button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./dialog"

/**
 * Notifications for new messages, on this device. packages/shared/src/push has
 * the server's side of it and sw.js, which shows them.
 */

const PUBLIC_KEY = process.env.NEXT_PUBLIC_PUSH_PUBLIC_KEY
const DISMISSED = "notifications-dismissed"

type Status =
  | "checking"
  /** An iPhone or iPad only allows them once the app is on the home screen. */
  | "needs-install"
  | "unsupported"
  | "blocked"
  | "off"
  | "on"

type InstallEvent = Event & { prompt: () => Promise<unknown> }

type State = {
  status: Status
  busy: boolean
  error: string
  dismissed: boolean
  /** Chrome and Edge let a page offer to install itself. */
  install: InstallEvent | null
}

const initial: State = { status: "checking", busy: false, error: "", dismissed: true, install: null }
let state = initial
const listeners = new Set<() => void>()

function update(change: Partial<State>) {
  state = { ...state, ...change }
  listeners.forEach((listener) => listener())
}

/** Tells our server about this device. False if it didn't work. */
async function save(method: "POST" | "DELETE", subscription: PushSubscription) {
  const response = await fetch("/api/notifications", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subscription),
  }).catch(() => null)
  return Boolean(response?.ok)
}

async function check() {
  try {
    update({ dismissed: localStorage.getItem(DISMISSED) !== null })
  } catch {
    // Storage is off, so don't ask: it would come back on every page.
  }

  if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) {
    // An iPad says it is a Mac.
    const apple =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1)
    const installed = window.matchMedia("(display-mode: standalone)").matches
    return update({ status: apple && !installed ? "needs-install" : "unsupported" })
  }

  const registration = await navigator.serviceWorker.register("/sw.js")
  if (Notification.permission === "denied") return update({ status: "blocked" })
  const subscription = await registration.pushManager.getSubscription()
  // Saved every time: signing out made the server forget this device.
  const on = Notification.permission === "granted" && subscription && (await save("POST", subscription))
  update({ status: on ? "on" : "off" })
}

let started = false
function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!started) {
    started = true
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault()
      update({ install: event as InstallEvent })
    })
    window.addEventListener("appinstalled", () => update({ install: null }))
    void check().catch(() => update({ status: "unsupported" }))
  }
  return () => void listeners.delete(listener)
}

const useNotifications = () => useSyncExternalStore(subscribe, () => state, () => initial)

async function turnOn() {
  update({ busy: true, error: "" })
  try {
    // Has to come first: browsers only ask straight after a tap.
    const permission = await Notification.requestPermission()
    if (permission === "denied") return update({ status: "blocked" })
    if (permission !== "granted") return
    const { pushManager } = await navigator.serviceWorker.ready
    const subscription =
      (await pushManager.getSubscription()) ??
      (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: PUBLIC_KEY }))
    if (!(await save("POST", subscription))) throw new Error("not saved")
    update({ status: "on" })
  } catch {
    update({ error: "Couldn't turn on notifications. Check your connection and try again." })
  } finally {
    update({ busy: false })
  }
}

async function turnOff() {
  update({ busy: true, error: "" })
  try {
    const { pushManager } = await navigator.serviceWorker.ready
    const subscription = await pushManager.getSubscription()
    if (subscription) {
      // Either one is enough to stop them.
      const [saved, ended] = await Promise.all([save("DELETE", subscription), subscription.unsubscribe()])
      if (!saved && !ended) throw new Error("not turned off")
    }
    update({ status: "off" })
  } catch {
    update({ error: "Couldn't turn off notifications. Check your connection and try again." })
  } finally {
    update({ busy: false })
  }
}

function dismiss() {
  update({ dismissed: true })
  try {
    localStorage.setItem(DISMISSED, "1")
  } catch {
    // It comes back next time.
  }
}

/** Clears the notification for a page that is now open. */
export async function clearNotifications(path: string) {
  if (!("serviceWorker" in navigator)) return
  const registration = await navigator.serviceWorker.getRegistration()
  const shown = await registration?.getNotifications?.({ tag: path })
  shown?.forEach((notification) => notification.close())
}

const about: Record<Status, string> = {
  checking: "Checking this device…",
  "needs-install":
    "On an iPhone or iPad, add this app to your home screen first. It opens like any other app.",
  unsupported: "This browser can't show notifications. Try Chrome, or Safari on an iPhone.",
  blocked:
    "Notifications are blocked for CoachCulture. Allow them in your browser's or phone's settings, then open this page again.",
  off: "Get a notification on this device for every new message. It shows who wrote, not what they said.",
  on: "This device gets a notification for every new message. It shows who wrote, not what they said.",
}

function NotificationsDialog({
  open,
  onOpenChange,
  extra,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  extra?: string
}) {
  const { status, busy, error, install } = useNotifications()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>App and notifications</DialogTitle>
          <DialogDescription>
            {about[status]}
            {extra && (status === "on" || status === "off") ? ` ${extra}` : null}
          </DialogDescription>
        </DialogHeader>
        {status === "needs-install" ? (
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            <li>
              Tap <Share className="inline size-4 align-text-bottom" aria-hidden /> <strong>Share</strong> in
              your browser. You may need to tap <strong>⋯</strong> first.
            </li>
            <li>
              Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
            </li>
            <li>Open the new app from your home screen and sign in.</li>
            <li>
              Open <strong>Messages</strong> and turn on notifications.
            </li>
          </ol>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {status === "on" || status === "off" || install ? (
          <DialogFooter>
            {install ? (
              <Button
                variant="outline"
                onClick={() => {
                  void install.prompt()
                  update({ install: null })
                }}
              >
                <Download data-icon="inline-start" />
                Install the app
              </Button>
            ) : null}
            {status === "off" ? (
              <Button disabled={busy} onClick={turnOn}>
                {busy ? "Turning on…" : "Turn on notifications"}
              </Button>
            ) : null}
            {status === "on" ? (
              <Button variant="outline" disabled={busy} onClick={turnOff}>
                {busy ? "Turning off…" : "Turn off notifications"}
              </Button>
            ) : null}
          </DialogFooter>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

/** For the menu. `extra` says what else this app sends. */
export function NotificationsButton({ extra }: { extra?: string }) {
  const { status } = useNotifications()
  const [open, setOpen] = useState(false)
  if (!PUBLIC_KEY) return null
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="h-8 w-full justify-start gap-2 px-1 text-muted-foreground"
        onClick={() => setOpen(true)}
      >
        <Bell className="size-3.5" />
        App and notifications
        {status === "on" ? <span className="ml-auto text-xs">On</span> : null}
      </Button>
      <NotificationsDialog open={open} onOpenChange={setOpen} extra={extra} />
    </>
  )
}

/** Offers notifications at the top of a chat, until they are on or turned down. */
export function NotificationsOffer({ from }: { from: string }) {
  const { status, busy, error, dismissed } = useNotifications()
  const [open, setOpen] = useState(false)
  if (!PUBLIC_KEY || dismissed || !(status === "off" || status === "needs-install")) return null
  return (
    <div className="flex items-center gap-3 border-b border-border bg-primary/5 px-4 py-2.5 text-sm">
      <Bell className="size-4 shrink-0 text-primary" />
      <p className="min-w-0 flex-1">
        {error ? <span role="alert">{error}</span> : `Get a notification when ${from} writes`}
      </p>
      <Button size="sm" disabled={busy} onClick={status === "off" ? turnOn : () => setOpen(true)}>
        {busy ? "Turning on…" : status === "off" ? "Turn on" : "Set up"}
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label="Not now" onClick={dismiss}>
        <X />
      </Button>
      <NotificationsDialog open={open} onOpenChange={setOpen} />
    </div>
  )
}

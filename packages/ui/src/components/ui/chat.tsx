"use client"

import {
  type FormEvent,
  Fragment,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import { SendHorizontal } from "lucide-react"
import { cn } from "cn"

import {
  type ChatMessage,
  type ChatPage,
  MAX_MESSAGE_LENGTH,
  addEarlier,
  mergeLatest,
  splitLinks,
} from "@formfit/shared/messages"

import { Button } from "./button"
import { NotificationsOffer, clearNotifications } from "./notifications"
import { Textarea } from "./textarea"

const READ_EVENT = "messages-read"
const never = () => () => {}

/** False while the page is being made on the server, which doesn't know the reader's time zone. */
export function useInBrowser() {
  return useSyncExternalStore(never, () => true, () => false)
}

/**
 * Calls `load` every `seconds` while the page is on screen, and when it comes
 * back. `load` can return a different number of seconds to wait.
 */
export function usePolling(load: () => Promise<number | void>, seconds: number) {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    let busy = false

    const run = async () => {
      clearTimeout(timer)
      if (stopped || busy || document.hidden) return
      busy = true
      const wait = await load().catch(() => undefined)
      busy = false
      if (!stopped) timer = setTimeout(run, (wait ?? seconds) * 1000)
    }

    void run()
    document.addEventListener("visibilitychange", run)
    window.addEventListener(READ_EVENT, run)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", run)
      window.removeEventListener(READ_EVENT, run)
    }
  }, [load, seconds])
}

/** How many messages are waiting, for a badge in the menu. */
export function useUnreadMessages(enabled = true) {
  const [count, setCount] = useState(0)
  const load = useCallback(async () => {
    if (!enabled) return
    const response = await fetch("/api/messages/unread")
    if (response.ok) setCount((await response.json()).unread)
  }, [enabled])
  usePolling(load, 60)
  return count
}

export function UnreadBadge({ count, className }: { count: number; className?: string }) {
  if (count === 0) return null
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-semibold text-white tabular-nums",
        className
      )}
    >
      {count > 99 ? "99+" : count}
      <span className="sr-only"> unread</span>
    </span>
  )
}

const time = (at: string) =>
  new Date(at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })

export function chatDay(at: string) {
  const day = new Date(at)
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (day.toDateString() === today.toDateString()) return "Today"
  if (day.toDateString() === yesterday.toDateString()) return "Yesterday"
  return day.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: day.getFullYear() === today.getFullYear() ? undefined : "numeric",
  })
}

type Outgoing = { id: string; body: string; error?: string }

function Bubble({
  mine,
  body,
  children,
}: {
  mine: boolean
  body: string
  children: React.ReactNode
}) {
  return (
    <div className={cn("flex flex-col gap-1", mine ? "items-end" : "items-start")}>
      <p
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2 text-[15px] leading-snug wrap-anywhere whitespace-pre-wrap sm:max-w-[75%]",
          mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md bg-muted"
        )}
      >
        {splitLinks(body).map((part, index) =>
          part.href ? (
            <a
              key={index}
              href={part.href}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2"
            >
              {part.text}
            </a>
          ) : (
            <Fragment key={index}>{part.text}</Fragment>
          )
        )}
      </p>
      <div className="px-1 text-xs text-muted-foreground">{children}</div>
    </div>
  )
}

/** One chat: what was said, and somewhere to answer. Fills the height it is given. */
export function Chat({
  initial,
  url,
  otherName,
  emptyText,
  closedText,
  send,
  markRead,
}: {
  initial: ChatPage
  /** Where to load messages from. Takes `?before=`. */
  url: string
  otherName: string
  emptyText: string
  /** Set when nobody can write here any more. */
  closedText?: string
  send: (id: string, body: string) => Promise<{ ok: true } | { ok: false; error: string }>
  markRead: (upTo: number) => Promise<void>
}) {
  const [page, setPage] = useState(initial)
  const [outgoing, setOutgoing] = useState<Outgoing[]>([])
  const [draft, setDraft] = useState("")
  const [problem, setProblem] = useState("")
  const [loadingEarlier, setLoadingEarlier] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const lastNews = useRef(0)
  const newest = useRef(initial.messages.at(-1)?.seq ?? 0)
  const readUpTo = useRef(0)
  const inBrowser = useInBrowser()

  const refresh = useCallback(async () => {
    const response = await fetch(url).catch(() => null)
    if (!response?.ok) {
      setProblem(
        response?.status === 401
          ? "You've been signed out. Refresh the page to sign in."
          : "Can't check for new messages. Trying again…"
      )
      return 15
    }
    const latest: ChatPage = await response.json()
    setProblem("")
    setPage((current) => mergeLatest(current, latest))
    setOutgoing((current) =>
      current.filter((item) => !latest.messages.some((message) => message.id === item.id))
    )

    const last = latest.messages.at(-1)?.seq ?? 0
    if (last !== newest.current || lastNews.current === 0) lastNews.current = Date.now()
    newest.current = last

    const unread = latest.messages.findLast((message) => !message.mine && !message.read)
    if (unread && unread.seq > readUpTo.current && !document.hidden) {
      readUpTo.current = unread.seq
      void clearNotifications(window.location.pathname).catch(() => {})
      void markRead(unread.seq)
        .then(() => window.dispatchEvent(new Event(READ_EVENT)))
        .catch(() => {
          readUpTo.current = 0
        })
    }
    // A chat left open and quiet needs checking less often.
    return Date.now() - lastNews.current > 120_000 ? 15 : 4
  }, [markRead, url])
  usePolling(refresh, 4)

  async function deliver(item: Outgoing) {
    setOutgoing((current) => [
      ...current.filter((other) => other.id !== item.id),
      { id: item.id, body: item.body },
    ])
    const result = await send(item.id, item.body).catch(() => ({
      ok: false as const,
      error: "Couldn't send. Check your connection and try again.",
    }))
    if (result.ok) {
      lastNews.current = Date.now()
      await refresh()
    } else {
      setOutgoing((current) =>
        current.map((other) => (other.id === item.id ? { ...other, error: result.error } : other))
      )
    }
  }

  function submit(event?: FormEvent) {
    event?.preventDefault()
    const body = draft.trim()
    if (!body) return
    setDraft("")
    void deliver({ id: crypto.randomUUID(), body })
    // The list is upside down, so 0 is the bottom.
    scroller.current?.scrollTo({ top: 0 })
  }

  function onKeyDown(event: KeyboardEvent) {
    // On a phone, Enter starts a new line, as it does in other chat apps.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
    if (window.matchMedia("(pointer: coarse)").matches) return
    submit(event)
  }

  async function loadEarlier() {
    setLoadingEarlier(true)
    const response = await fetch(`${url}?before=${page.messages[0].seq}`).catch(() => null)
    if (response?.ok) {
      const earlier: ChatPage = await response.json()
      setPage((current) => addEarlier(current, earlier))
    } else {
      setProblem("Couldn't load earlier messages. Try again.")
    }
    setLoadingEarlier(false)
  }

  const { messages } = page
  const lastMine = messages.findLast((message) => message.mine)
  const day = (message: ChatMessage | undefined) =>
    message && inBrowser ? new Date(message.at).toDateString() : ""

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {closedText ? null : <NotificationsOffer from={otherName.split(" ")[0]} />}
      {/* Upside down, so it opens at the bottom and stays there as messages arrive. */}
      <div
        ref={scroller}
        tabIndex={0}
        role="region"
        aria-label={`Chat with ${otherName}`}
        className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <div className="space-y-3 py-4">
          {page.more ? (
            <div className="text-center">
              <Button variant="outline" size="sm" disabled={loadingEarlier} onClick={loadEarlier}>
                {loadingEarlier ? "Loading…" : "Show earlier messages"}
              </Button>
            </div>
          ) : null}
          {messages.length === 0 && outgoing.length === 0 ? (
            <p className="mx-auto max-w-xs py-10 text-center text-sm text-muted-foreground">
              {emptyText}
            </p>
          ) : null}
          <div role="log" aria-live="polite" className="space-y-3">
            {messages.map((message, index) => (
              <Fragment key={message.id}>
                {day(message) !== day(messages[index - 1]) ? (
                  <p className="py-2 text-center text-xs font-medium text-muted-foreground">
                    {chatDay(message.at)}
                  </p>
                ) : null}
                <Bubble mine={message.mine} body={message.body}>
                  {inBrowser ? time(message.at) : " "}
                  {message === lastMine && message.read ? " · Seen" : null}
                </Bubble>
              </Fragment>
            ))}
            {outgoing.map((item) => (
              <Bubble key={item.id} mine body={item.body}>
                {item.error ? (
                  <span role="alert" className="flex flex-wrap items-center justify-end gap-x-2 text-destructive">
                    {item.error}
                    <button
                      type="button"
                      className="font-medium underline underline-offset-2"
                      onClick={() => void deliver(item)}
                    >
                      Send again
                    </button>
                  </span>
                ) : (
                  "Sending…"
                )}
              </Bubble>
            ))}
          </div>
        </div>
      </div>

      {problem ? (
        <p role="status" className="border-t border-border bg-muted px-4 py-2 text-xs text-muted-foreground">
          {problem}
        </p>
      ) : null}

      {closedText ? (
        <p className="border-t border-border px-4 py-4 text-center text-sm text-muted-foreground">
          {closedText}
        </p>
      ) : (
        <form onSubmit={submit} className="flex items-end gap-2 border-t border-border p-3">
          <Textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            maxLength={MAX_MESSAGE_LENGTH}
            rows={1}
            aria-label={`Message ${otherName}`}
            placeholder="Write a message"
            className="max-h-32 min-h-10 resize-none"
          />
          <Button type="submit" size="icon" className="size-10" disabled={!draft.trim()} aria-label="Send">
            <SendHorizontal className="size-4" />
          </Button>
        </form>
      )}
    </div>
  )
}

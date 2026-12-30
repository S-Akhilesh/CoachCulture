"use client"

import { useCallback, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "cn"

import { getInitials } from "@formfit/shared/clients-data"
import type { Conversation } from "@formfit/shared/messages"
import { Avatar, AvatarFallback } from "@formfit/ui/avatar"
import { UnreadBadge, chatDay, useInBrowser, usePolling } from "@formfit/ui/chat"

/** Chats beside the open one. On a phone, one or the other. */
export function Conversations({
  initial,
  children,
}: {
  initial: Conversation[]
  children: React.ReactNode
}) {
  const [chats, setChats] = useState(initial)
  const openId = usePathname().split("/")[2]
  const inBrowser = useInBrowser()

  const load = useCallback(async () => {
    const response = await fetch("/api/messages")
    if (response.ok) setChats(await response.json())
  }, [])
  usePolling(load, 15)

  return (
    <div className="mx-auto flex h-full min-h-80 w-full max-w-6xl overflow-hidden rounded-xl border border-border bg-background">
      <nav
        aria-label="Chats"
        className={cn(
          "w-full overflow-y-auto border-border md:block md:w-72 md:shrink-0 md:border-r lg:w-80",
          openId && "hidden"
        )}
      >
        {chats.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-muted-foreground">
            No clients to message yet.{" "}
            <Link href="/clients" className="font-medium text-primary underline underline-offset-4">
              Invite one
            </Link>
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {chats.map((chat) => (
              <li key={chat.clientId}>
                <Link
                  href={`/messages/${chat.clientId}`}
                  aria-current={chat.clientId === openId ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset",
                    chat.clientId === openId && "bg-primary/10 hover:bg-primary/10"
                  )}
                >
                  <Avatar>
                    <AvatarFallback className="bg-primary/15 text-primary">
                      {getInitials(chat.name)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-medium">{chat.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {chat.last && inBrowser ? chatDay(chat.last.at) : null}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "truncate text-sm",
                          chat.unread ? "font-medium" : "text-muted-foreground"
                        )}
                      >
                        {chat.last
                          ? `${chat.last.mine ? "You: " : ""}${chat.last.body}`
                          : "No messages yet"}
                      </span>
                      <UnreadBadge count={chat.unread} />
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </nav>
      <section className={cn("min-w-0 flex-1 flex-col md:flex", openId ? "flex" : "hidden")}>
        {children}
      </section>
    </div>
  )
}

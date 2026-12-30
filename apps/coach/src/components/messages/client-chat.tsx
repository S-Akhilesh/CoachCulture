"use client"

import { useCallback } from "react"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"

import { getInitials } from "@formfit/shared/clients-data"
import type { ChatPage, Conversation } from "@formfit/shared/messages"
import { Avatar, AvatarFallback } from "@formfit/ui/avatar"
import { Button } from "@formfit/ui/button"
import { Chat } from "@formfit/ui/chat"

import { markChatRead, sendToClient } from "@/lib/message-actions"

export function ClientChat({ client, initial }: { client: Conversation; initial: ChatPage }) {
  const { clientId, name, active } = client
  const send = useCallback(
    (id: string, body: string) => sendToClient(clientId, id, body),
    [clientId]
  )
  const markRead = useCallback((upTo: number) => markChatRead(clientId, upTo), [clientId])

  return (
    <>
      <div className="flex items-center gap-3 border-b border-border px-3 py-2.5">
        <Button
          variant="ghost"
          size="icon-sm"
          nativeButton={false}
          className="md:hidden"
          aria-label="All messages"
          render={<Link href="/messages" />}
        >
          <ArrowLeft />
        </Button>
        <Avatar size="sm">
          <AvatarFallback className="bg-primary/15 text-primary">{getInitials(name)}</AvatarFallback>
        </Avatar>
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</h2>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href={`/clients/${clientId}`} />}
        >
          View client
        </Button>
      </div>
      <Chat
        initial={initial}
        url={`/api/messages/${clientId}`}
        otherName={name}
        emptyText={`Say hello to ${name.split(" ")[0]}. Only the two of you see this chat in the app.`}
        closedText={
          active ? undefined : "This client is inactive. Make them active again to send messages."
        }
        send={send}
        markRead={markRead}
      />
    </>
  )
}

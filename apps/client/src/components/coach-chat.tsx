"use client"

import { getInitials } from "@formfit/shared/clients-data"
import type { ChatPage } from "@formfit/shared/messages"
import { Avatar, AvatarFallback } from "@formfit/ui/avatar"
import { Chat } from "@formfit/ui/chat"

import { markChatRead, sendToCoach } from "@/lib/message-actions"

export function CoachChat({ coachName, initial }: { coachName: string; initial: ChatPage }) {
  return (
    // What is left of the screen after the header, the menu and the page's own space.
    <div className="flex h-[calc(100svh-12.5rem-env(safe-area-inset-bottom))] min-h-72 flex-col overflow-hidden rounded-xl border border-border bg-background md:h-[calc(100svh-6rem)]">
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Avatar>
          <AvatarFallback className="bg-primary/15 text-primary">
            {getInitials(coachName)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold">{coachName}</h1>
          <p className="text-xs text-muted-foreground">Your coach</p>
        </div>
      </div>
      <Chat
        initial={initial}
        url="/api/messages"
        otherName={coachName}
        emptyText={`Ask ${coachName.split(" ")[0]} anything about your plan. Only the two of you see this chat in the app.`}
        send={sendToCoach}
        markRead={markChatRead}
      />
    </div>
  )
}

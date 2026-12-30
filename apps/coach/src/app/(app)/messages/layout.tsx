import { Suspense } from "react"

import { listConversations } from "@formfit/shared/messages-store"

import { Conversations } from "@/components/messages/conversations"
import { getPageCoachId } from "@/lib/coach-session"

export const instant = false

/** The list of chats stays put while the chat beside it changes. */
export default function MessagesLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div
          className="mx-auto h-full w-full max-w-6xl animate-pulse rounded-xl bg-muted"
          aria-busy="true"
          aria-label="Loading messages"
        />
      }
    >
      <MessagesData>{children}</MessagesData>
    </Suspense>
  )
}

async function MessagesData({ children }: { children: React.ReactNode }) {
  await getPageCoachId()
  return <Conversations initial={await listConversations()}>{children}</Conversations>
}

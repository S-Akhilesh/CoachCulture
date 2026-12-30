import { Suspense } from "react"

import { getChatPage, listConversations } from "@formfit/shared/messages-store"

import { ClientChat } from "@/components/messages/client-chat"
import { getPageCoachId } from "@/lib/coach-session"

export const instant = false

export default function ChatPage({ params }: { params: Promise<{ clientId: string }> }) {
  return (
    <Suspense
      fallback={
        <p className="m-auto p-6 text-sm text-muted-foreground" aria-busy="true">
          Loading chat…
        </p>
      }
    >
      <ChatData params={params} />
    </Suspense>
  )
}

async function ChatData({ params }: { params: Promise<{ clientId: string }> }) {
  const coachId = await getPageCoachId()
  const { clientId } = await params
  const chat = (await listConversations()).find((item) => item.clientId === clientId)
  if (!chat) {
    return (
      <p className="m-auto p-6 text-center text-sm text-muted-foreground">
        This chat isn&apos;t available. The client may no longer be on your roster.
      </p>
    )
  }
  const initial = await getChatPage({ coachId, clientId, viewer: "coach" })
  return <ClientChat key={clientId} client={chat} initial={initial} />
}

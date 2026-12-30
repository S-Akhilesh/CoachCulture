import { redirect } from "next/navigation"

import { getChatPage, getMyCoach } from "@formfit/shared/messages-store"

import { CoachChat } from "@/components/coach-chat"
import { getPageClientId } from "@/lib/client-session"

export const instant = false

export default async function PortalMessagesPage({
  params,
}: {
  params: Promise<{ clientId: string }>
}) {
  const clientId = await getPageClientId(params)
  // The demo portal has nobody to write to.
  if (!clientId) redirect(`/${(await params).clientId}`)

  const coach = await getMyCoach(clientId)
  if (!coach) redirect("/login?error=no_coach")
  const initial = await getChatPage({ coachId: coach.id, clientId, viewer: "client" })
  return <CoachChat coachName={coach.name} initial={initial} />
}

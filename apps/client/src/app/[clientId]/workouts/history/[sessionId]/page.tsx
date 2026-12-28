import { redirect } from "next/navigation"

import { getWorkoutSession } from "@formfit/shared/client/workout-sessions"

import {
  DemoWorkoutHistoryDetail,
  WorkoutHistoryDetail,
} from "@/components/workout-history-view"
import { getPageClientId } from "@/lib/client-session"
import { isUuid } from "@/lib/log-action-utils"

export const instant = false

export default async function PortalWorkoutHistoryDetailPage({
  params,
}: {
  params: Promise<{ clientId: string; sessionId: string }>
}) {
  const clientId = await getPageClientId(params)
  const { sessionId } = await params
  if (!clientId) return <DemoWorkoutHistoryDetail sessionId={sessionId} />

  const session = isUuid(sessionId)
    ? await getWorkoutSession(clientId, sessionId)
    : null
  if (session?.status === "in_progress") {
    redirect(`/${clientId}/workouts/session/${session.dayId}`)
  }
  return <WorkoutHistoryDetail session={session} />
}

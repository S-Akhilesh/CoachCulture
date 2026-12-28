import { getActiveWorkoutPlan } from "@formfit/shared/client/plans"
import { getOpenWorkoutSession } from "@formfit/shared/client/workout-sessions"

import {
  DemoWorkoutSession,
  WorkoutSessionPage,
} from "@/components/workout-session-view"
import { getPageClientId } from "@/lib/client-session"
import { isUuid } from "@/lib/log-action-utils"

export const instant = false

export default async function PortalWorkoutSessionPage({
  params,
}: {
  params: Promise<{ clientId: string; dayId: string }>
}) {
  const clientId = await getPageClientId(params)
  const { dayId } = await params
  if (!clientId) return <DemoWorkoutSession dayId={dayId} />

  const [plan, session] = await Promise.all([
    getActiveWorkoutPlan(clientId),
    isUuid(dayId) ? getOpenWorkoutSession(clientId, dayId) : null,
  ])
  return (
    <WorkoutSessionPage
      day={plan?.days.find((day) => day.id === dayId) ?? null}
      session={session}
    />
  )
}

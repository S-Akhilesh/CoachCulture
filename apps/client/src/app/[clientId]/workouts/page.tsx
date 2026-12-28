import { getActiveWorkoutPlan } from "@formfit/shared/client/plans"
import { getWorkoutSessions } from "@formfit/shared/client/workout-sessions"

import { AssignedWorkoutView } from "@/components/assigned-workout-view"
import { getPageClientId } from "@/lib/client-session"

export const instant = false

export default async function PortalWorkoutsPage({
  params,
}: {
  params: Promise<{ clientId: string }>
}) {
  const clientId = await getPageClientId(params)
  if (!clientId) return <AssignedWorkoutView />

  const [plan, sessions] = await Promise.all([
    getActiveWorkoutPlan(clientId),
    getWorkoutSessions(clientId),
  ])
  return <AssignedWorkoutView plan={plan} sessions={sessions} />
}

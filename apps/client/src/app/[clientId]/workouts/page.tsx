import { getActiveWorkoutPlan } from "@formfit/shared/client/plans"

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

  return <AssignedWorkoutView plan={await getActiveWorkoutPlan(clientId)} />
}

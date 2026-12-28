import { getWorkoutSessions } from "@formfit/shared/client/workout-sessions"

import { WorkoutHistoryList } from "@/components/workout-history-view"
import { getPageClientId } from "@/lib/client-session"

export const instant = false

export default async function PortalWorkoutHistoryPage({
  params,
}: {
  params: Promise<{ clientId: string }>
}) {
  const clientId = await getPageClientId(params)
  if (!clientId) return <WorkoutHistoryList />

  return <WorkoutHistoryList sessions={await getWorkoutSessions(clientId)} />
}

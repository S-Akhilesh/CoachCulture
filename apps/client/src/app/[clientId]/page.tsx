import { getCheckIns, getMyCheckInWeek } from "@formfit/shared/check-ins-store"
import {
  getActiveDietPlan,
  getActiveWorkoutPlan,
} from "@formfit/shared/client/plans"
import { getProgressEntries } from "@formfit/shared/client/progress"

import { ClientDashboard } from "@/components/client-dashboard"
import { ClientHome } from "@/components/client-home"
import { getPageClientId } from "@/lib/client-session"

export const instant = false

export default async function PortalHomePage({
  params,
}: {
  params: Promise<{ clientId: string }>
}) {
  const clientId = await getPageClientId(params)
  if (!clientId) return <ClientDashboard />

  const [workoutPlan, dietPlan, [latestProgress], { week, expected }, [checkIn]] = await Promise.all([
    getActiveWorkoutPlan(clientId),
    getActiveDietPlan(clientId),
    getProgressEntries(clientId, 1),
    getMyCheckInWeek(),
    getCheckIns(clientId, 1),
  ])
  return (
    <ClientHome
      workoutPlan={workoutPlan}
      dietPlan={dietPlan}
      latestProgress={latestProgress ?? null}
      checkIn={
        checkIn?.week === week
          ? { week, done: true }
          : expected
            ? { week, done: false }
            : null
      }
    />
  )
}

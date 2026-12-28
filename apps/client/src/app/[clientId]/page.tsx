import {
  getActiveDietPlan,
  getActiveWorkoutPlan,
} from "@formfit/shared/client/plans"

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

  const [workoutPlan, dietPlan] = await Promise.all([
    getActiveWorkoutPlan(clientId),
    getActiveDietPlan(clientId),
  ])
  return <ClientHome workoutPlan={workoutPlan} dietPlan={dietPlan} />
}

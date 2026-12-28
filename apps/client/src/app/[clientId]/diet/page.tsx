import { getRecentMealLogs } from "@formfit/shared/client/meal-logs"
import { getActiveDietPlan } from "@formfit/shared/client/plans"

import { AssignedDietView } from "@/components/assigned-diet-view"
import { getPageClientId } from "@/lib/client-session"

export const instant = false

export default async function PortalDietPage({
  params,
}: {
  params: Promise<{ clientId: string }>
}) {
  const clientId = await getPageClientId(params)
  if (!clientId) return <AssignedDietView />

  const [plan, saved] = await Promise.all([
    getActiveDietPlan(clientId),
    getRecentMealLogs(clientId),
  ])
  return <AssignedDietView plan={plan} saved={saved} />
}

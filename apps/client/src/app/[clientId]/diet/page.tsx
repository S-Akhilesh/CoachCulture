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

  return <AssignedDietView plan={await getActiveDietPlan(clientId)} />
}

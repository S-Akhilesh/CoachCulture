import { getProgressEntries } from "@formfit/shared/client/progress"

import { ProgressView } from "@/components/progress-view"
import { getPageClientId } from "@/lib/client-session"

export const instant = false

export default async function PortalProgressPage({
  params,
}: {
  params: Promise<{ clientId: string }>
}) {
  const clientId = await getPageClientId(params)
  if (!clientId) return <ProgressView />

  return <ProgressView entries={await getProgressEntries(clientId)} />
}

import { getProgressEntries } from "@formfit/shared/client/progress"
import { getProgressPhotos } from "@formfit/shared/client/progress-photos"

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

  const [entries, photos] = await Promise.all([
    getProgressEntries(clientId),
    getProgressPhotos(clientId),
  ])
  return <ProgressView entries={entries} photos={photos} />
}

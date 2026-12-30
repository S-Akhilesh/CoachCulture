import { notFound } from "next/navigation"

import { getCheckIns, getMyCheckInWeek } from "@formfit/shared/check-ins-store"

import { CheckInView } from "@/components/check-in-form"
import { getPageClientId } from "@/lib/client-session"

export const instant = false

export default async function CheckInPage({ params }: { params: Promise<{ clientId: string }> }) {
  const clientId = await getPageClientId(params)
  // The demo has nobody to check in with.
  if (!clientId) notFound()
  const [{ week }, checkIns] = await Promise.all([getMyCheckInWeek(), getCheckIns(clientId)])
  return <CheckInView key={week} week={week} checkIns={checkIns} />
}

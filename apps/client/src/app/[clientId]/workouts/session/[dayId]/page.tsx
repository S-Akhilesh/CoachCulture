import { redirect } from "next/navigation"

import { WorkoutSessionView } from "@/components/workout-session-view"
import { getPageClientId } from "@/lib/client-session"

export const instant = false

export default async function PortalWorkoutSessionPage({
  params,
}: {
  params: Promise<{ clientId: string; dayId: string }>
}) {
  // Sessions are only kept in the browser until logging moves to the database,
  // so signed-in clients can't start one yet.
  const clientId = await getPageClientId(params)
  if (clientId) redirect(`/${clientId}/workouts`)

  const { dayId } = await params
  return <WorkoutSessionView dayId={dayId} />
}

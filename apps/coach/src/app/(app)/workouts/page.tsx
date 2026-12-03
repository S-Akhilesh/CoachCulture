import { Suspense } from "react"

import { listCoachClients } from "@formfit/shared/coach/clients"
import { listWorkoutPlans } from "@formfit/shared/coach/workouts"

import { PlansSkeleton } from "@/components/plans/plan-page-states"
import { WorkoutsView } from "@/components/workouts/workouts-view"
import { getPageCoachId } from "@/lib/coach-session"

// Reads the coach session, so it renders per request.
export const instant = false

export default function WorkoutsPage() {
  return (
    <Suspense fallback={<PlansSkeleton kind="workout" />}>
      <WorkoutsData />
    </Suspense>
  )
}

async function WorkoutsData() {
  const coachId = await getPageCoachId()
  const [plans, clients] = await Promise.all([
    listWorkoutPlans(coachId),
    listCoachClients(coachId),
  ])
  return <WorkoutsView plans={plans} clients={clients} />
}

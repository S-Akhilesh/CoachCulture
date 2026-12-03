import { Suspense } from "react"

import { listCoachClients } from "@formfit/shared/coach/clients"
import { getWorkoutPlan } from "@formfit/shared/coach/workouts"

import { WorkoutDetailView } from "@/components/workouts/workout-detail-view"
import { PlanNotFound, PlanSkeleton } from "@/components/plans/plan-page-states"
import { getPageCoachId } from "@/lib/coach-session"

export const instant = false

export default function WorkoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  return (
    <Suspense fallback={<PlanSkeleton kind="workout" />}>
      <WorkoutDetailData params={params} />
    </Suspense>
  )
}

async function WorkoutDetailData({ params }: { params: Promise<{ id: string }> }) {
  const coachId = await getPageCoachId()
  const { id } = await params
  const [plan, clients] = await Promise.all([
    getWorkoutPlan(coachId, id),
    listCoachClients(coachId),
  ])
  if (!plan) return <PlanNotFound kind="workout" />
  return <WorkoutDetailView plan={plan} clients={clients} />
}

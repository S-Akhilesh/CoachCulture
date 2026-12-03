import { Suspense } from "react"

import { listCoachClients } from "@formfit/shared/coach/clients"
import { getWorkoutPlan } from "@formfit/shared/coach/workouts"

import { WorkoutDetailView } from "@/components/workouts/workout-detail-view"
import {
  WorkoutPlanNotFound,
  WorkoutPlanSkeleton,
} from "@/components/workouts/workout-page-states"
import { getPageCoachId } from "@/lib/coach-session"

export const instant = false

export default function WorkoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  return (
    <Suspense fallback={<WorkoutPlanSkeleton />}>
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
  if (!plan) return <WorkoutPlanNotFound />
  return <WorkoutDetailView plan={plan} clients={clients} />
}

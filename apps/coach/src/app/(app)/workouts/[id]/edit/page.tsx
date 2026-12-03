import { Suspense } from "react"

import { getWorkoutPlan } from "@formfit/shared/coach/workouts"

import { WorkoutBuilder } from "@/components/workouts/workout-builder"
import { PlanNotFound, PlanSkeleton } from "@/components/plans/plan-page-states"
import { getPageCoachId } from "@/lib/coach-session"

export const instant = false

export default function EditWorkoutPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  return (
    <Suspense fallback={<PlanSkeleton kind="workout" />}>
      <EditWorkoutData params={params} />
    </Suspense>
  )
}

async function EditWorkoutData({ params }: { params: Promise<{ id: string }> }) {
  const coachId = await getPageCoachId()
  const { id } = await params
  const plan = await getWorkoutPlan(coachId, id)
  if (!plan) return <PlanNotFound kind="workout" />
  // Keyed so navigating between plans starts a fresh builder.
  return <WorkoutBuilder key={plan.id} initialPlan={plan} />
}

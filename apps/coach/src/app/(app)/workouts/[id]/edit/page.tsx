import { Suspense } from "react"

import { getWorkoutPlan } from "@formfit/shared/coach/workouts"

import { WorkoutBuilder } from "@/components/workouts/workout-builder"
import {
  WorkoutPlanNotFound,
  WorkoutPlanSkeleton,
} from "@/components/workouts/workout-page-states"
import { getPageCoachId } from "@/lib/coach-session"

export const instant = false

export default function EditWorkoutPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  return (
    <Suspense fallback={<WorkoutPlanSkeleton />}>
      <EditWorkoutData params={params} />
    </Suspense>
  )
}

async function EditWorkoutData({ params }: { params: Promise<{ id: string }> }) {
  const coachId = await getPageCoachId()
  const { id } = await params
  const plan = await getWorkoutPlan(coachId, id)
  if (!plan) return <WorkoutPlanNotFound />
  // Keyed so navigating between plans starts a fresh builder.
  return <WorkoutBuilder key={plan.id} initialPlan={plan} />
}

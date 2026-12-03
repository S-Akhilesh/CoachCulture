import { Suspense } from "react"

import { getDietPlan } from "@formfit/shared/coach/diets"

import { DietPlanBuilder } from "@/components/diet-plans/diet-plan-builder"
import { PlanNotFound, PlanSkeleton } from "@/components/plans/plan-page-states"
import { getPageCoachId } from "@/lib/coach-session"

export const instant = false

export default function EditDietPlanPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  return (
    <Suspense fallback={<PlanSkeleton kind="diet" />}>
      <EditDietPlanData params={params} />
    </Suspense>
  )
}

async function EditDietPlanData({ params }: { params: Promise<{ id: string }> }) {
  const coachId = await getPageCoachId()
  const { id } = await params
  const plan = await getDietPlan(coachId, id)
  if (!plan) return <PlanNotFound kind="diet" />
  // Keyed so navigating between plans starts a fresh builder.
  return <DietPlanBuilder key={plan.id} initialPlan={plan} />
}

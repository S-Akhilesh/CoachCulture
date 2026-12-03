import { Suspense } from "react"

import { listCoachClients } from "@formfit/shared/coach/clients"
import { getDietPlan } from "@formfit/shared/coach/diets"

import { DietPlanDetailView } from "@/components/diet-plans/diet-plan-detail-view"
import { PlanNotFound, PlanSkeleton } from "@/components/plans/plan-page-states"
import { getPageCoachId } from "@/lib/coach-session"

export const instant = false

export default function DietPlanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  return (
    <Suspense fallback={<PlanSkeleton kind="diet" />}>
      <DietPlanDetailData params={params} />
    </Suspense>
  )
}

async function DietPlanDetailData({ params }: { params: Promise<{ id: string }> }) {
  const coachId = await getPageCoachId()
  const { id } = await params
  const [plan, clients] = await Promise.all([
    getDietPlan(coachId, id),
    listCoachClients(coachId),
  ])
  if (!plan) return <PlanNotFound kind="diet" />
  return <DietPlanDetailView plan={plan} clients={clients} />
}

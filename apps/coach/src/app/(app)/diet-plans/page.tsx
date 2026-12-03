import { Suspense } from "react"

import { listCoachClients } from "@formfit/shared/coach/clients"
import { listDietPlans } from "@formfit/shared/coach/diets"

import { PlansSkeleton } from "@/components/plans/plan-page-states"
import { DietPlansView } from "@/components/diet-plans/diet-plans-view"
import { getPageCoachId } from "@/lib/coach-session"

// Reads the coach session, so it renders per request.
export const instant = false

export default function DietPlansPage() {
  return (
    <Suspense fallback={<PlansSkeleton kind="diet" />}>
      <DietPlansData />
    </Suspense>
  )
}

async function DietPlansData() {
  const coachId = await getPageCoachId()
  const [plans, clients] = await Promise.all([
    listDietPlans(coachId),
    listCoachClients(coachId),
  ])
  return <DietPlansView plans={plans} clients={clients} />
}

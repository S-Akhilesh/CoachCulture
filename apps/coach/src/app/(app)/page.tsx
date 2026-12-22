import { Suspense } from "react"

import { getDashboardData } from "@formfit/shared/coach/dashboard"

import { KpiCards } from "@/components/dashboard/kpi-cards"
import { NeedsAttention } from "@/components/dashboard/needs-attention"
import { QuickActions } from "@/components/dashboard/quick-actions"
import { RecentActivity } from "@/components/dashboard/recent-activity"
import { WorkoutChart } from "@/components/dashboard/workout-chart"
import { getPageCoachId } from "@/lib/coach-session"

// Reads the coach session, so it renders per request.
export const instant = false

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardData />
    </Suspense>
  )
}

async function DashboardData() {
  const coachId = await getPageCoachId()
  const data = await getDashboardData(coachId)

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <KpiCards kpis={data.kpis} />

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <WorkoutChart completedTimes={data.completedWorkoutTimes} />
        </div>
        <div className="lg:col-span-2">
          <NeedsAttention items={data.attention} overflow={data.attentionOverflow} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <RecentActivity events={data.activity} now={data.generatedAt} />
        </div>
        <div className="lg:col-span-2">
          <QuickActions />
        </div>
      </div>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-7xl flex-col gap-6"
      aria-busy="true"
      aria-label="Loading dashboard"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="h-[132px] animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="h-96 animate-pulse rounded-xl bg-muted lg:col-span-3" />
        <div className="h-96 animate-pulse rounded-xl bg-muted lg:col-span-2" />
      </div>
    </div>
  )
}

import { Suspense } from "react"

import { listCheckIns } from "@formfit/shared/check-ins-store"

import { WeekCheckIns } from "@/components/check-ins/week-check-ins"
import { getPageCoachId } from "@/lib/coach-session"

export const instant = false

export default function CheckInsPage() {
  return (
    <Suspense
      fallback={
        <div
          className="mx-auto h-96 w-full max-w-4xl animate-pulse rounded-xl bg-muted"
          aria-busy="true"
          aria-label="Loading check-ins"
        />
      }
    >
      <CheckInsData />
    </Suspense>
  )
}

async function CheckInsData() {
  await getPageCoachId()
  return <WeekCheckIns clients={await listCheckIns()} />
}

import Link from "next/link"

import { Button } from "@formfit/ui/button"

export function WorkoutsSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-7xl flex-col gap-6"
      aria-busy="true"
      aria-label="Loading workout plans"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((key) => (
          <div key={key} className="h-[108px] animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-xl bg-muted" />
    </div>
  )
}

export function WorkoutPlanSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-5xl flex-col gap-6"
      aria-busy="true"
      aria-label="Loading workout plan"
    >
      <div className="h-24 animate-pulse rounded-xl bg-muted" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((key) => (
          <div key={key} className="h-24 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-xl bg-muted" />
    </div>
  )
}

export function WorkoutPlanNotFound() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-start gap-4 py-16">
      <h2 className="text-xl font-semibold">Workout plan not found</h2>
      <p className="text-sm text-muted-foreground">
        This plan may have been deleted or the link is invalid.
      </p>
      <Button render={<Link href="/workouts" />}>Back to workouts</Button>
    </div>
  )
}

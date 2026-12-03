import Link from "next/link"

import { Button } from "@formfit/ui/button"

type PlanKind = "workout" | "diet"

const KIND = {
  workout: { noun: "workout plan", plural: "workout plans", href: "/workouts", back: "Back to workouts" },
  diet: { noun: "diet plan", plural: "diet plans", href: "/diet-plans", back: "Back to diet plans" },
} as const

export function PlansSkeleton({ kind }: { kind: PlanKind }) {
  return (
    <div
      className="mx-auto flex w-full max-w-7xl flex-col gap-6"
      aria-busy="true"
      aria-label={`Loading ${KIND[kind].plural}`}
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

export function PlanSkeleton({ kind }: { kind: PlanKind }) {
  return (
    <div
      className="mx-auto flex w-full max-w-5xl flex-col gap-6"
      aria-busy="true"
      aria-label={`Loading ${KIND[kind].noun}`}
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

export function PlanNotFound({ kind }: { kind: PlanKind }) {
  const noun = KIND[kind].noun
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-start gap-4 py-16">
      <h2 className="text-xl font-semibold">
        {noun.charAt(0).toUpperCase() + noun.slice(1)} not found
      </h2>
      <p className="text-sm text-muted-foreground">
        This plan may have been deleted or the link is invalid.
      </p>
      <Button render={<Link href={KIND[kind].href} />}>{KIND[kind].back}</Button>
    </div>
  )
}

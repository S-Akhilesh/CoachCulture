"use client"

import { useMemo } from "react"
import Link from "next/link"
import { Plus } from "lucide-react"

import { usePageHeaderActions } from "@/components/dashboard/page-header-context"
import { WorkoutsList } from "@/components/workouts/workouts-list"
import { WorkoutsSummary } from "@/components/workouts/workouts-summary"
import { Button } from "@formfit/ui/button"
import type { Client } from "@formfit/shared/clients-data"
import type { WorkoutPlan } from "@formfit/shared/workouts-data"

export function WorkoutsView({
  plans,
  clients,
}: {
  plans: WorkoutPlan[]
  clients: Client[]
}) {
  const createButton = useMemo(
    () => (
      <Button className="h-9" render={<Link href="/workouts/new" />}>
        <Plus className="size-4" />
        Create Workout
      </Button>
    ),
    []
  )

  usePageHeaderActions(createButton)

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <WorkoutsSummary plans={plans} />
      <WorkoutsList plans={plans} clients={clients} />
    </div>
  )
}

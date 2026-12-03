"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { Button } from "@formfit/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@formfit/ui/dialog"

import type { PlanKind, PlanSummary } from "@/components/plans/assign-plan-dialog"
import { deleteDietPlan } from "@/lib/diet-actions"
import { deleteWorkoutPlan } from "@/lib/workout-actions"

const KIND = {
  workout: { title: "Delete workout plan?", history: "workout", remove: deleteWorkoutPlan },
  diet: { title: "Delete diet plan?", history: "meal", remove: deleteDietPlan },
} as const

export function DeletePlanDialog({
  kind,
  plan,
  onOpenChange,
  redirectTo,
}: {
  kind: PlanKind
  plan: PlanSummary | null
  onOpenChange: (open: boolean) => void
  /** Where to go after deleting (e.g. from the plan's own page). */
  redirectTo?: string
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const assignedCount = plan?.assignedClientIds.length ?? 0

  function close() {
    setError(null)
    onOpenChange(false)
  }

  function handleDelete() {
    if (!plan) return
    setError(null)
    startTransition(async () => {
      const result = await KIND[kind].remove(plan.id)
      if (!result.ok) {
        setError(result.error)
        return
      }
      toast.success(`Deleted “${plan.name}”`)
      close()
      if (redirectTo) router.push(redirectTo)
    })
  }

  return (
    <Dialog open={Boolean(plan)} onOpenChange={(next) => !isPending && !next && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{KIND[kind].title}</DialogTitle>
          <DialogDescription>
            {plan ? `“${plan.name}” will be removed from your plans.` : null}
          </DialogDescription>
        </DialogHeader>

        {assignedCount > 0 ? (
          <p className="text-sm text-muted-foreground">
            {assignedCount} client{assignedCount === 1 ? " is" : "s are"} following this
            plan. Unassign {assignedCount === 1 ? "them" : "everyone"} first.
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Clients who followed it before keep their {KIND[kind].history} history.
          </p>
        )}

        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={isPending}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={isPending || assignedCount > 0}
          >
            {isPending ? "Deleting..." : "Delete plan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

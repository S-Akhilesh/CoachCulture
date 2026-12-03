"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { toast } from "sonner"

import { Avatar, AvatarFallback } from "@formfit/ui/avatar"
import { Button } from "@formfit/ui/button"
import { Checkbox } from "@formfit/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@formfit/ui/dialog"
import { type Client, getInitials } from "@formfit/shared/clients-data"

import { setDietPlanClients } from "@/lib/diet-actions"
import { setWorkoutPlanClients } from "@/lib/workout-actions"

export type PlanKind = "workout" | "diet"

/** The fields the plan dialogs need from a workout or diet plan. */
export type PlanSummary = {
  id: string
  name: string
  status: "draft" | "active"
  assignedClientIds: string[]
}

const KIND = {
  workout: {
    noun: "workout plan",
    editHref: (id: string) => `/workouts/${id}/edit`,
    currentPlan: (client: Client) => client.assignedWorkoutPlan,
    assign: setWorkoutPlanClients,
  },
  diet: {
    noun: "diet plan",
    editHref: (id: string) => `/diet-plans/${id}/edit`,
    currentPlan: (client: Client) => client.assignedDietPlan,
    assign: setDietPlanClients,
  },
} as const

type AssignPlanDialogProps = {
  kind: PlanKind
  open: boolean
  onOpenChange: (open: boolean) => void
  plan: PlanSummary | null
  clients: Client[]
}

export function AssignPlanDialog({
  kind,
  open,
  onOpenChange,
  plan,
  clients,
}: AssignPlanDialogProps) {
  const [isPending, setIsPending] = useState(false)

  return (
    <Dialog open={open} onOpenChange={(next) => !isPending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Assign to clients</DialogTitle>
          <DialogDescription>
            {plan
              ? `Choose who should follow “${plan.name}”. Each client follows one ${KIND[kind].noun} at a time.`
              : `Choose clients for this ${KIND[kind].noun}.`}
          </DialogDescription>
        </DialogHeader>

        {plan && open ? (
          // Keyed so the selection resets each time the dialog opens for a plan.
          <AssignClientsForm
            key={plan.id}
            kind={kind}
            plan={plan}
            clients={clients}
            onPendingChange={setIsPending}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function AssignClientsForm({
  kind,
  plan,
  clients,
  onPendingChange,
  onDone,
}: {
  kind: PlanKind
  plan: PlanSummary
  clients: Client[]
  onPendingChange: (pending: boolean) => void
  onDone: () => void
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>(plan.assignedClientIds)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const activeClients = clients.filter((client) => client.status === "active")
  const isDraft = plan.status === "draft"

  function toggleClient(clientId: string, checked: boolean) {
    setSelectedIds((current) =>
      checked ? [...current, clientId] : current.filter((id) => id !== clientId)
    )
  }

  function handleConfirm() {
    setError(null)
    onPendingChange(true)
    startTransition(async () => {
      const result = await KIND[kind].assign(plan.id, selectedIds)
      onPendingChange(false)
      if (!result.ok) {
        setError(result.error)
        return
      }
      toast.success(
        selectedIds.length > 0
          ? `“${plan.name}” assigned to ${selectedIds.length} client${selectedIds.length === 1 ? "" : "s"}`
          : `Cleared assignments for “${plan.name}”`
      )
      onDone()
    })
  }

  if (isDraft && plan.assignedClientIds.length === 0) {
    return (
      <>
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          This plan is still a draft. Publish it first, then assign it to clients.
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={onDone}>
            Close
          </Button>
          <Button render={<Link href={KIND[kind].editHref(plan.id)} />}>Open builder</Button>
        </DialogFooter>
      </>
    )
  }

  if (activeClients.length === 0) {
    return (
      <>
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          You don&apos;t have any active clients yet. Invite a client first.
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={onDone}>
            Close
          </Button>
          <Button render={<Link href="/clients" />}>Go to clients</Button>
        </DialogFooter>
      </>
    )
  }

  return (
    <>
      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
        {activeClients.map((client) => {
          const checked = selectedIds.includes(client.id)
          const currentPlan = KIND[kind].currentPlan(client)
          const onOtherPlan =
            !plan.assignedClientIds.includes(client.id) &&
            currentPlan &&
            currentPlan !== plan.name
              ? currentPlan
              : null

          return (
            <label
              key={client.id}
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2.5 hover:bg-muted/40"
            >
              <Checkbox
                checked={checked}
                disabled={isPending}
                onCheckedChange={(value) => toggleClient(client.id, value === true)}
              />
              <Avatar size="sm">
                <AvatarFallback className="bg-primary/15 text-primary">
                  {getInitials(client.fullName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{client.fullName}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {onOtherPlan
                    ? checked
                      ? `Replaces “${onOtherPlan}”`
                      : `On “${onOtherPlan}”`
                    : client.fitnessGoal || client.email}
                </p>
              </div>
            </label>
          )
        })}
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          {selectedIds.length === 0
            ? "No clients selected."
            : `${selectedIds.length} client${selectedIds.length === 1 ? "" : "s"} selected.`}
        </p>
      )}

      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={isPending}>
          Cancel
        </Button>
        <Button onClick={handleConfirm} disabled={isPending}>
          {isPending ? "Saving..." : "Confirm assignment"}
        </Button>
      </DialogFooter>
    </>
  )
}

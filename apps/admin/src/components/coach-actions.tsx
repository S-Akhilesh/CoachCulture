"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"

import type { CoachStatus } from "@formfit/shared/supabase/auth"
import { Button } from "@formfit/ui/button"

import { ConfirmDialog } from "@/components/confirm-dialog"
import { setCoachStatus } from "@/lib/actions"

type Change = {
  to: CoachStatus
  label: string
  done: string
  /** Asks for a reason first. */
  confirm?: string
}

const approve: Change = { to: "approved", label: "Approve", done: "approved" }

const changes: Record<CoachStatus, Change[]> = {
  pending: [
    {
      to: "rejected",
      label: "Reject",
      done: "rejected",
      confirm: "They'll see that their account wasn't approved. You can still approve them later.",
    },
    approve,
  ],
  rejected: [approve],
  approved: [
    {
      to: "suspended",
      label: "Suspend",
      done: "suspended",
      confirm:
        "They lose access to their studio right away. Their clients keep their plans and history.",
    },
  ],
  suspended: [{ to: "approved", label: "Reactivate", done: "reactivated" }],
}

export function CoachActions({
  coach,
}: {
  coach: { id: string; name: string; status: CoachStatus }
}) {
  const [asking, setAsking] = useState<Change | null>(null)
  const [pending, startTransition] = useTransition()

  function runNow(change: Change) {
    startTransition(async () => {
      const result = await setCoachStatus(coach.id, change.to, "")
      if (!result.ok) toast.error(result.error)
      else if (result.note) toast.warning(`${coach.name} ${change.done}`, { description: result.note })
      else toast.success(`${coach.name} ${change.done}`)
    })
  }

  return (
    <>
      {changes[coach.status].map((change) => (
        <Button
          key={change.to}
          size="sm"
          variant={change.confirm ? "outline" : "default"}
          disabled={pending}
          aria-label={`${change.label} ${coach.name}`}
          onClick={() => (change.confirm ? setAsking(change) : runNow(change))}
        >
          {change.label}
        </Button>
      ))}
      {asking?.confirm ? (
        <ConfirmDialog
          open
          onClose={() => setAsking(null)}
          title={`${asking.label} ${coach.name}?`}
          description={asking.confirm}
          confirmLabel={asking.label}
          destructive
          askReason
          onConfirm={(reason) => setCoachStatus(coach.id, asking.to, reason)}
          onDone={() => toast.success(`${coach.name} ${asking.done}`)}
        />
      ) : null}
    </>
  )
}

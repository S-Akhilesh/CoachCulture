"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"

import type { CoachStatus } from "@formfit/shared/supabase/auth"
import { Button } from "@formfit/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@formfit/ui/dialog"
import { Label } from "@formfit/ui/label"
import { Textarea } from "@formfit/ui/textarea"

import { setCoachStatus } from "@/lib/coach-actions"

type Change = {
  to: CoachStatus
  label: string
  done: string
  /** Asks for a reason first. */
  confirm?: { title: string; description: string }
}

const approve: Change = { to: "approved", label: "Approve", done: "approved" }

const changes: Record<CoachStatus, Change[]> = {
  pending: [
    {
      to: "rejected",
      label: "Reject",
      done: "rejected",
      confirm: {
        title: "Reject",
        description: "They'll see that their account wasn't approved. You can still approve them later.",
      },
    },
    approve,
  ],
  rejected: [approve],
  approved: [
    {
      to: "suspended",
      label: "Suspend",
      done: "suspended",
      confirm: {
        title: "Suspend",
        description:
          "They lose access to their studio right away. Their clients keep their plans and history.",
      },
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
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function open(change: Change) {
    setReason("")
    setError(null)
    setAsking(change)
  }

  function run(change: Change) {
    startTransition(async () => {
      const result = await setCoachStatus(coach.id, change.to, reason)
      if (result.ok) {
        toast.success(`${coach.name} ${change.done}`)
        setAsking(null)
      } else if (change.confirm) {
        setError(result.error)
      } else {
        toast.error(result.error)
      }
    })
  }

  return (
    <div className="flex shrink-0 gap-2">
      {changes[coach.status].map((change) => (
        <Button
          key={change.to}
          size="sm"
          variant={change.confirm ? "outline" : "default"}
          disabled={pending}
          aria-label={`${change.label} ${coach.name}`}
          onClick={() => (change.confirm ? open(change) : run(change))}
        >
          {change.label}
        </Button>
      ))}

      <Dialog open={asking !== null} onOpenChange={(isOpen) => !isOpen && setAsking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {asking?.confirm?.title} {coach.name}?
            </DialogTitle>
            <DialogDescription>{asking?.confirm?.description}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (asking) run(asking)
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor={`reason-${coach.id}`}>Reason</Label>
              <Textarea
                id={`reason-${coach.id}`}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                required
              />
              <p className="text-xs text-muted-foreground">
                Kept in the activity log. The coach doesn&apos;t see it.
              </p>
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAsking(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={pending}>
                {pending ? "Saving…" : asking?.label}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

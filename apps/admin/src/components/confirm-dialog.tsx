"use client"

import { useId, useState, useTransition } from "react"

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

import type { Result } from "@/lib/action-result"

type Props = {
  title: string
  description: string
  confirmLabel: string
  destructive?: boolean
  /** Asks why, for the activity log. */
  askReason?: boolean
  reasonHint?: string
  /** Until the fields in children are filled in. */
  disabled?: boolean
  onConfirm: (reason: string) => Promise<Result>
  onDone: () => void
  children?: React.ReactNode
}

export function ConfirmDialog({
  open,
  onClose,
  ...props
}: Props & { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <ConfirmForm {...props} onClose={onClose} />
      </DialogContent>
    </Dialog>
  )
}

function ConfirmForm({
  title,
  description,
  confirmLabel,
  destructive,
  askReason,
  reasonHint = "Kept in the activity log. Only admins see it.",
  disabled,
  onConfirm,
  onDone,
  onClose,
  children,
}: Props & { onClose: () => void }) {
  const reasonId = useId()
  const [reason, setReason] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-6">{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          startTransition(async () => {
            const result = await onConfirm(reason)
            if (!result.ok) return setError(result.error)
            onDone()
            onClose()
          })
        }}
        className="space-y-4"
      >
        {children}
        {askReason ? (
          <div className="space-y-1.5">
            <Label htmlFor={reasonId}>Reason</Label>
            <Textarea
              id={reasonId}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              required
            />
            <p className="text-xs text-muted-foreground">{reasonHint}</p>
          </div>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant={destructive ? "destructive" : "default"}
            disabled={pending || disabled}
          >
            {pending ? "Please wait…" : confirmLabel}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}

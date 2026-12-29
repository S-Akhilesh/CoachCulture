"use client"

import { useState, useTransition } from "react"
import { Trash2 } from "lucide-react"
import { toast } from "sonner"

import type { LogActionResult } from "@/lib/log-action-utils"
import { Button } from "@formfit/ui/button"

/** Asks once more before deleting. `label` says what, after "Delete". */
export function DeleteEntry({
  label,
  done,
  onDelete,
}: {
  label: string
  /** Said once it's gone. */
  done: string
  onDelete: () => Promise<LogActionResult>
}) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, startDeleting] = useTransition()

  if (!confirming) {
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Delete ${label}`}
        onClick={() => setConfirming(true)}
      >
        <Trash2 />
      </Button>
    )
  }

  return (
    <div className="flex shrink-0 gap-2">
      <Button
        size="sm"
        variant="destructive"
        disabled={deleting}
        onClick={() =>
          startDeleting(async () => {
            const result = await onDelete()
            if (result.ok) toast.success(done)
            else toast.error(result.error)
          })
        }
      >
        Delete
      </Button>
      <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>
        Keep
      </Button>
    </div>
  )
}

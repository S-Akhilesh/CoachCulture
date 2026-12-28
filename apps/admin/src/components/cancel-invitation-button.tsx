"use client"

import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@formfit/ui/button"

import { ConfirmDialog } from "@/components/confirm-dialog"
import { cancelInvitation } from "@/lib/actions"

export function CancelInvitationButton({
  invitation,
}: {
  invitation: { id: string; name: string }
}) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        aria-label={`Cancel invitation for ${invitation.name}`}
        onClick={() => setOpen(true)}
      >
        Cancel invitation
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Cancel ${invitation.name}'s invitation?`}
        description="Their link stops working. The coach can send a new one."
        confirmLabel="Cancel invitation"
        destructive
        onConfirm={() => cancelInvitation(invitation.id)}
        onDone={() => toast.success(`Invitation for ${invitation.name} cancelled`)}
      />
    </>
  )
}

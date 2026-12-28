"use client"

import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@formfit/ui/button"

import { ConfirmDialog } from "@/components/confirm-dialog"
import { sendPasswordReset } from "@/lib/actions"

export function ResetPasswordButton({
  user,
}: {
  user: { id: string; name: string; email: string }
}) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        aria-label={`Reset password for ${user.name}`}
        onClick={() => setOpen(true)}
      >
        Reset password
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Send a password reset?"
        description={`We'll email a link to ${user.email}. They choose the new password themselves, and the current one works until they do.`}
        confirmLabel="Send email"
        onConfirm={() => sendPasswordReset(user.id)}
        onDone={() => toast.success(`Reset link sent to ${user.email}`)}
      />
    </>
  )
}

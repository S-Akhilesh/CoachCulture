"use client"

import { AuthForm } from "@/components/auth/auth-form"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@formfit/ui/dialog"

import { inviteClient } from "@/lib/auth-actions"

type InviteClientDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function InviteClientDialog({
  open,
  onOpenChange,
}: InviteClientDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite client</DialogTitle>
          <DialogDescription>
            We&apos;ll email your client a link to join. It works once, for 7
            days. Use an address they can open now.
          </DialogDescription>
        </DialogHeader>
        <AuthForm
          action={inviteClient}
          submitLabel="Send invitation"
          fields={[
            {
              name: "fullName",
              label: "Client name",
              autoComplete: "name",
              placeholder: "Jordan Client",
            },
            {
              name: "email",
              label: "Client email",
              type: "email",
              autoComplete: "email",
              placeholder: "jordan@email.com",
            },
          ]}
        />
      </DialogContent>
    </Dialog>
  )
}

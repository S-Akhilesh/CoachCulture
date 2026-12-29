"use client"

import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@formfit/ui/button"
import { Input } from "@formfit/ui/input"
import { Label } from "@formfit/ui/label"

import { ConfirmDialog } from "@/components/confirm-dialog"
import { deleteAccount } from "@/lib/actions"

const WHAT_GOES = {
  client:
    "Their sign-in, workout and meal logs, measurements, photos and invitations are deleted for good. Their coach keeps the plans.",
  coach:
    "Their sign-in, public page, plans, notes and photos are deleted for good. All their clients, inactive ones too, have to be moved to another coach first. Past clients keep what they logged, without this coach's name.",
}

export function DeleteAccountButton({
  user,
}: {
  user: { id: string; name: string; email: string; role: "client" | "coach" }
}) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")

  return (
    <>
      <Button
        size="sm"
        variant="destructive"
        aria-label={`Delete account: ${user.name}`}
        onClick={() => {
          setTyped("")
          setOpen(true)
        }}
      >
        Delete
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Delete ${user.name}'s account?`}
        description={`${WHAT_GOES[user.role]} This can't be undone.`}
        confirmLabel="Delete account"
        destructive
        askReason
        reasonHint="Kept in the activity log after the account is gone, so leave out their name and email."
        disabled={typed.trim().toLowerCase() !== user.email.toLowerCase()}
        onConfirm={(reason) => deleteAccount(user.id, reason)}
        onDone={() => toast.success("Account deleted")}
      >
        <div className="space-y-1.5">
          <Label htmlFor="confirm-email">Their email, to confirm</Label>
          <Input
            id="confirm-email"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder={user.email}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        </div>
      </ConfirmDialog>
    </>
  )
}

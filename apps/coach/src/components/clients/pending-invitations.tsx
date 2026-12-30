"use client"

import { useState, useTransition } from "react"
import { MailOpen } from "lucide-react"

import { Button } from "@formfit/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@formfit/ui/card"
import {
  type PendingInvitation,
  formatDisplayDate,
} from "@formfit/shared/clients-data"

import { resendInvitation, revokeInvitation } from "@/lib/client-actions"

export function PendingInvitations({
  invitations,
}: {
  invitations: PendingInvitation[]
}) {
  const [busy, setBusy] = useState<{ id: string; doing: "resend" | "cancel" } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  if (invitations.length === 0) return null

  function handleResend(invitation: PendingInvitation) {
    setError(null)
    setSentTo(null)
    setBusy({ id: invitation.id, doing: "resend" })
    startTransition(async () => {
      const result = await resendInvitation(invitation.id)
      if (result.ok) setSentTo(invitation.email)
      else setError(result.error)
      setBusy(null)
    })
  }

  function handleRevoke(invitation: PendingInvitation) {
    if (!window.confirm(`Cancel the invitation for ${invitation.email}? The link will stop working.`)) {
      return
    }
    setError(null)
    setSentTo(null)
    setBusy({ id: invitation.id, doing: "cancel" })
    startTransition(async () => {
      const result = await revokeInvitation(invitation.id)
      if (!result.ok) setError(result.error)
      setBusy(null)
    })
  }

  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle>Pending invitations</CardTitle>
        <CardDescription>
          These people haven&apos;t joined yet. If someone can&apos;t find the email, ask
          them to check spam, or resend it.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2">
        {invitations.map((invitation) => (
          <div
            key={invitation.id}
            className="flex flex-col gap-2 rounded-lg border border-border px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <MailOpen className="size-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {invitation.fullName || invitation.email}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {invitation.email} · expires{" "}
                  {formatDisplayDate(invitation.expiresAt.slice(0, 10))}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={busy !== null}
                aria-label={`Resend the invitation to ${invitation.email}`}
                onClick={() => handleResend(invitation)}
              >
                {busy?.id === invitation.id && busy.doing === "resend" ? "Sending…" : "Resend"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={busy !== null}
                aria-label={`Cancel the invitation to ${invitation.email}`}
                onClick={() => handleRevoke(invitation)}
              >
                {busy?.id === invitation.id && busy.doing === "cancel" ? "Cancelling…" : "Cancel"}
              </Button>
            </div>
          </div>
        ))}
        {sentTo ? (
          <p role="status" className="text-sm text-primary">
            Sent again to {sentTo}. The earlier link no longer works.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}

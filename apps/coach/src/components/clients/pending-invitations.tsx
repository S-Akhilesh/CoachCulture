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

import { revokeInvitation } from "@/lib/client-actions"

export function PendingInvitations({
  invitations,
}: {
  invitations: PendingInvitation[]
}) {
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  if (invitations.length === 0) return null

  function handleRevoke(invitation: PendingInvitation) {
    if (!window.confirm(`Cancel the invitation for ${invitation.email}? The link will stop working.`)) {
      return
    }
    setError(null)
    setPendingId(invitation.id)
    startTransition(async () => {
      const result = await revokeInvitation(invitation.id)
      if (!result.ok) setError(result.error)
      setPendingId(null)
    })
  }

  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle>Pending invitations</CardTitle>
        <CardDescription>
          These people haven&apos;t accepted yet. Links expire after 7 days.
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
                  {invitation.email} · sent {formatDisplayDate(invitation.createdAt.slice(0, 10))} · expires{" "}
                  {formatDisplayDate(invitation.expiresAt.slice(0, 10))}
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={pendingId === invitation.id}
              onClick={() => handleRevoke(invitation)}
            >
              {pendingId === invitation.id ? "Cancelling…" : "Cancel invite"}
            </Button>
          </div>
        ))}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}

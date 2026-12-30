"use client"

import { useEffect } from "react"
import Link from "next/link"
import { MessageCircle } from "lucide-react"

import { type ClientCheckIn, weekLabel } from "@formfit/shared/check-ins"
import { getInitials } from "@formfit/shared/clients-data"
import { Avatar, AvatarFallback } from "@formfit/ui/avatar"
import { Badge } from "@formfit/ui/badge"
import { Button } from "@formfit/ui/button"
import { CheckInAnswers } from "@formfit/ui/check-in-answers"

import { markSeen } from "@/lib/check-in-actions"

function Person({ clientId, name }: { clientId: string; name: string }) {
  return (
    <>
      <Avatar size="sm">
        <AvatarFallback className="bg-primary/15 text-primary">{getInitials(name)}</AvatarFallback>
      </Avatar>
      <Link href={`/clients/${clientId}`} className="min-w-0 truncate text-sm font-medium hover:underline">
        {name}
      </Link>
    </>
  )
}

function MessageLink({ clientId, name, label }: { clientId: string; name: string; label: string }) {
  return (
    <Button
      variant="outline"
      size="sm"
      nativeButton={false}
      className="ml-auto"
      aria-label={`${label} ${name}`}
      render={<Link href={`/messages/${clientId}`} />}
    >
      <MessageCircle data-icon="inline-start" />
      {label}
    </Button>
  )
}

/** This week: who has checked in, and who hasn't. */
export function WeekCheckIns({ clients }: { clients: ClientCheckIn[] }) {
  const answered = clients.flatMap(({ checkIn, ...client }) => (checkIn ? [{ ...client, checkIn }] : []))
  const waiting = clients.filter(({ checkIn }) => !checkIn)
  const unseen = answered
    .filter(({ checkIn }) => !checkIn.seen)
    .map(({ clientId }) => clientId)
    .join()

  // Being on screen is what marks them seen. They keep their "New" until the next visit.
  useEffect(() => {
    if (unseen) void markSeen(unseen.split(",")).catch(() => {})
  }, [unseen])

  if (clients.length === 0) {
    return (
      <p className="mx-auto max-w-4xl rounded-xl border border-dashed border-border px-6 py-16 text-center text-sm text-muted-foreground">
        No check-ins to show yet. Your clients can fill one in each week, starting with their first
        full week with you.
      </p>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">
          {answered.length} of {clients.length} checked in
        </span>{" "}
        for the week ending{" "}
        {weekLabel(clients[0].week)}
      </p>

      {answered.length > 0 ? (
        <ul className="space-y-4" aria-label="Checked in">
          {answered.map(({ clientId, name, checkIn }) => (
            <li key={clientId} className="space-y-4 rounded-xl border border-border bg-card p-4">
              <div className="flex items-center gap-3">
                <Person clientId={clientId} name={name} />
                {checkIn.seen ? null : <Badge>New</Badge>}
                <MessageLink clientId={clientId} name={name} label="Reply" />
              </div>
              <CheckInAnswers checkIn={checkIn} />
            </li>
          ))}
        </ul>
      ) : null}

      {waiting.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-base font-medium">Not yet</h2>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card" aria-label="Not yet">
            {waiting.map(({ clientId, name }) => (
              <li key={clientId} className="flex items-center gap-3 px-4 py-3">
                <Person clientId={clientId} name={name} />
                <MessageLink clientId={clientId} name={name} label="Message" />
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            Clients who turned on notifications get one reminder, on Sunday or Monday morning.
          </p>
        </section>
      ) : null}
    </div>
  )
}

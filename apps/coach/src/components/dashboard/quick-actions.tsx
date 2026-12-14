"use client"

import { useState } from "react"
import Link from "next/link"
import { Apple, Dumbbell, UserPlus } from "lucide-react"

import { InviteClientDialog } from "@/components/clients/invite-client-dialog"
import { Button } from "@formfit/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@formfit/ui/card"

const BUTTON_CLASS =
  "h-auto items-start justify-start gap-3 px-3 py-3 text-left whitespace-normal"

function ActionContent({
  icon: Icon,
  label,
  description,
}: {
  icon: typeof UserPlus
  label: string
  description: string
}) {
  return (
    <>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
        <Icon className="size-4" />
      </span>
      <span className="space-y-0.5">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        <span className="block text-xs font-normal text-muted-foreground">
          {description}
        </span>
      </span>
    </>
  )
}

export function QuickActions() {
  const [inviteOpen, setInviteOpen] = useState(false)

  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle>Quick actions</CardTitle>
        <CardDescription>Jump into everyday coaching tasks</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Button variant="outline" className={BUTTON_CLASS} onClick={() => setInviteOpen(true)}>
          <ActionContent
            icon={UserPlus}
            label="Invite Client"
            description="Email a client a link to join your roster"
          />
        </Button>
        <Button
          variant="outline"
          className={BUTTON_CLASS}
          render={<Link href="/workouts/new" />}
        >
          <ActionContent
            icon={Dumbbell}
            label="Create Workout"
            description="Build a training plan for your clients"
          />
        </Button>
        <Button
          variant="outline"
          className={BUTTON_CLASS}
          render={<Link href="/diet-plans/new" />}
        >
          <ActionContent
            icon={Apple}
            label="Create Diet Plan"
            description="Set macros and meal guidance"
          />
        </Button>
      </CardContent>
      <InviteClientDialog open={inviteOpen} onOpenChange={setInviteOpen} />
    </Card>
  )
}

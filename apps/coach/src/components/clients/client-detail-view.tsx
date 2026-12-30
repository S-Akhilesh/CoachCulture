"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowLeft, MessageCircle, Pencil } from "lucide-react"

import {
  CheckInsPanel,
  MealsPanel,
  PhotosPanel,
  ProgressPanel,
  WorkoutsPanel,
} from "@/components/clients/client-activity-panels"
import { ClientDetailsDialog } from "@/components/clients/client-details-dialog"
import { ClientStatusBadge } from "@/components/clients/client-status-badge"
import { formatDisplayDate, getInitials } from "@formfit/shared/clients-data"
import type { ClientActivity } from "@formfit/shared/coach/client-activity"
import { Avatar, AvatarFallback } from "@formfit/ui/avatar"
import { Button } from "@formfit/ui/button"
import { Card, CardContent } from "@formfit/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@formfit/ui/tabs"

export function ClientDetailView({
  client,
  sessions,
  mealDays,
  progress,
  photos,
  checkIns,
}: ClientActivity) {
  const [editing, setEditing] = useState(false)

  const details = [
    ["Fitness goal", client.fitnessGoal || "Not set"],
    ["Workout plan", client.assignedWorkoutPlan ?? "None assigned"],
    ["Diet plan", client.assignedDietPlan ?? "None assigned"],
    ["Start date", formatDisplayDate(client.startDate)],
  ]

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="space-y-4">
        <Link
          href="/clients"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          All clients
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar size="lg">
              <AvatarFallback className="bg-primary/15 text-primary">
                {getInitials(client.fullName)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-semibold tracking-tight break-words">
                  {client.fullName}
                </h2>
                <ClientStatusBadge status={client.status} />
              </div>
              <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                <a
                  href={`mailto:${client.email}`}
                  className="break-all hover:underline"
                >
                  {client.email}
                </a>
                {client.phone ? <span>{client.phone}</span> : null}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button nativeButton={false} render={<Link href={`/messages/${client.id}`} />}>
              <MessageCircle className="size-4" />
              Message
            </Button>
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil className="size-4" />
              Edit details
            </Button>
          </div>
        </div>
      </div>

      <Card className="shadow-none">
        <CardContent className="space-y-4">
          <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {details.map(([label, value]) => (
              <div key={label} className="min-w-0 space-y-1">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-sm font-medium break-words">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="space-y-1 border-t border-border pt-4">
            <p className="text-xs text-muted-foreground">
              Private notes (only you can see these)
            </p>
            <p className="text-sm whitespace-pre-wrap">
              {client.notes || "No notes yet."}
            </p>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="workouts" className="gap-4">
        <div className="overflow-x-auto">
          <TabsList>
            <TabsTrigger value="workouts" className="px-2 sm:px-3">
              Workouts
            </TabsTrigger>
            <TabsTrigger value="meals" className="px-2 sm:px-3">
              Meals
            </TabsTrigger>
            <TabsTrigger value="progress" className="px-2 sm:px-3">
              Progress
            </TabsTrigger>
            <TabsTrigger value="photos" className="px-2 sm:px-3">
              Photos
            </TabsTrigger>
            <TabsTrigger value="check-ins" className="px-2 sm:px-3">
              Check-ins
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="workouts">
          <WorkoutsPanel sessions={sessions} />
        </TabsContent>
        <TabsContent value="meals">
          <MealsPanel days={mealDays} />
        </TabsContent>
        <TabsContent value="progress">
          <ProgressPanel entries={progress} />
        </TabsContent>
        <TabsContent value="photos">
          <PhotosPanel photos={photos} entries={progress} />
        </TabsContent>
        <TabsContent value="check-ins">
          <CheckInsPanel checkIns={checkIns} />
        </TabsContent>
      </Tabs>

      <ClientDetailsDialog
        open={editing}
        onOpenChange={setEditing}
        client={editing ? client : null}
      />
    </div>
  )
}

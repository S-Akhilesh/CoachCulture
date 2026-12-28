import Link from "next/link"
import {
  CheckCircle2,
  ClipboardList,
  Mail,
  Scale,
  UserPlus,
  Utensils,
} from "lucide-react"
import { cn } from "cn"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@formfit/ui/card"
import type { ActivityEvent } from "@formfit/shared/coach/dashboard"

const KIND_STYLE = {
  joined: { icon: UserPlus, tone: "bg-sky-50 text-sky-700" },
  invited: { icon: Mail, tone: "bg-slate-100 text-slate-700" },
  "workout-assigned": { icon: ClipboardList, tone: "bg-slate-100 text-slate-700" },
  "diet-assigned": { icon: ClipboardList, tone: "bg-slate-100 text-slate-700" },
  "workout-completed": { icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-700" },
  "weight-logged": { icon: Scale, tone: "bg-sky-50 text-sky-700" },
  "meal-logged": { icon: Utensils, tone: "bg-amber-50 text-amber-700" },
} as const

function timeAgo(at: string, now: number) {
  const minutes = Math.max(0, Math.round((now - Date.parse(at)) / 60000))
  if (minutes < 1) return "Just now"
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`
  const days = Math.round(hours / 24)
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" })
}

export function RecentActivity({
  events,
  now,
}: {
  events: ActivityEvent[]
  now: number
}) {
  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle>Recent activity</CardTitle>
        <CardDescription>Latest updates from your clients</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {events.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
            Nothing yet. Invite your first client to get started.
          </p>
        ) : (
          events.map((event) => {
            const { icon: Icon, tone } = KIND_STYLE[event.kind]
            return (
              <div key={event.id} className="flex items-start gap-3">
                <div
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-lg",
                    tone
                  )}
                >
                  <Icon className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {event.clientId ? (
                      <Link
                        href={`/clients/${event.clientId}`}
                        className="hover:underline"
                      >
                        {event.clientName}
                      </Link>
                    ) : (
                      event.clientName
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">{event.description}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {timeAgo(event.at, now)}
                  </p>
                </div>
              </div>
            )
          })
        )}
      </CardContent>
    </Card>
  )
}

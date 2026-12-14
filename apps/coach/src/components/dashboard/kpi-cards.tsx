import { CheckCircle2, ClipboardList, MailPlus, Users } from "lucide-react"

import { Card, CardContent } from "@formfit/ui/card"
import type { DashboardKpis } from "@formfit/shared/coach/dashboard"

export function KpiCards({ kpis }: { kpis: DashboardKpis }) {
  const cards = [
    {
      title: "Active clients",
      value: kpis.activeClients,
      caption: "On your roster",
      icon: Users,
    },
    {
      title: "Pending invites",
      value: kpis.pendingInvites,
      caption: "Waiting to sign up",
      icon: MailPlus,
    },
    {
      title: "Published plans",
      value: kpis.publishedPlans,
      caption: "Workout and diet",
      icon: ClipboardList,
    },
    {
      title: "Workouts completed",
      value: kpis.workoutsLast7Days,
      caption: "Last 7 days",
      icon: CheckCircle2,
    },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.icon

        return (
          <Card key={card.title} className="shadow-none">
            <CardContent className="flex items-start justify-between gap-3">
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">{card.title}</p>
                <p className="text-3xl font-semibold tracking-tight">
                  {card.value}
                </p>
                <p className="text-xs text-muted-foreground">{card.caption}</p>
              </div>
              <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="size-5" />
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

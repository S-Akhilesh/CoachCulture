import Link from "next/link"
import { CheckCircle2, ChevronRight, ClipboardCheck, ClipboardX, MailWarning, MessageCircle } from "lucide-react"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@formfit/ui/card"
import type { AttentionItem } from "@formfit/shared/coach/dashboard"

export function NeedsAttention({
  items,
  overflow,
}: {
  items: AttentionItem[]
  overflow: number
}) {
  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle>Needs attention</CardTitle>
        <CardDescription>Unread messages, new check-ins, clients without plans and invites about to expire</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border px-4 py-10 text-center">
            <CheckCircle2 className="size-5 text-emerald-600" />
            <p className="text-sm font-medium">You&apos;re all caught up</p>
            <p className="text-sm text-muted-foreground">
              No unread messages, and every active client has both plans.
            </p>
          </div>
        ) : (
          items.map((item) => {
            const Icon =
              item.kind === "unread"
                ? MessageCircle
                : item.kind === "check-ins"
                  ? ClipboardCheck
                  : item.kind === "invite-expiring"
                    ? MailWarning
                    : ClipboardX
            return (
              <Link
                key={item.id}
                href={item.href}
                className="flex items-center gap-3 rounded-lg border border-border/80 p-3 outline-none hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{item.title}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {item.detail}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </Link>
            )
          })
        )}
        {overflow > 0 ? (
          <p className="pt-1 text-xs text-muted-foreground">
            And {overflow} more. See{" "}
            <Link href="/clients" className="underline underline-offset-2">
              Clients
            </Link>
            .
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}

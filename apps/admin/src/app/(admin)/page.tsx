import { Suspense } from "react"
import Link from "next/link"

import { heardFromLabel } from "@formfit/shared/heard-from"
import { createClient } from "@formfit/shared/supabase/server"

import { listHref } from "@/components/list-filter"
import { EmptyList, List, ListLoading, PageTitle, PersonRow } from "@/components/page-parts"
import { requireAdminPage } from "@/lib/admin-session"
import { countOf, formatDay } from "@/lib/lists"

export const instant = false

export default function OverviewPage() {
  return (
    <div className="space-y-5">
      <PageTitle title="Overview">
        &ldquo;This week&rdquo; means the last 7 days.
      </PageTitle>
      <Suspense fallback={<ListLoading label="Loading overview" />}>
        <Overview />
      </Suspense>
    </div>
  )
}

async function Overview() {
  await requireAdminPage()

  const supabase = await createClient()
  const [totals, quiet, heard] = await Promise.all([
    supabase.rpc("admin_overview").single(),
    supabase.rpc("admin_quiet_coaches"),
    supabase.rpc("admin_heard_from"),
  ])
  if (totals.error) throw new Error(totals.error.message)
  if (quiet.error) throw new Error(quiet.error.message)
  if (heard.error) throw new Error(heard.error.message)
  const total = totals.data

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Figure
          label="Waiting for approval"
          value={total.coaches_waiting}
          detail={total.coaches_waiting > 0 ? "Review them" : "Nobody waiting"}
          href="/coaches"
        />
        <Figure
          label="Active coaches"
          value={total.coaches}
          detail={`${total.coaches_active} used the app this week`}
          href="/coaches?status=approved"
        />
        <Figure
          label="Clients"
          value={total.clients}
          detail={`${total.clients_active} used the app this week`}
          href="/clients"
        />
        <Figure
          label="Pending invitations"
          value={total.invitations_pending}
          detail="Not accepted yet"
          href="/invitations"
        />
      </div>

      <p className="text-sm">
        <span className="font-medium">New this week:</span>{" "}
        {countOf(total.coaches_new, "coach", "coaches")} and {countOf(total.clients_new, "client")}{" "}
        signed up.
      </p>

      <section className="space-y-3 pt-2">
        <div>
          <h2 className="font-semibold">How coaches found us</h2>
          <p className="text-sm text-muted-foreground">
            What new coaches say while they wait for approval. They can skip it.
          </p>
        </div>
        {heard.data.length === 0 ? (
          <EmptyList>No answers yet.</EmptyList>
        ) : (
          <List>
            {heard.data.map(({ source, total }) => (
              <li key={source} className="flex justify-between gap-4 px-4 py-3 text-sm">
                <span>{heardFromLabel(source)}</span>
                <span className="font-medium tabular-nums">{countOf(total, "coach", "coaches")}</span>
              </li>
            ))}
          </List>
        )}
      </section>

      <section className="space-y-3 pt-2">
        <div>
          <h2 className="font-semibold">Quiet coaches</h2>
          <p className="text-sm text-muted-foreground">
            Active coaches who haven&apos;t used the app for 14 days, quietest first.
          </p>
        </div>
        {quiet.data.length === 0 ? (
          <EmptyList>Every active coach has been around in the last 14 days.</EmptyList>
        ) : (
          <List>
            {quiet.data.map((coach) => (
              <PersonRow
                key={coach.id}
                name={coach.full_name || coach.email}
                email={coach.email}
                detail={`${
                  coach.last_active_at
                    ? `Last active ${formatDay(coach.last_active_at)}`
                    : "Never signed in"
                } · ${countOf(coach.active_clients, "active client")}`}
              >
                <Link
                  href={listHref("/coaches", { status: "approved", q: coach.email })}
                  className="text-sm font-medium text-primary hover:underline"
                >
                  View
                </Link>
              </PersonRow>
            ))}
          </List>
        )}
      </section>
    </>
  )
}

function Figure({
  label,
  value,
  detail,
  href,
}: {
  label: string
  value: number
  detail: string
  href: string
}) {
  return (
    <Link
      href={href}
      className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40"
    >
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </Link>
  )
}

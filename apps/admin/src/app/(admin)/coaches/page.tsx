import { Suspense } from "react"
import Link from "next/link"
import { cn } from "cn"

import type { CoachStatus } from "@formfit/shared/supabase/auth"
import { createClient } from "@formfit/shared/supabase/server"
import { Badge } from "@formfit/ui/badge"
import { Button } from "@formfit/ui/button"
import { Input } from "@formfit/ui/input"

import { CoachActions } from "@/components/coach-actions"
import { Pager, pageNumber } from "@/components/pager"
import { requireAdminPage } from "@/lib/admin-session"
import { COACH_STATUSES, PAGE_SIZE, formatDay } from "@/lib/coaches"

export const instant = false

type Search = { status?: string; q?: string; page?: string }

export default function CoachesPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Coaches</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Approve new coaches, and suspend or reactivate existing ones.
        </p>
      </div>
      <Suspense
        fallback={
          <div
            className="h-96 animate-pulse rounded-xl bg-muted"
            aria-busy="true"
            aria-label="Loading coaches"
          />
        }
      >
        <CoachList searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

function coachesHref(status: CoachStatus, search: string, page = 1) {
  const params = new URLSearchParams({ status })
  if (search) params.set("q", search)
  if (page > 1) params.set("page", String(page))
  return `/coaches?${params}`
}

async function CoachList({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdminPage()
  const params = await searchParams
  const status =
    COACH_STATUSES.find((item) => item.value === params.status)?.value ?? "pending"
  const search = String(params.q ?? "").trim().slice(0, 100)
  const page = pageNumber(params.page)

  const supabase = await createClient()
  const [counts, coaches] = await Promise.all([
    supabase.rpc("admin_count_coaches"),
    supabase.rpc("admin_list_coaches", {
      p_status: status,
      p_search: search,
      p_limit: PAGE_SIZE,
      p_offset: (page - 1) * PAGE_SIZE,
    }),
  ])
  if (counts.error) throw new Error(counts.error.message)
  if (coaches.error) throw new Error(coaches.error.message)

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Coach status" className="flex flex-wrap gap-1">
          {COACH_STATUSES.map((item) => (
            <Link
              key={item.value}
              href={coachesHref(item.value, search)}
              aria-current={item.value === status ? "page" : undefined}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium",
                item.value === status
                  ? "bg-background text-foreground shadow-sm ring-1 ring-border"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}{" "}
              <span className="text-muted-foreground tabular-nums">
                {counts.data.find((row) => row.status === item.value)?.total ?? 0}
              </span>
            </Link>
          ))}
        </nav>
        <form action="/coaches" className="flex gap-2">
          <input type="hidden" name="status" value={status} />
          <Input
            key={search}
            name="q"
            type="search"
            defaultValue={search}
            placeholder="Name or email"
            aria-label="Search coaches"
            className="h-9 bg-background sm:w-56"
          />
          <Button type="submit" variant="outline" className="h-9">
            Search
          </Button>
        </form>
      </div>

      {coaches.data.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-6 py-16 text-center text-sm text-muted-foreground">
          {search
            ? `No coaches here match “${search}”.`
            : status === "pending"
              ? "No coaches are waiting for approval."
              : "No coaches here."}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {coaches.data.map((coach) => {
            const name = coach.full_name || coach.email
            return (
              <li
                key={coach.id}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    <span className="truncate">{name}</span>
                    {coach.email_confirmed ? null : (
                      <Badge className="bg-amber-50 text-amber-800">Email not confirmed</Badge>
                    )}
                  </p>
                  <p className="truncate text-sm text-muted-foreground">{coach.email}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Joined {formatDay(coach.joined_at)} ·{" "}
                    {coach.last_sign_in_at
                      ? `Last sign-in ${formatDay(coach.last_sign_in_at)}`
                      : "Never signed in"}
                    {status === "pending" || status === "rejected"
                      ? null
                      : ` · ${coach.active_clients} active ${coach.active_clients === 1 ? "client" : "clients"} · ${coach.plans} ${coach.plans === 1 ? "plan" : "plans"}`}
                  </p>
                </div>
                <CoachActions coach={{ id: coach.id, name, status: coach.status }} />
              </li>
            )
          })}
        </ul>
      )}

      <Pager
        page={page}
        total={coaches.data[0]?.matches ?? 0}
        href={(target) => coachesHref(status, search, target)}
      />
    </>
  )
}

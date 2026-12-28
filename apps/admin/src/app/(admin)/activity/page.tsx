import { Suspense } from "react"

import { createClient } from "@formfit/shared/supabase/server"

import { Pager, pageNumber } from "@/components/pager"
import { requireAdminPage } from "@/lib/admin-session"
import { PAGE_SIZE, formatTime } from "@/lib/coaches"

export const instant = false

const verbs: Record<string, string> = {
  approve_coach: "approved",
  reject_coach: "rejected",
  suspend_coach: "suspended",
  reactivate_coach: "reactivated",
}

export default function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Activity log</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Everything admins have done. Entries can&apos;t be changed or removed.
        </p>
      </div>
      <Suspense
        fallback={
          <div
            className="h-96 animate-pulse rounded-xl bg-muted"
            aria-busy="true"
            aria-label="Loading activity"
          />
        }
      >
        <ActionList searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function ActionList({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireAdminPage()
  const page = pageNumber((await searchParams).page)

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("admin_list_actions", {
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  })
  if (error) throw new Error(error.message)

  if (data.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border px-6 py-16 text-center text-sm text-muted-foreground">
        Nothing yet. Approvals and suspensions will show up here.
      </p>
    )
  }

  return (
    <>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {data.map((entry) => (
          <li key={entry.id} className="px-4 py-3 text-sm">
            <p>
              <span className="font-medium">{entry.admin_name ?? "A former admin"}</span>{" "}
              {verbs[entry.action] ?? entry.action}{" "}
              <span className="font-medium">{entry.target_name ?? "a deleted account"}</span>
            </p>
            {entry.reason ? (
              <p className="mt-0.5 break-words text-muted-foreground">Reason: {entry.reason}</p>
            ) : null}
            <p className="mt-0.5 text-xs text-muted-foreground">{formatTime(entry.created_at)}</p>
          </li>
        ))}
      </ul>
      <Pager
        page={page}
        total={data[0].matches}
        href={(target) => `/activity?page=${target}`}
      />
    </>
  )
}

import { Suspense } from "react"

import { createClient } from "@formfit/shared/supabase/server"

import { EmptyList, List, ListLoading, PageTitle } from "@/components/page-parts"
import { Pager, pageNumber } from "@/components/pager"
import { requireAdminPage } from "@/lib/admin-session"
import { PAGE_SIZE, formatTime } from "@/lib/lists"

export const instant = false

type Entry = {
  action: string
  target_name: string | null
  from_coach_name: string | null
  to_coach_name: string | null
}

function describe(entry: Entry) {
  const target = (
    <span className="font-medium">{entry.target_name ?? "a deleted account"}</span>
  )
  switch (entry.action) {
    case "approve_coach":
      return <>approved {target}</>
    case "reject_coach":
      return <>rejected {target}</>
    case "suspend_coach":
      return <>suspended {target}</>
    case "reactivate_coach":
      return <>reactivated {target}</>
    case "move_client":
      return (
        <>
          moved {target} {entry.from_coach_name ? `from ${entry.from_coach_name} ` : ""}to{" "}
          {entry.to_coach_name ?? "a deleted account"}
        </>
      )
    case "cancel_invitation":
      return <>cancelled the invitation for {target}</>
    case "request_password_reset":
      return <>asked for a password reset for {target}</>
    // Nobody's name is left to show.
    case "delete_client":
      return <>deleted a client&apos;s account</>
    case "delete_coach":
      return <>deleted a coach&apos;s account</>
    case "hide_portfolio":
      return <>hid the portfolio of {target}</>
    case "show_portfolio":
      return <>showed the portfolio of {target} again</>
    case "feature_portfolio":
      return <>put {target} on the home page</>
    case "unfeature_portfolio":
      return <>took {target} off the home page</>
    default:
      return (
        <>
          {entry.action} {target}
        </>
      )
  }
}

export default function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  return (
    <div className="space-y-5">
      <PageTitle title="Activity log">
        Everything admins have done. Entries can&apos;t be changed or removed.
      </PageTitle>
      <Suspense fallback={<ListLoading label="Loading activity" />}>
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
    return <EmptyList>Nothing yet. What admins do will show up here.</EmptyList>
  }

  return (
    <>
      <List>
        {data.map((entry) => (
          <li key={entry.id} className="px-4 py-3 text-sm">
            <p>
              <span className="font-medium">{entry.admin_name ?? "A former admin"}</span>{" "}
              {describe(entry)}
            </p>
            {entry.reason ? (
              <p className="mt-0.5 break-words text-muted-foreground">Reason: {entry.reason}</p>
            ) : null}
            <p className="mt-0.5 text-xs text-muted-foreground">{formatTime(entry.created_at)}</p>
          </li>
        ))}
      </List>
      <Pager
        page={page}
        total={data[0].matches}
        href={(target) => `/activity?page=${target}`}
      />
    </>
  )
}

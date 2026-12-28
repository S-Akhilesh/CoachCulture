import { Suspense } from "react"

import { createClient } from "@formfit/shared/supabase/server"

import { CancelInvitationButton } from "@/components/cancel-invitation-button"
import { ListFilter, cleanSearch, listHref } from "@/components/list-filter"
import { EmptyList, List, ListLoading, PageTitle, PersonRow } from "@/components/page-parts"
import { Pager, pageNumber } from "@/components/pager"
import { requireAdminPage } from "@/lib/admin-session"
import { PAGE_SIZE, formatDay } from "@/lib/lists"

export const instant = false

type Search = { state?: string; q?: string; page?: string }

const STATES = [
  { value: "pending", label: "Pending" },
  { value: "expired", label: "Expired" },
]

export default function InvitationsPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <div className="space-y-5">
      <PageTitle title="Invitations">
        Clients who were invited by a coach and haven&apos;t joined yet.
      </PageTitle>
      <Suspense fallback={<ListLoading label="Loading invitations" />}>
        <InvitationList searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function InvitationList({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdminPage()
  const params = await searchParams
  const state = params.state === "expired" ? "expired" : "pending"
  const search = cleanSearch(params.q)
  const page = pageNumber(params.page)

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("admin_list_invitations", {
    p_expired: state === "expired",
    p_search: search,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  })
  if (error) throw new Error(error.message)

  return (
    <>
      <ListFilter
        path="/invitations"
        param="state"
        tabs={STATES}
        current={state}
        search={search}
        searchLabel="Search invitations"
        placeholder="Client or coach"
      />

      {data.length === 0 ? (
        <EmptyList>
          {search ? `No invitations here match “${search}”.` : `No ${state} invitations.`}
        </EmptyList>
      ) : (
        <List>
          {data.map((invitation) => {
            const name = invitation.full_name || invitation.email
            return (
              <PersonRow
                key={invitation.id}
                name={name}
                email={invitation.email}
                detail={`Invited by ${invitation.coach_name} on ${formatDay(invitation.created_at)} · ${
                  state === "expired" ? "Expired" : "Expires"
                } ${formatDay(invitation.expires_at)}`}
              >
                {state === "pending" ? (
                  <CancelInvitationButton invitation={{ id: invitation.id, name }} />
                ) : null}
              </PersonRow>
            )
          })}
        </List>
      )}

      <Pager
        page={page}
        total={data[0]?.matches ?? 0}
        href={(target) => listHref("/invitations", { state, q: search, page: target })}
      />
    </>
  )
}

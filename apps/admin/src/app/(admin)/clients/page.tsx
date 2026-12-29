import { Suspense } from "react"

import { createClient } from "@formfit/shared/supabase/server"

import { DeleteAccountButton } from "@/components/delete-account-button"
import { ListFilter, cleanSearch, listHref } from "@/components/list-filter"
import { MoveClientButton } from "@/components/move-client-button"
import { EmptyList, List, ListLoading, PageTitle, PersonRow } from "@/components/page-parts"
import { Pager, pageNumber } from "@/components/pager"
import { ResetPasswordButton } from "@/components/reset-password-button"
import { requireAdminPage } from "@/lib/admin-session"
import { PAGE_SIZE, formatDay } from "@/lib/lists"

export const instant = false

type Search = { state?: string; q?: string; page?: string }

const STATES = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "none", label: "No coach" },
]

export default function ClientsPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <div className="space-y-5">
      <PageTitle title="Clients">
        Find a client, see who coaches them, move them to another coach, or delete their account.
      </PageTitle>
      <Suspense fallback={<ListLoading label="Loading clients" />}>
        <ClientList searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function ClientList({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdminPage()
  const params = await searchParams
  const state = STATES.find((item) => item.value === params.state)?.value ?? "all"
  const search = cleanSearch(params.q)
  const page = pageNumber(params.page)

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("admin_list_clients", {
    p_state: state,
    p_search: search,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  })
  if (error) throw new Error(error.message)

  return (
    <>
      <ListFilter
        path="/clients"
        param="state"
        tabs={STATES}
        current={state}
        search={search}
        searchLabel="Search clients"
        placeholder="Client or coach"
      />

      {data.length === 0 ? (
        <EmptyList>{search ? `No clients here match “${search}”.` : "No clients here."}</EmptyList>
      ) : (
        <List>
          {data.map((client) => {
            const name = client.full_name || client.email
            return (
              <PersonRow
                key={client.id}
                name={name}
                email={client.email}
                detail={
                  <>
                    {client.coach_name
                      ? `${client.status === "inactive" ? "Inactive with" : "Coach:"} ${client.coach_name}`
                      : "No coach"}{" "}
                    · Joined {formatDay(client.joined_at)} ·{" "}
                    {client.last_active_at
                      ? `Last active ${formatDay(client.last_active_at)}`
                      : "Never signed in"}
                  </>
                }
              >
                <ResetPasswordButton user={{ id: client.id, name, email: client.email }} />
                <MoveClientButton
                  client={{
                    id: client.id,
                    name,
                    coachId: client.coach_id,
                    coachName: client.coach_name,
                  }}
                />
                <DeleteAccountButton
                  user={{ id: client.id, name, email: client.email, role: "client" }}
                />
              </PersonRow>
            )
          })}
        </List>
      )}

      <Pager
        page={page}
        total={data[0]?.matches ?? 0}
        href={(target) => listHref("/clients", { state, q: search, page: target })}
      />
    </>
  )
}

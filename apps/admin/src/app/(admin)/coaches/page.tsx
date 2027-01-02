import { Suspense } from "react"

import { heardFromLabel } from "@formfit/shared/heard-from"
import { createClient } from "@formfit/shared/supabase/server"
import { Badge } from "@formfit/ui/badge"

import { CoachActions } from "@/components/coach-actions"
import { DeleteAccountButton } from "@/components/delete-account-button"
import { ListFilter, cleanSearch, listHref } from "@/components/list-filter"
import { EmptyList, List, ListLoading, PageTitle, PersonRow } from "@/components/page-parts"
import { Pager, pageNumber } from "@/components/pager"
import { ResetPasswordButton } from "@/components/reset-password-button"
import { requireAdminPage } from "@/lib/admin-session"
import { COACH_TABS, PAGE_SIZE, countOf, formatDay } from "@/lib/lists"

export const instant = false

type Search = { status?: string; q?: string; page?: string }

export default function CoachesPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <div className="space-y-5">
      <PageTitle title="Coaches">
        Approve new coaches, suspend or reactivate existing ones, or delete an account.
      </PageTitle>
      <Suspense fallback={<ListLoading label="Loading coaches" />}>
        <CoachList searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function CoachList({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdminPage()
  const params = await searchParams
  const tab = COACH_TABS.find((item) => item.value === params.status) ?? COACH_TABS[0]
  const { status, signedIn } = tab
  const unfinished = signedIn === false
  const search = cleanSearch(params.q)
  const page = pageNumber(params.page)

  const supabase = await createClient()
  const [counts, coaches] = await Promise.all([
    supabase.rpc("admin_count_coaches"),
    supabase.rpc("admin_list_coaches", {
      p_status: status,
      p_signed_in: signedIn,
      p_search: search,
      p_limit: PAGE_SIZE,
      p_offset: (page - 1) * PAGE_SIZE,
    }),
  ])
  if (counts.error) throw new Error(counts.error.message)
  if (coaches.error) throw new Error(coaches.error.message)

  return (
    <>
      <ListFilter
        path="/coaches"
        param="status"
        tabs={COACH_TABS.map(({ value, label, status, signedIn }) => {
          const row = counts.data.find((count) => count.status === status)
          const never = row?.never_signed_in ?? 0
          const total = row?.total ?? 0
          return {
            value,
            label,
            count: signedIn === undefined ? total : signedIn ? total - never : never,
          }
        })}
        current={tab.value}
        search={search}
        searchLabel="Search coaches"
        placeholder="Name or email"
      />

      {unfinished ? (
        <p className="text-sm text-muted-foreground">
          These people signed up but never signed in. Many are bots using someone else&apos;s email.
          Anyone real moves to Waiting when they sign in.
        </p>
      ) : null}

      {coaches.data.length === 0 ? (
        <EmptyList>
          {search
            ? `No coaches here match “${search}”.`
            : tab.value === "pending"
              ? "No coaches are waiting for approval."
              : "No coaches here."}
        </EmptyList>
      ) : (
        <List>
          {coaches.data.map((coach) => {
            const name = coach.full_name || coach.email
            return (
              <PersonRow
                key={coach.id}
                name={name}
                email={coach.email}
                badge={
                  coach.email_confirmed ? null : (
                    <Badge className="bg-amber-50 text-amber-800">Email not confirmed</Badge>
                  )
                }
                detail={
                  <>
                    Joined {formatDay(coach.joined_at)} ·{" "}
                    {coach.last_sign_in_at
                      ? `Last sign-in ${formatDay(coach.last_sign_in_at)}`
                      : "Never signed in"}
                    {status === "pending" || status === "rejected"
                      ? null
                      : ` · ${countOf(coach.active_clients, "active client")} · ${countOf(coach.plans, "plan")}`}
                    {coach.heard_from ? (
                      <span className="mt-0.5 block break-words">
                        Heard about us: {heardFromLabel(coach.heard_from, coach.heard_from_detail)}
                      </span>
                    ) : null}
                  </>
                }
              >
                {unfinished ? null : (
                  <>
                    <ResetPasswordButton user={{ id: coach.id, name, email: coach.email }} />
                    <CoachActions coach={{ id: coach.id, name, status: coach.status }} />
                  </>
                )}
                <DeleteAccountButton
                  user={{ id: coach.id, name, email: coach.email, role: "coach" }}
                />
              </PersonRow>
            )
          })}
        </List>
      )}

      <Pager
        page={page}
        total={coaches.data[0]?.matches ?? 0}
        href={(target) => listHref("/coaches", { status: tab.value, q: search, page: target })}
      />
    </>
  )
}

import { Suspense } from "react"

import { createClient } from "@formfit/shared/supabase/server"
import { Badge } from "@formfit/ui/badge"

import { ListFilter, cleanSearch, listHref } from "@/components/list-filter"
import { EmptyList, List, ListLoading, PageTitle, PersonRow } from "@/components/page-parts"
import { Pager, pageNumber } from "@/components/pager"
import { PortfolioFeatureButton } from "@/components/portfolio-feature-button"
import { PortfolioVisibilityButton } from "@/components/portfolio-visibility-button"
import { requireAdminPage } from "@/lib/admin-session"
import { PAGE_SIZE, formatDay } from "@/lib/lists"

export const instant = false

type Search = { state?: string; q?: string; page?: string }

const STATES = [
  { value: "live", label: "Live" },
  { value: "hidden", label: "Hidden" },
  { value: "draft", label: "Not published" },
]

export default function PortfoliosPage({ searchParams }: { searchParams: Promise<Search> }) {
  return (
    <div className="space-y-5">
      <PageTitle title="Portfolios">
        Coaches&apos; public pages. Choose who the home page shows, or hide a page that
        shouldn&apos;t be up.
      </PageTitle>
      <Suspense fallback={<ListLoading label="Loading portfolios" />}>
        <PortfolioList searchParams={searchParams} />
      </Suspense>
    </div>
  )
}

async function PortfolioList({ searchParams }: { searchParams: Promise<Search> }) {
  await requireAdminPage()
  const params = await searchParams
  const state = STATES.find((item) => item.value === params.state)?.value ?? "live"
  const search = cleanSearch(params.q)
  const page = pageNumber(params.page)
  const siteUrl =
    process.env.NEXT_PUBLIC_LANDING_APP_URL?.replace(/\/$/, "") || "http://localhost:3002"

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("admin_list_portfolios", {
    p_state: state,
    p_search: search,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  })
  if (error) throw new Error(error.message)

  return (
    <>
      <ListFilter
        path="/portfolios"
        param="state"
        tabs={STATES}
        current={state}
        search={search}
        searchLabel="Search portfolios"
        placeholder="Name or username"
      />

      {data.length === 0 ? (
        <EmptyList>
          {search ? `No portfolios here match “${search}”.` : "No portfolios here."}
        </EmptyList>
      ) : (
        <List>
          {data.map((portfolio) => (
            <PersonRow
              key={portfolio.coach_id}
              name={portfolio.name}
              email={portfolio.email}
              badge={
                state === "live" && portfolio.featured ? <Badge>On home page</Badge> : undefined
              }
              detail={
                <>
                  {state === "live" ? (
                    <a
                      href={`${siteUrl}/${portfolio.username}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-primary hover:underline"
                    >
                      /{portfolio.username}
                    </a>
                  ) : (
                    `/${portfolio.username}`
                  )}{" "}
                  · Updated {formatDay(portfolio.updated_at)}
                </>
              }
            >
              {state === "live" ? (
                <PortfolioFeatureButton
                  portfolio={{ coachId: portfolio.coach_id, name: portfolio.name }}
                  featured={portfolio.featured}
                />
              ) : null}
              <PortfolioVisibilityButton
                portfolio={{ coachId: portfolio.coach_id, name: portfolio.name }}
                hidden={state === "hidden"}
              />
            </PersonRow>
          ))}
        </List>
      )}

      <Pager
        page={page}
        total={data[0]?.matches ?? 0}
        href={(target) => listHref("/portfolios", { state, q: search, page: target })}
      />
    </>
  )
}

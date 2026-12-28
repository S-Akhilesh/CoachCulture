import { Suspense } from "react"

import {
  type PortfolioContent,
  suggestUsername,
} from "@formfit/shared/portfolio"
import { getAuthenticatedProfile } from "@formfit/shared/supabase/auth"
import { createClient } from "@formfit/shared/supabase/server"

import { PortfolioEditor } from "@/components/portfolio/portfolio-editor"
import { getLandingUrl } from "@/lib/app-urls"
import { getPageCoachId } from "@/lib/coach-session"

export const instant = false

export default function PortfolioPage() {
  return (
    <Suspense
      fallback={
        <div
          className="mx-auto h-[600px] w-full max-w-3xl animate-pulse rounded-xl bg-muted"
          aria-busy="true"
          aria-label="Loading your portfolio"
        />
      }
    >
      <PortfolioData />
    </Suspense>
  )
}

async function PortfolioData() {
  await getPageCoachId()
  const supabase = await createClient()
  const [session, { data, error }] = await Promise.all([
    getAuthenticatedProfile(),
    supabase.rpc("get_own_portfolio"),
  ])
  if (error) throw new Error(error.message)

  const saved = data as (PortfolioContent & { isPublished: boolean; isHidden: boolean }) | null
  const name = session?.profile.full_name.trim() ?? ""

  return (
    <PortfolioEditor
      saved={saved}
      suggestion={{ name, username: suggestUsername(name) }}
      siteUrl={getLandingUrl()}
      supabaseUrl={process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}
    />
  )
}

import { cache } from "react"
import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"

import { type PublicPortfolio, USERNAME_RE } from "@formfit/shared/portfolio"
import { PortfolioPage } from "@formfit/ui/portfolio-page"

import { getCoachAppUrl } from "@/lib/app-urls"

// Opened from links elsewhere, so there is no in-site navigation to keep instant.
export const instant = false

type Props = { params: Promise<{ username: string }> }

const loadPortfolio = cache(async (requested: string): Promise<PublicPortfolio | null> => {
  const username = requested.toLowerCase()
  if (!USERNAME_RE.test(username)) return null

  // Never stored: a page a coach or admin takes down is gone right away.
  const response = await fetch(`${getCoachAppUrl()}/api/portfolio/${username}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Loading a portfolio failed with ${response.status}`)
  return response.json()
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const portfolio = await loadPortfolio((await params).username)
  if (!portfolio) return { title: "Page not found", robots: { index: false } }

  const title = portfolio.name
  const description = portfolio.headline || portfolio.bio.slice(0, 160)
  const images = portfolio.photo ? [{ url: portfolio.photo, alt: portfolio.name }] : []
  return {
    title,
    description,
    alternates: { canonical: `/${portfolio.username}` },
    openGraph: {
      type: "profile",
      siteName: "CoachCulture",
      url: `/${portfolio.username}`,
      title,
      description,
      images,
    },
    twitter: { card: "summary", title, description, images },
  }
}

export default async function CoachPage({ params }: Props) {
  const { username } = await params
  const portfolio = await loadPortfolio(username)
  if (!portfolio) notFound()
  // An old name, or capitals in the address.
  if (portfolio.username !== username) redirect(`/${portfolio.username}`)

  return <PortfolioPage portfolio={portfolio} homeUrl="/" />
}

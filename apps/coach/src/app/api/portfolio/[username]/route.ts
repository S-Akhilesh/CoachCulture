import { reportError } from "@formfit/shared/monitoring/server"
import {
  type PortfolioContent,
  USERNAME_RE,
  withPictureUrls,
} from "@formfit/shared/portfolio"
import { getSupabasePublicConfig } from "@formfit/shared/supabase/env"
import { createClient } from "@formfit/shared/supabase/server"

// The landing site, which has no database access, reads public pages here.
// Public on purpose: it returns only what the page itself shows.
const HEADERS = { "Cache-Control": "no-store" }

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ username: string }> }
) {
  const username = (await params).username.toLowerCase()
  if (!USERNAME_RE.test(username)) return notFound()

  const supabase = await createClient()
  const { data, error } = await supabase.rpc("get_public_portfolio", { p_username: username })
  if (error) {
    reportError("load public portfolio", error)
    return Response.json({ error: "Couldn't load this page." }, { status: 500, headers: HEADERS })
  }
  if (!data) return notFound()

  const { url } = getSupabasePublicConfig()
  return Response.json(withPictureUrls(data as unknown as PortfolioContent, url), {
    headers: HEADERS,
  })
}

const notFound = () =>
  Response.json({ error: "Not found." }, { status: 404, headers: HEADERS })

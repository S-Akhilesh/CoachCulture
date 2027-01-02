import { reportError } from "@formfit/shared/monitoring/server"
import { type FeaturedCoach, portfolioPictureUrl } from "@formfit/shared/portfolio"
import { getSupabasePublicConfig } from "@formfit/shared/supabase/env"
import { createClient } from "@formfit/shared/supabase/server"

// The coaches an admin chose for the landing site's home page. Public on
// purpose, like the pages themselves.
const HEADERS = { "Cache-Control": "no-store" }

export async function GET() {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc("get_featured_portfolios")
  if (error) {
    reportError("load featured coaches", error)
    return Response.json({ error: "Couldn't load coaches." }, { status: 500, headers: HEADERS })
  }

  const { url } = getSupabasePublicConfig()
  const coaches = (data as unknown as FeaturedCoach[]).map((coach) => ({
    ...coach,
    photo: coach.photo && portfolioPictureUrl(coach.photo, url),
  }))
  return Response.json(coaches, { headers: HEADERS })
}

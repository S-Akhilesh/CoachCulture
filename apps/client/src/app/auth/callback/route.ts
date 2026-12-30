import { NextResponse } from "next/server"

import {
  CLIENT_AUTH_REDIRECTS,
  safeAuthRedirectPath,
} from "@formfit/shared/supabase/safe-redirect"
import { createClient } from "@formfit/shared/supabase/server"

import { finishGoogleSignIn, cancelGoogleSignIn } from "@/lib/google-sign-in"

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get("code")
  // The links we email always say where to go next. Google's way back doesn't.
  const fromGoogle = !searchParams.has("next")
  const next = safeAuthRedirectPath(
    searchParams.get("next"),
    CLIENT_AUTH_REDIRECTS,
    "/login"
  )
  const errorDescription = searchParams.get("error_description")
  const errorCode = searchParams.get("error")

  if (errorCode || errorDescription) {
    if (fromGoogle) {
      return NextResponse.redirect(`${origin}${await cancelGoogleSignIn()}`)
    }
    const params = new URLSearchParams({ error: "session" })
    if (errorDescription?.toLowerCase().includes("expired")) {
      params.set("error", "link_expired")
    }
    return NextResponse.redirect(`${origin}/login?${params.toString()}`)
  }

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      if (fromGoogle) {
        return NextResponse.redirect(`${origin}${await finishGoogleSignIn(data.user)}`)
      }
      return NextResponse.redirect(`${origin}${next}`)
    }

    if (fromGoogle) {
      return NextResponse.redirect(`${origin}${await cancelGoogleSignIn()}`)
    }
    const params = new URLSearchParams({ error: "session" })
    if (error.message.toLowerCase().includes("expired")) {
      params.set("error", "link_expired")
    }
    return NextResponse.redirect(`${origin}/login?${params.toString()}`)
  }

  return NextResponse.redirect(`${origin}/login?error=session`)
}

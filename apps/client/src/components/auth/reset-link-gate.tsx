"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"

import { readResetLink } from "@formfit/shared/supabase/reset-link"

import { openResetLink } from "@/lib/auth-actions"

/**
 * Shows the password form for the right account. A link sent by an admin holds
 * its own session, which must win over whoever is signed in on this browser:
 * otherwise the new password would go to their account.
 */
export function ResetLinkGate({
  email: signedInEmail,
  children,
}: {
  email: string | null
  children: React.ReactNode
}) {
  const router = useRouter()
  const started = useRef(false)
  const [email, setEmail] = useState<string | null>(null)

  useEffect(() => {
    if (started.current) return
    started.current = true

    async function open() {
      const link = readResetLink(window.location.hash)
      if (link.kind === "none") return signedInEmail

      // Keep the session out of the address bar and the browser's history.
      window.history.replaceState(null, "", window.location.pathname)
      if (link.kind === "expired") return null
      return openResetLink(link.accessToken, link.refreshToken).catch(() => null)
    }

    open().then((opened) => {
      if (opened) setEmail(opened)
      else router.replace("/login?error=link_expired")
    })
  }, [router, signedInEmail])

  if (!email) {
    return (
      <p role="status" className="py-6 text-center text-sm text-muted-foreground">
        Opening your link…
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        For <span className="font-medium break-all text-foreground">{email}</span>
      </p>
      {children}
    </div>
  )
}

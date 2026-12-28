import { Suspense } from "react"
import { redirect } from "next/navigation"

import { getInitials } from "@formfit/shared/clients-data"
import { getAuthenticatedProfile, isApprovedCoach } from "@formfit/shared/supabase/auth"

import { DashboardShell } from "@/components/dashboard/dashboard-shell"

export const instant = false

function ShellFallback() {
  return <div className="min-h-svh bg-muted/40" />
}

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getAuthenticatedProfile()

  if (!session) {
    redirect("/login")
  }

  if (session.profile.role !== "coach") {
    redirect("/login?error=coach_required")
  }

  if (!isApprovedCoach(session)) {
    redirect("/approval")
  }

  const email = session.profile.email || session.user.email || ""
  const name = session.profile.full_name.trim() || email || "Coach"

  return (
    <Suspense fallback={<ShellFallback />}>
      <DashboardShell
        coach={{
          name,
          firstName: name.includes("@") ? name : name.split(" ")[0],
          email,
          initials: getInitials(name.includes("@") ? name.split("@")[0] : name) || "C",
        }}
      >
        {children}
      </DashboardShell>
    </Suspense>
  )
}

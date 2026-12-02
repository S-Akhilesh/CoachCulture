import { Suspense } from "react"

import { listCoachClients, listPendingInvitations } from "@formfit/shared/coach/clients"
import { requireCoachProfile } from "@formfit/shared/supabase/auth"

import { ClientsView } from "@/components/clients/clients-view"

// Reads the coach session, so it renders per request (see app/(app)/layout.tsx).
export const instant = false

export default function ClientsPage() {
  return (
    <Suspense fallback={<ClientsSkeleton />}>
      <ClientsData />
    </Suspense>
  )
}

async function ClientsData() {
  const coach = await requireCoachProfile()
  const [clients, invitations] = await Promise.all([
    listCoachClients(coach.user.id),
    listPendingInvitations(coach.user.id),
  ])

  return <ClientsView clients={clients} invitations={invitations} />
}

function ClientsSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-7xl flex-col gap-6"
      aria-busy="true"
      aria-label="Loading clients"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((key) => (
          <div key={key} className="h-[108px] animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-xl bg-muted" />
    </div>
  )
}

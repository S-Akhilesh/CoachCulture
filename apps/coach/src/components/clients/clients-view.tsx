"use client"

import { useMemo, useState } from "react"
import { MailPlus } from "lucide-react"

import { ClientDetailSheet } from "@/components/clients/client-detail-sheet"
import { ClientDetailsDialog } from "@/components/clients/client-details-dialog"
import { InviteClientDialog } from "@/components/clients/invite-client-dialog"
import { PendingInvitations } from "@/components/clients/pending-invitations"
import {
  ClientsTable,
  type StatusFilter,
} from "@/components/clients/clients-table"
import { ClientsSummary } from "@/components/clients/clients-summary"
import { usePageHeaderActions } from "@/components/dashboard/page-header-context"
import { Button } from "@formfit/ui/button"
import type { Client, PendingInvitation } from "@formfit/shared/clients-data"

type ClientsViewProps = {
  clients: Client[]
  invitations: PendingInvitation[]
}

export function ClientsView({ clients, invitations }: ClientsViewProps) {
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [inviteOpen, setInviteOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [viewingId, setViewingId] = useState<string | null>(null)

  // Look up by id so the sheet/dialog always show the latest server data after a save.
  const editingClient = clients.find((client) => client.id === editingId) ?? null
  const viewingClient = clients.find((client) => client.id === viewingId) ?? null

  const headerActions = useMemo(
    () => (
      <Button className="h-9" onClick={() => setInviteOpen(true)}>
        <MailPlus className="size-4" />
        Invite Client
      </Button>
    ),
    []
  )

  usePageHeaderActions(headerActions)

  const filteredClients = useMemo(() => {
    const query = search.trim().toLowerCase()

    return clients.filter((client) => {
      const matchesStatus =
        statusFilter === "all" ? true : client.status === statusFilter
      const matchesSearch =
        query.length === 0 ||
        client.fullName.toLowerCase().includes(query) ||
        client.email.toLowerCase().includes(query)

      return matchesStatus && matchesSearch
    })
  }, [clients, search, statusFilter])

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <ClientsSummary clients={clients} />

      <PendingInvitations invitations={invitations} />

      <ClientsTable
        clients={filteredClients}
        rosterEmpty={clients.length === 0}
        onInvite={() => setInviteOpen(true)}
        search={search}
        statusFilter={statusFilter}
        onSearchChange={setSearch}
        onStatusFilterChange={setStatusFilter}
        onView={(client) => setViewingId(client.id)}
        onEdit={(client) => setEditingId(client.id)}
      />

      <ClientDetailsDialog
        open={editingClient !== null}
        onOpenChange={(open) => {
          if (!open) setEditingId(null)
        }}
        client={editingClient}
      />

      <InviteClientDialog open={inviteOpen} onOpenChange={setInviteOpen} />

      <ClientDetailSheet
        client={viewingClient}
        open={viewingClient !== null}
        onOpenChange={(open) => {
          if (!open) setViewingId(null)
        }}
        onEdit={(client) => {
          setViewingId(null)
          setEditingId(client.id)
        }}
      />
    </div>
  )
}

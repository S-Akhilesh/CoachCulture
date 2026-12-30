"use client"

import { useState } from "react"

import { Header } from "@/components/dashboard/header"
import {
  type CoachIdentity,
  PageHeaderProvider,
} from "@/components/dashboard/page-header-context"
import { Sidebar } from "@/components/dashboard/sidebar"

type DashboardShellProps = {
  coach: CoachIdentity
  children: React.ReactNode
}

export function DashboardShell({ coach, children }: DashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <PageHeaderProvider coach={coach}>
      <div className="flex h-svh overflow-hidden bg-muted/40 pb-[env(safe-area-inset-bottom)]">
        <Sidebar open={sidebarOpen} onNavigate={() => setSidebarOpen(false)} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <Header onMenuClick={() => setSidebarOpen(true)} />
          <main className="relative min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </main>
        </div>
      </div>
    </PageHeaderProvider>
  )
}

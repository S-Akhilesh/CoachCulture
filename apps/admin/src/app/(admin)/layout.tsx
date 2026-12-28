import { LogoMark } from "@formfit/ui/logo-mark"

import { AdminNav } from "@/components/admin-nav"
import { SignOutButton } from "@/components/sign-out-button"
import { requireAdminPage } from "@/lib/admin-session"

export const instant = false

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { email } = await requireAdminPage()

  return (
    <div className="min-h-svh bg-muted/40">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <LogoMark />
            <div className="leading-tight">
              <p className="text-base font-semibold tracking-tight">CoachCulture</p>
              <p className="text-xs text-muted-foreground">Admin</p>
            </div>
          </div>
          <div className="order-last w-full sm:order-none sm:w-auto">
            <AdminNav />
          </div>
          <div className="ml-auto flex min-w-0 items-center gap-2">
            <span className="hidden truncate text-sm text-muted-foreground md:block">{email}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  )
}

import { LogoMark } from "@formfit/ui/logo-mark"

export function SignInShell({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <LogoMark className="mb-3 size-14" />
          <p className="text-sm font-medium tracking-wide text-primary">CoachCulture Admin</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">{description}</p>
        </div>
        <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-sm">{children}</div>
      </div>
    </main>
  )
}

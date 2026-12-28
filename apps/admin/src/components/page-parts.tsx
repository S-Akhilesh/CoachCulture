export function PageTitle({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </div>
  )
}

export function ListLoading({ label }: { label: string }) {
  return (
    <div
      className="h-96 animate-pulse rounded-xl bg-muted"
      role="status"
      aria-busy="true"
      aria-label={label}
    />
  )
}

export function EmptyList({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-border px-6 py-16 text-center text-sm text-muted-foreground">
      {children}
    </p>
  )
}

export function List({ children }: { children: React.ReactNode }) {
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">{children}</ul>
  )
}

/** A person: name and email on the left, buttons on the right. */
export function PersonRow({
  name,
  email,
  badge,
  detail,
  children,
}: {
  name: string
  email: string
  badge?: React.ReactNode
  detail: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <li className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          <span className="truncate">{name}</span>
          {badge}
        </p>
        <p className="truncate text-sm text-muted-foreground">{email}</p>
        <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
      </div>
      {children ? <div className="flex shrink-0 flex-wrap gap-2">{children}</div> : null}
    </li>
  )
}

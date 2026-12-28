import Link from "next/link"
import { cn } from "cn"

import { Button } from "@formfit/ui/button"
import { Input } from "@formfit/ui/input"

/** Tabs and a search box above a list. The address holds both. */
export function ListFilter({
  path,
  param,
  tabs,
  current,
  search,
  searchLabel,
  placeholder,
}: {
  path: string
  param: string
  tabs: { value: string; label: string; count?: number }[]
  current: string
  search: string
  searchLabel: string
  placeholder: string
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <nav aria-label="Filter" className="flex flex-wrap gap-1">
        {tabs.map((tab) => (
          <Link
            key={tab.value}
            href={listHref(path, { [param]: tab.value, q: search })}
            aria-current={tab.value === current ? "page" : undefined}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium",
              tab.value === current
                ? "bg-background text-foreground shadow-sm ring-1 ring-border"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
            {tab.count === undefined ? null : (
              <>
                {" "}
                <span className="text-muted-foreground tabular-nums">{tab.count}</span>
              </>
            )}
          </Link>
        ))}
      </nav>
      <form action={path} className="flex gap-2">
        <input type="hidden" name={param} value={current} />
        <Input
          key={search}
          name="q"
          type="search"
          defaultValue={search}
          placeholder={placeholder}
          aria-label={searchLabel}
          className="h-9 bg-background sm:w-56"
        />
        <Button type="submit" variant="outline" className="h-9">
          Search
        </Button>
      </form>
    </div>
  )
}

export function listHref(path: string, params: Record<string, string | number>) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value && !(key === "page" && value === 1)) query.set(key, String(value))
  }
  return `${path}?${query}`
}

export const cleanSearch = (value?: string) => String(value ?? "").trim().slice(0, 100)

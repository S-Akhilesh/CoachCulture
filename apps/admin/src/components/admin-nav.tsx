"use client"

import { useEffect, useRef } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "cn"

const links = [
  { href: "/", label: "Overview" },
  { href: "/coaches", label: "Coaches" },
  { href: "/clients", label: "Clients" },
  { href: "/portfolios", label: "Portfolios" },
  { href: "/invitations", label: "Invitations" },
  { href: "/activity", label: "Activity log" },
]

export function AdminNav() {
  const pathname = usePathname()
  const nav = useRef<HTMLElement>(null)

  // On a phone the links scroll sideways, so bring the current one into view.
  useEffect(() => {
    nav.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView({ block: "nearest", inline: "center" })
  }, [pathname])

  return (
    <nav ref={nav} className="-mx-1 flex gap-1 overflow-x-auto px-1">
      {links.map((link) => {
        const active = pathname === link.href
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
              active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"
            )}
          >
            {link.label}
          </Link>
        )
      })}
    </nav>
  )
}

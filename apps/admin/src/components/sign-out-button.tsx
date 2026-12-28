"use client"

import { useTransition } from "react"

import { Button } from "@formfit/ui/button"

import { signOut } from "@/lib/auth-actions"

export function SignOutButton({ label = "Sign out" }: { label?: string }) {
  const [pending, startTransition] = useTransition()

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="text-muted-foreground"
      disabled={pending}
      onClick={() => startTransition(() => signOut())}
    >
      {pending ? "Signing out…" : label}
    </Button>
  )
}

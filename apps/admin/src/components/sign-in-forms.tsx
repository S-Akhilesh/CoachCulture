"use client"

import { useActionState } from "react"

import { Button } from "@formfit/ui/button"
import { Input } from "@formfit/ui/input"
import { Label } from "@formfit/ui/label"

import { type SetupState, signIn, startSetup, verifyCode } from "@/lib/auth-actions"

function FormError({ children }: { children?: string }) {
  if (!children) return null
  return (
    <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {children}
    </p>
  )
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(signIn, {})

  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required className="h-10" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="h-10"
        />
      </div>
      <FormError>{state.error}</FormError>
      <Button type="submit" className="h-10 w-full" disabled={pending}>
        {pending ? "Please wait…" : "Continue"}
      </Button>
    </form>
  )
}

export function CodeForm() {
  const [state, action, pending] = useActionState(verifyCode, {})

  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="code">6-digit code</Label>
        <Input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          required
          className="h-10 text-center text-lg tracking-[0.3em]"
        />
      </div>
      <FormError>{state.error}</FormError>
      <Button type="submit" className="h-10 w-full" disabled={pending}>
        {pending ? "Checking…" : "Sign in"}
      </Button>
    </form>
  )
}

export function SetupForm() {
  const [state, action, pending] = useActionState<SetupState>(startSetup, {})

  if (!state.setup) {
    return (
      <form action={action} className="space-y-4">
        <p className="text-sm text-muted-foreground">
          You need an authenticator app on your phone, such as Google Authenticator, Microsoft
          Authenticator or 1Password.
        </p>
        <FormError>{state.error}</FormError>
        <Button type="submit" className="h-10 w-full" disabled={pending}>
          {pending ? "Please wait…" : "Set up authenticator app"}
        </Button>
      </form>
    )
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3 text-center">
        <p className="text-sm">Scan this with your authenticator app, then enter the code it shows.</p>
        {/* A data: address made for this setup, so there is nothing for next/image to optimize. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={state.setup.qrCode}
          alt="QR code for your authenticator app"
          width={192}
          height={192}
          className="mx-auto rounded-lg border border-border bg-white p-2"
        />
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer">Can&apos;t scan it?</summary>
          <p className="mt-2">Enter this key in the app instead:</p>
          <code className="mt-1 block font-mono break-all text-foreground">
            {state.setup.secret}
          </code>
        </details>
      </div>
      <CodeForm />
    </div>
  )
}

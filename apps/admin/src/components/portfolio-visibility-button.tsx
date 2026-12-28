"use client"

import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@formfit/ui/button"

import { ConfirmDialog } from "@/components/confirm-dialog"
import { setPortfolioHidden } from "@/lib/actions"

export function PortfolioVisibilityButton({
  portfolio,
  hidden,
}: {
  portfolio: { coachId: string; name: string }
  hidden: boolean
}) {
  const [open, setOpen] = useState(false)
  const label = hidden ? "Show again" : "Hide"

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        aria-label={`${label}: ${portfolio.name}`}
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={hidden ? `Show ${portfolio.name}'s page again?` : `Hide ${portfolio.name}'s page?`}
        description={
          hidden
            ? "If they have it published, visitors can see it right away."
            : "Visitors can't open it, and the coach can't bring it back. They can still edit it and use the rest of the app."
        }
        confirmLabel={hidden ? "Show page" : "Hide page"}
        destructive={!hidden}
        askReason={!hidden}
        onConfirm={(reason) => setPortfolioHidden(portfolio.coachId, !hidden, reason)}
        onDone={() => toast.success(`${portfolio.name}'s page is ${hidden ? "visible" : "hidden"}`)}
      />
    </>
  )
}

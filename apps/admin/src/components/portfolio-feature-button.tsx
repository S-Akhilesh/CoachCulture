"use client"

import { useId, useState } from "react"
import { toast } from "sonner"

import { Button } from "@formfit/ui/button"
import { Checkbox } from "@formfit/ui/checkbox"
import { Label } from "@formfit/ui/label"

import { ConfirmDialog } from "@/components/confirm-dialog"
import { setPortfolioFeatured } from "@/lib/actions"

/** Puts a coach on the landing site's home page, or takes them off. */
export function PortfolioFeatureButton({
  portfolio,
  featured,
}: {
  portfolio: { coachId: string; name: string }
  featured: boolean
}) {
  const agreedId = useId()
  const [open, setOpen] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const label = featured ? "Take off home page" : "Show on home page"

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        aria-label={`${label}: ${portfolio.name}`}
        onClick={() => {
          setAgreed(false)
          setOpen(true)
        }}
      >
        {label}
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={
          featured
            ? `Take ${portfolio.name} off the home page?`
            : `Show ${portfolio.name} on the home page?`
        }
        description={
          featured
            ? "Their own page stays up."
            : "Visitors to the CoachCulture home page will see their photo, name, headline, city, experience and specialities, with a link to their page."
        }
        confirmLabel={featured ? "Take off" : "Show coach"}
        disabled={!featured && !agreed}
        onConfirm={() => setPortfolioFeatured(portfolio.coachId, !featured)}
        onDone={() =>
          toast.success(`${portfolio.name} is ${featured ? "off" : "on"} the home page`)
        }
      >
        {featured ? null : (
          <div className="flex items-start gap-3">
            <Checkbox
              id={agreedId}
              checked={agreed}
              onCheckedChange={(checked) => setAgreed(checked === true)}
              className="mt-0.5"
            />
            <Label htmlFor={agreedId} className="block leading-snug font-normal">
              The coach said yes to this. Our terms promise we ask first.
            </Label>
          </div>
        )}
      </ConfirmDialog>
    </>
  )
}

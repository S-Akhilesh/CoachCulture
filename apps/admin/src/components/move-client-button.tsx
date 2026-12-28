"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Button } from "@formfit/ui/button"
import { Input } from "@formfit/ui/input"
import { Label } from "@formfit/ui/label"

import { ConfirmDialog } from "@/components/confirm-dialog"
import { type CoachOption, findCoaches, moveClient } from "@/lib/actions"

export function MoveClientButton({
  client,
}: {
  client: { id: string; name: string; coachId: string | null; coachName: string | null }
}) {
  const [open, setOpen] = useState(false)
  const [coach, setCoach] = useState<CoachOption | null>(null)
  const label = client.coachId ? "Move" : "Give a coach"

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        aria-label={`${label}: ${client.name}`}
        onClick={() => {
          setCoach(null)
          setOpen(true)
        }}
      >
        {label}
      </Button>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={client.coachId ? `Move ${client.name} to another coach?` : `Choose a coach for ${client.name}`}
        description={
          client.coachId
            ? `They keep their history and progress, and the new coach can see their progress. Their current plans stop. ${client.coachName} loses access to them, and ${client.coachName}'s private notes about them are deleted for good.`
            : "The coach will be able to see their progress and give them plans."
        }
        confirmLabel={client.coachId ? "Move client" : "Give coach"}
        destructive={Boolean(client.coachId)}
        askReason
        disabled={!coach}
        onConfirm={(reason) => moveClient(client.id, coach?.id ?? "", reason)}
        onDone={() => toast.success(`${client.name} is now with ${coach?.name}`)}
      >
        <CoachPicker except={client.coachId} value={coach} onChange={setCoach} />
      </ConfirmDialog>
    </>
  )
}

function CoachPicker({
  except,
  value,
  onChange,
}: {
  except: string | null
  value: CoachOption | null
  onChange: (coach: CoachOption | null) => void
}) {
  const [search, setSearch] = useState("")
  const [found, setFound] = useState<CoachOption[] | null | "loading">("loading")

  useEffect(() => {
    let current = true
    const timer = setTimeout(
      () => {
        findCoaches(search)
          .catch(() => null)
          .then((coaches) => current && setFound(coaches))
      },
      search ? 250 : 0
    )
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [search])

  const options = Array.isArray(found) ? found.filter((coach) => coach.id !== except) : []

  return (
    <fieldset className="space-y-1.5">
      <Label htmlFor="coach-search">New coach</Label>
      <Input
        id="coach-search"
        type="search"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value)
          onChange(null)
        }}
        onKeyDown={(event) => {
          // Searching shouldn't submit the form.
          if (event.key === "Enter") event.preventDefault()
        }}
        placeholder="Name or email"
        autoComplete="off"
      />
      <div className="max-h-44 overflow-y-auto rounded-lg border border-border">
        {options.map((coach) => (
          <label
            key={coach.id}
            className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-muted"
          >
            <input
              type="radio"
              name="coach"
              className="accent-primary"
              checked={value?.id === coach.id}
              onChange={() => onChange(coach)}
            />
            <span className="min-w-0">
              <span className="block truncate font-medium">{coach.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{coach.email}</span>
            </span>
          </label>
        ))}
        {options.length === 0 ? (
          <p className="px-3 py-4 text-center text-sm text-muted-foreground">
            {found === "loading"
              ? "Loading coaches…"
              : found === null
                ? "Couldn't load coaches. Try again."
                : "No other active coaches found."}
          </p>
        ) : null}
      </div>
    </fieldset>
  )
}

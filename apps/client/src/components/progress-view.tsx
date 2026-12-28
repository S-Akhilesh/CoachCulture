"use client"

import { useState, useTransition } from "react"
import { LineChart, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { usePortal } from "@/components/portal-context"
import type { LogActionResult } from "@/lib/log-action-utils"
import { deleteProgressEntry, saveProgressEntries } from "@/lib/progress-actions"
import { useToday } from "@/lib/use-today"
import { Button } from "@formfit/ui/button"
import { Input } from "@formfit/ui/input"
import { Label } from "@formfit/ui/label"
import { Textarea } from "@formfit/ui/textarea"
import { WeightChart } from "@formfit/ui/weight-chart"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@formfit/ui/card"
import {
  createEmptyProgressFormValues,
  createProgressEntry,
  formatSessionDate,
  getLatestProgressEntry,
  getWeightPoints,
  getWeightTrend,
  validateProgressEntry,
  type ProgressEntry,
  type ProgressFormValues,
} from "@formfit/shared/portal-data"

const OFFLINE: LogActionResult = {
  ok: false,
  error: "Couldn't save. Check your connection and try again.",
}

/** `entries` comes from the server; the demo portal keeps its own in the browser. */
export function ProgressView({ entries }: { entries?: ProgressEntry[] }) {
  if (entries) return <LiveProgress entries={entries} />
  return <DemoProgress />
}

function DemoProgress() {
  const portal = usePortal()
  return (
    <ProgressLog
      entries={portal.progressEntries}
      onAdd={async (entry) => {
        portal.addProgressEntry(entry)
        return { ok: true }
      }}
      onDelete={async (id) => {
        portal.deleteProgressEntry(id)
        return { ok: true }
      }}
    />
  )
}

/** Signed-in clients: entries live in the database. */
function LiveProgress({ entries }: { entries: ProgressEntry[] }) {
  return (
    <ProgressLog
      entries={entries}
      notice={<DeviceEntries />}
      onAdd={(entry) => saveProgressEntries([entry]).catch(() => OFFLINE)}
      onDelete={(id) => deleteProgressEntry(id).catch(() => OFFLINE)}
    />
  )
}

/** Entries from before progress was stored in the account, still on this device. */
function DeviceEntries() {
  const { progressEntries: found, deleteProgressEntry: forget } = usePortal()
  const [saving, startSaving] = useTransition()
  if (found.length === 0) return null

  const handleSave = () =>
    startSaving(async () => {
      const result = await saveProgressEntries(
        // Older versions accepted 0 for "not measured".
        found.map((entry) => ({
          ...entry,
          waist: entry.waist || null,
          chest: entry.chest || null,
          hips: entry.hips || null,
        }))
      ).catch(() => OFFLINE)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      for (const entry of found) forget(entry.id)
      toast.success("Your entries are saved to your account")
    })

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-3 text-sm">
      <span>
        {found.length === 1
          ? "1 earlier entry is saved only on this device."
          : `${found.length} earlier entries are saved only on this device.`}
      </span>
      <Button size="sm" disabled={saving} onClick={handleSave}>
        {saving ? "Saving…" : "Save to my account"}
      </Button>
    </div>
  )
}

function ProgressLog({
  entries: progressEntries,
  notice,
  onAdd,
  onDelete,
}: {
  entries: ProgressEntry[]
  notice?: React.ReactNode
  onAdd: (entry: ProgressEntry) => Promise<LogActionResult>
  onDelete: (entryId: string) => Promise<LogActionResult>
}) {
  const { clientId } = usePortal()
  const [draft, setDraft] = useState(() => newDraft(clientId))
  const today = useToday()
  // An untouched date follows the client's own day, not the server's.
  const form = { ...draft.form, date: draft.form.date || today }
  const [saving, startSaving] = useTransition()

  const latest = getLatestProgressEntry(progressEntries)
  const trend = getWeightTrend(progressEntries)

  const updateField = <K extends keyof ProgressFormValues>(
    key: K,
    value: ProgressFormValues[K]
  ) => {
    setDraft((current) => ({
      ...current,
      form: { ...current.form, [key]: value },
    }))
  }

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    // Trying again after a failed save sends the same id, so it's added once.
    const entry = { ...createProgressEntry(clientId, form), id: draft.id }
    const problem = validateProgressEntry(entry, today)
    if (problem) {
      toast.error(problem)
      return
    }
    startSaving(async () => {
      const result = await onAdd(entry)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      toast.success("Progress entry saved")
      setDraft(newDraft(clientId, String(entry.weight)))
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-medium tracking-tight">Progress</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Track weight and basic measurements
        </p>
      </div>

      {notice}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <LineChart className="size-4 text-primary" />
              Latest weight
            </CardTitle>
          </CardHeader>
          <CardContent>
            {latest ? (
              <>
                <p className="text-3xl font-medium tabular-nums">
                  {latest.weight}
                  <span className="ml-1 text-base font-normal text-muted-foreground">
                    kg
                  </span>
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatSessionDate(latest.date)}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">No entries yet</p>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-none">
          <CardHeader>
            <CardTitle className="text-sm">Trend</CardTitle>
          </CardHeader>
          <CardContent>
            {trend ? (
              <>
                <p className="text-3xl font-medium tabular-nums">
                  {trend.delta > 0 ? "+" : ""}
                  {trend.delta}
                  <span className="ml-1 text-base font-normal text-muted-foreground">
                    kg
                  </span>
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {trend.from} → {trend.to} kg
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Need at least two entries for a trend
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <WeightChart points={getWeightPoints(progressEntries)} />

      <Card id="add" className="shadow-none">
        <CardHeader className="border-b">
          <CardTitle>Add progress entry</CardTitle>
          <CardDescription>
            Body weight is required. Measurements are optional.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-(--card-spacing)">
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="progress-date">Date</Label>
                <Input
                  id="progress-date"
                  type="date"
                  required
                  max={today}
                  value={form.date}
                  onChange={(event) => updateField("date", event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="progress-weight">Weight (kg)</Label>
                <Input
                  id="progress-weight"
                  type="number"
                  inputMode="decimal"
                  min={0.1}
                  max={500}
                  step="any"
                  required
                  placeholder="72.5"
                  value={form.weight}
                  onChange={(event) =>
                    updateField("weight", event.target.value)
                  }
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="progress-waist">Waist (cm)</Label>
                <Input
                  id="progress-waist"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={500}
                  step="any"
                  placeholder="Optional"
                  value={form.waist}
                  onChange={(event) =>
                    updateField("waist", event.target.value)
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="progress-chest">Chest (cm)</Label>
                <Input
                  id="progress-chest"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={500}
                  step="any"
                  placeholder="Optional"
                  value={form.chest}
                  onChange={(event) =>
                    updateField("chest", event.target.value)
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="progress-hips">Hips (cm)</Label>
                <Input
                  id="progress-hips"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={500}
                  step="any"
                  placeholder="Optional"
                  value={form.hips}
                  onChange={(event) => updateField("hips", event.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="progress-notes">Notes</Label>
              <Textarea
                id="progress-notes"
                maxLength={2000}
                placeholder="How are you feeling?"
                value={form.notes}
                onChange={(event) => updateField("notes", event.target.value)}
              />
            </div>

            <Button
              type="submit"
              className="w-full sm:w-auto"
              disabled={saving}
            >
              {saving ? "Saving…" : "Save entry"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h2 className="text-sm font-medium">Recent entries</h2>
        {progressEntries.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Your progress history will show up here.
          </p>
        ) : (
          progressEntries.map((entry) => (
            <Card key={entry.id} className="shadow-none" size="sm">
              <CardContent className="flex items-start justify-between gap-3 pt-(--card-spacing)">
                <div className="min-w-0 space-y-1">
                  <p className="font-medium tabular-nums">
                    {entry.weight} kg
                    <span className="ml-2 text-sm font-normal text-muted-foreground">
                      {formatSessionDate(entry.date)}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[
                      entry.waist != null ? `Waist ${entry.waist} cm` : null,
                      entry.chest != null ? `Chest ${entry.chest} cm` : null,
                      entry.hips != null ? `Hips ${entry.hips} cm` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "No measurements"}
                  </p>
                  {entry.notes ? (
                    <p className="text-sm text-muted-foreground">
                      {entry.notes}
                    </p>
                  ) : null}
                </div>
                <DeleteEntry
                  label={formatSessionDate(entry.date)}
                  onDelete={() => onDelete(entry.id)}
                />
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}

function newDraft(clientId: string, weight = "") {
  const form = createEmptyProgressFormValues({ date: "", weight })
  return { id: createProgressEntry(clientId, form).id, form }
}

function DeleteEntry({
  label,
  onDelete,
}: {
  label: string
  onDelete: () => Promise<LogActionResult>
}) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, startDeleting] = useTransition()

  if (!confirming) {
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Delete entry for ${label}`}
        onClick={() => setConfirming(true)}
      >
        <Trash2 />
      </Button>
    )
  }

  return (
    <div className="flex shrink-0 gap-2">
      <Button
        size="sm"
        variant="destructive"
        disabled={deleting}
        onClick={() =>
          startDeleting(async () => {
            const result = await onDelete()
            if (result.ok) toast.success("Entry deleted")
            else toast.error(result.error)
          })
        }
      >
        Delete
      </Button>
      <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>
        Keep
      </Button>
    </div>
  )
}

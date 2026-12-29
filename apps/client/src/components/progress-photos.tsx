"use client"

import { useState } from "react"
import { Camera, LoaderCircle } from "lucide-react"
import { toast } from "sonner"

import { DeleteEntry } from "@/components/delete-entry"
import type { LogActionResult } from "@/lib/log-action-utils"
import { deleteProgressPhotos, saveProgressPhoto } from "@/lib/progress-photo-actions"
import { useToday } from "@/lib/use-today"
import {
  type PhotoAngle,
  type ProgressPhoto,
  groupPhotosByDay,
  photoDateProblem,
} from "@formfit/shared/progress-photos"
import { shrinkPhoto } from "@formfit/shared/shrink-photo"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@formfit/ui/card"
import { Input } from "@formfit/ui/input"
import { Label } from "@formfit/ui/label"
import { PhotoCompare, PhotoHistory } from "@formfit/ui/progress-photos"

const SLOTS: { angle: PhotoAngle; label: string }[] = [
  { angle: "front", label: "Front" },
  { angle: "side", label: "Side" },
  { angle: "back", label: "Back" },
]

const OFFLINE: LogActionResult = {
  ok: false,
  error: "Couldn't save. Check your connection and try again.",
}

export function ProgressPhotos({
  photos,
  entries,
}: {
  photos: ProgressPhoto[]
  entries: { date: string; weight: number }[]
}) {
  const today = useToday()
  // An untouched date follows the client's own day, not the server's.
  const [pickedDate, setPickedDate] = useState("")
  const date = pickedDate || today
  const [uploading, setUploading] = useState<PhotoAngle[]>([])

  const days = groupPhotosByDay(photos, entries)
  const current = days.find((day) => day.date === date)

  async function add(angle: PhotoAngle, label: string, file: File) {
    const problem = photoDateProblem(date, today)
    if (problem) {
      toast.error(problem)
      return
    }
    setUploading((now) => [...now, angle])
    try {
      const photo = await shrinkPhoto(file, 1400)
      if (!photo) {
        toast.error("Couldn't open that photo. Try a JPG or PNG.")
        return
      }
      const form = new FormData()
      form.set("date", date)
      form.set("angle", angle)
      form.set("file", photo, "photo.jpg")
      const result = await saveProgressPhoto(form).catch(() => OFFLINE)
      if (result.ok) toast.success(`${label} photo saved`)
      else toast.error(result.error)
    } finally {
      setUploading((now) => now.filter((other) => other !== angle))
    }
  }

  return (
    <>
      <Card id="photos" className="shadow-none">
        <CardHeader className="border-b">
          <CardTitle>Progress photos</CardTitle>
          <CardDescription>
            Same spot, same light, similar clothes each time makes changes easier to see. Only you
            and your coach can see these.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-(--card-spacing)">
          <div className="max-w-56 space-y-2">
            <Label htmlFor="photos-day">Taken on</Label>
            <Input
              id="photos-day"
              type="date"
              max={today}
              value={date}
              onChange={(event) => setPickedDate(event.target.value)}
            />
          </div>
          <div className="grid max-w-md grid-cols-3 gap-3">
            {SLOTS.map(({ angle, label }) => {
              const src = current?.photos[angle]
              const busy = uploading.includes(angle)
              return (
                <label
                  key={angle}
                  className="relative flex cursor-pointer flex-col gap-1.5 rounded-xl text-center text-sm font-medium has-disabled:cursor-wait has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
                >
                  <span className="relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl border border-dashed border-input bg-muted/50 text-muted-foreground hover:bg-muted">
                    {src ? (
                      // eslint-disable-next-line @next/next/no-img-element -- private, and already sized on upload
                      <img src={src} alt="" className="absolute inset-0 size-full object-cover" />
                    ) : null}
                    {busy ? (
                      <span className="absolute inset-0 flex items-center justify-center bg-background/70">
                        <LoaderCircle className="size-6 animate-spin text-primary" aria-hidden />
                      </span>
                    ) : src ? null : (
                      <Camera className="size-6" aria-hidden />
                    )}
                  </span>
                  <span>
                    {busy ? "Saving…" : src ? `Replace ${label.toLowerCase()}` : `Add ${label.toLowerCase()}`}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={busy}
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      // So picking the same file again still counts as a change.
                      event.target.value = ""
                      if (file) void add(angle, label, file)
                    }}
                  />
                </label>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {days.length > 0 ? (
        <>
          <section className="space-y-3">
            <h2 className="text-sm font-medium">Compare photos</h2>
            <PhotoCompare days={days} />
          </section>
          <section className="space-y-3">
            <h2 className="text-sm font-medium">All photos</h2>
            <PhotoHistory
              days={days}
              action={(day) => (
                <DeleteEntry
                  label={`photos from ${day.label}`}
                  done="Photos deleted"
                  onDelete={() => deleteProgressPhotos(day.date).catch(() => OFFLINE)}
                />
              )}
            />
          </section>
        </>
      ) : null}
    </>
  )
}

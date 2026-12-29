"use client"

import { useState } from "react"
import { ImagePlus, Trash2, User } from "lucide-react"

import { Button } from "@formfit/ui/button"

import { uploadPortfolioPicture } from "@/lib/portfolio-actions"
import { shrinkPhoto } from "@formfit/shared/shrink-photo"

const pictureUrl = (supabaseUrl: string, path: string) =>
  `${supabaseUrl}/storage/v1/object/public/portfolio/${path}`

function useUpload(onUploading: (started: boolean) => void) {
  const [error, setError] = useState<string | null>(null)

  async function upload(file: File, longestSide: number): Promise<string | null> {
    setError(null)
    onUploading(true)
    try {
      const photo = await shrinkPhoto(file, longestSide)
      if (!photo) {
        setError("Couldn't open that photo. Try a JPG or PNG.")
        return null
      }
      const form = new FormData()
      form.set("file", photo, "photo.jpg")
      const result = await uploadPortfolioPicture(form)
      if (!result.ok) {
        setError(result.error)
        return null
      }
      return result.data.path
    } catch {
      setError("Couldn't upload the photo. Check your connection and try again.")
      return null
    } finally {
      onUploading(false)
    }
  }

  return { error, upload }
}

function PickButton({
  label,
  multiple = false,
  onPick,
}: {
  label: string
  multiple?: boolean
  onPick: (files: File[]) => void
}) {
  return (
    <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-sm font-medium hover:bg-muted has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
      <ImagePlus className="size-4" aria-hidden />
      {label}
      <input
        type="file"
        accept="image/*"
        multiple={multiple}
        className="sr-only"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])]
          // So picking the same file again still counts as a change.
          event.target.value = ""
          if (files.length > 0) onPick(files)
        }}
      />
    </label>
  )
}

function UploadError({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  ) : null
}

export function PhotoField({
  path,
  supabaseUrl,
  onChange,
  onUploading,
}: {
  path: string | null
  supabaseUrl: string
  onChange: (path: string | null) => void
  onUploading: (started: boolean) => void
}) {
  const { error, upload } = useUpload(onUploading)

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4">
        {path ? (
          // eslint-disable-next-line @next/next/no-img-element -- already sized on upload
          <img
            src={pictureUrl(supabaseUrl, path)}
            alt="Your photo"
            className="aspect-[4/5] w-20 rounded-xl bg-muted object-cover"
          />
        ) : (
          <div className="flex aspect-[4/5] w-20 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <User className="size-7" aria-hidden />
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <PickButton
            label={path ? "Change photo" : "Add your photo"}
            onPick={async ([file]) => {
              const uploaded = await upload(file, 1200)
              if (uploaded) onChange(uploaded)
            }}
          />
          {path ? (
            <Button type="button" variant="ghost" onClick={() => onChange(null)}>
              Remove
            </Button>
          ) : null}
        </div>
      </div>
      <UploadError error={error} />
    </div>
  )
}

export function GalleryField({
  paths,
  supabaseUrl,
  max,
  onChange,
  onUploading,
}: {
  paths: string[]
  supabaseUrl: string
  max: number
  onChange: (change: (paths: string[]) => string[]) => void
  onUploading: (started: boolean) => void
}) {
  const { error, upload } = useUpload(onUploading)

  return (
    <div className="space-y-3">
      {paths.length > 0 ? (
        <ul className="grid grid-cols-3 gap-3">
          {paths.map((path, index) => (
            <li key={path} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- already sized on upload */}
              <img
                src={pictureUrl(supabaseUrl, path)}
                alt={`Photo ${index + 1}`}
                className="aspect-square w-full rounded-xl bg-muted object-cover"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="absolute top-1.5 right-1.5"
                aria-label={`Remove photo ${index + 1}`}
                onClick={() => onChange((now) => now.filter((other) => other !== path))}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {paths.length < max ? (
        <PickButton
          label="Add photos"
          multiple
          onPick={async (files) => {
            for (const file of files.slice(0, max - paths.length)) {
              const uploaded = await upload(file, 1400)
              if (!uploaded) return
              onChange((now) => [...now, uploaded].slice(0, max))
            }
          }}
        />
      ) : null}
      <UploadError error={error} />
    </div>
  )
}

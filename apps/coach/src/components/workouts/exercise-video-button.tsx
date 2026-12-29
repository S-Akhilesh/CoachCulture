"use client"

import { useState, useTransition } from "react"
import { Video } from "lucide-react"
import { toast } from "sonner"

import {
  type ExerciseVideo,
  parseYouTubeLink,
  youTubeEmbed,
  youTubeLink,
  youTubeSearch,
} from "@formfit/shared/exercise-demos"
import { Button } from "@formfit/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@formfit/ui/dialog"
import { Input } from "@formfit/ui/input"
import { Label } from "@formfit/ui/label"
import { YouTubePlayer } from "@formfit/ui/youtube-player"

import { saveExerciseVideo } from "@/lib/library-actions"

type Props = {
  exerciseId: string
  name: string
  video: ExerciseVideo | null
  /** After the video was saved or removed. */
  onSaved: () => void
}

/** Adds, changes or removes the coach's demo video for one exercise. */
export function ExerciseVideoButton(props: Props) {
  const [open, setOpen] = useState(false)
  const { name, video } = props

  return (
    <>
      <Button
        size="sm"
        variant={video ? "secondary" : "ghost"}
        className={video ? undefined : "-ml-2.5"}
        aria-label={video ? `Change ${name} video` : `Add ${name} video`}
        onClick={() => setOpen(true)}
      >
        <Video />
        {video ? "Video" : "Add video"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
          <VideoForm {...props} close={() => setOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  )
}

function VideoForm({ exerciseId, name, video, onSaved, close }: Props & { close: () => void }) {
  const [link, setLink] = useState(video ? youTubeLink(video) : "")
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const parsed = parseYouTubeLink(link)

  const save = (next: string) =>
    startTransition(async () => {
      setError(null)
      const result = await saveExerciseVideo(exerciseId, next).catch(() => ({
        ok: false as const,
        error: "Couldn't save. Check your connection and try again.",
      }))
      if (!result.ok) return setError(result.error)
      toast.success(next ? "Video saved" : "Video removed")
      onSaved()
      close()
    })

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        event.stopPropagation()
        save(link)
      }}
    >
      <DialogHeader className="pr-8">
        <DialogTitle>{name} video</DialogTitle>
        <DialogDescription>
          Your clients see this wherever {name} is in their plan.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="exercise-video-link">YouTube link</Label>
        <Input
          id="exercise-video-link"
          value={link}
          onChange={(event) => setLink(event.target.value)}
          placeholder="https://youtu.be/..."
          inputMode="url"
          autoComplete="off"
          maxLength={500}
        />
        <p className="text-xs text-muted-foreground">
          Your own video or someone else&apos;s. Public and unlisted videos work; private ones don&apos;t.{" "}
          <a
            className="font-medium text-primary underline-offset-4 hover:underline"
            href={youTubeSearch(name)}
            target="_blank"
            rel="noreferrer"
          >
            Search YouTube
          </a>
        </p>
      </div>
      {parsed ? (
        <div className="grid gap-1.5">
          <YouTubePlayer src={youTubeEmbed(parsed)} title={`${name} preview`} />
          <p className="text-xs text-muted-foreground">
            Press play to check it. If it won&apos;t play here, it won&apos;t play for clients either.
          </p>
        </div>
      ) : null}
      {error || (link.trim() && !parsed) ? (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error ?? "Paste a link to one YouTube video."}
        </p>
      ) : null}
      <DialogFooter>
        {video ? (
          <Button type="button" variant="outline" disabled={pending} onClick={() => save("")}>
            Remove video
          </Button>
        ) : null}
        <Button type="submit" disabled={pending || !parsed}>
          {pending ? "Saving…" : "Save video"}
        </Button>
      </DialogFooter>
    </form>
  )
}

"use client"

import { ExternalLink, Info, Play } from "lucide-react"

import {
  type ExerciseDemo,
  youTubeEmbed,
  youTubeLink,
  youTubeSearch,
} from "@formfit/shared/exercise-demos"
import { Button } from "@formfit/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@formfit/ui/dialog"
import { YouTubePlayer } from "@formfit/ui/youtube-player"

/** Opens an exercise's video and steps without leaving the workout. */
export function ExerciseDemoButton({ name, demo }: { name: string; demo?: ExerciseDemo }) {
  const video = demo?.video

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            variant={video ? "secondary" : "outline"}
            size="sm"
            aria-label={video ? `Watch ${name} demo` : `How to do ${name}`}
          />
        }
      >
        {video ? <Play data-icon="inline-start" /> : <Info data-icon="inline-start" />}
        {video ? "Watch demo" : "How to"}
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader className="pr-8">
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>
            {video ? "Demo chosen by your coach" : "Your coach hasn't added a video for this one."}
          </DialogDescription>
        </DialogHeader>
        {video ? <YouTubePlayer src={youTubeEmbed(video)} title={`${name} demo`} /> : null}
        {demo?.instructions ? <p className="leading-relaxed">{demo.instructions}</p> : null}
        <Button
          nativeButton={false}
          variant="outline"
          className="h-10 w-full sm:w-fit"
          render={
            <a
              href={video ? youTubeLink(video) : youTubeSearch(name)}
              target="_blank"
              rel="noreferrer"
            />
          }
        >
          <ExternalLink data-icon="inline-start" />
          {video ? "Open in YouTube" : "Find a video on YouTube"}
        </Button>
      </DialogContent>
    </Dialog>
  )
}

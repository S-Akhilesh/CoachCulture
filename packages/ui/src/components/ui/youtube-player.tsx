/** Loads YouTube only once it's on the page, so render it when someone asks to watch. */
export function YouTubePlayer({ src, title }: { src: string; title: string }) {
  return (
    <iframe
      key={src}
      src={src}
      title={title}
      className="aspect-video w-full rounded-lg bg-black"
      allow="encrypted-media; fullscreen; picture-in-picture"
      allowFullScreen
      // YouTube refuses to play without knowing which site embeds it.
      referrerPolicy="strict-origin-when-cross-origin"
    />
  )
}

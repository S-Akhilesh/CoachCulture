import type { MetadataRoute } from "next"

/** Lets phones and computers install this as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CoachCulture Coach Studio",
    short_name: "Coach Studio",
    description: "Manage your clients, workouts, diet plans and messages.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}

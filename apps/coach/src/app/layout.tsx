import type { Metadata, Viewport } from "next"
import { Geist, Geist_Mono } from "next/font/google"

import { Toaster } from "@formfit/ui/sonner"

import "./globals.css"

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: "CoachCulture | Coach Dashboard",
  // What an iPhone calls it on the home screen.
  appleWebApp: { title: "Coach Studio" },
  description:
    "CoachCulture helps personal trainers manage clients, workouts, diet plans, and progress in one place.",
}

// "cover" lets the app use the whole phone screen once it is installed.
export const viewport: Viewport = { themeColor: "#ffffff", viewportFit: "cover" }

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] font-sans text-foreground antialiased">
        {children}
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  )
}

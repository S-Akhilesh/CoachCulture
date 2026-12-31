import type { Metadata } from "next"
import { Geist, Geist_Mono } from "next/font/google"

import "./globals.css"

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
})

const siteUrl =
  process.env.NEXT_PUBLIC_LANDING_APP_URL?.replace(/\/$/, "") ||
  "http://localhost:3002"

const description =
  "Workouts, diet plans, check-ins and chat for fitness coaches and their clients. Free for now."

// What WhatsApp and others show when our link is shared. The picture comes from
// brand/share.html, and the coach app's sign-up page uses it too.
const share = {
  title: "CoachCulture: Send the plan. See it done.",
  description,
  images: [
    { url: "/share.png", width: 1200, height: 630, alt: "CoachCulture. Send the plan. See it done." },
  ],
}

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "CoachCulture: Send the plan. See it done.",
    template: "%s | CoachCulture",
  },
  description,
  applicationName: "CoachCulture",
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: siteUrl,
    siteName: "CoachCulture",
    ...share,
  },
  twitter: { card: "summary_large_image", ...share },
  robots: {
    index: true,
    follow: true,
  },
}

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
      <body className="min-h-full font-sans text-foreground antialiased">
        {children}
      </body>
    </html>
  )
}

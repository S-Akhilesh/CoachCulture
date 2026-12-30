/**
 * /sw.js in both apps: runs in the browser with the app closed, and shows the
 * notifications send.ts sends. It keeps no pages for offline use.
 */
const worker = `
self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))

const pages = () => self.clients.matchAll({ type: "window", includeUncontrolled: true })

self.addEventListener("push", (event) => {
  const { title, body, path, always } = event.data.json()
  event.waitUntil((async () => {
    const reading = (await pages()).some(
      (page) => page.visibilityState === "visible" && new URL(page.url).pathname === path
    )
    if (reading && !always) return
    await self.registration.showNotification(title, {
      body,
      icon: "/icon-192.png",
      badge: "/notification-badge.png",
      tag: path,
      renotify: true,
      data: { path },
    })
  })())
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const { path } = event.notification.data
  event.waitUntil((async () => {
    const open = await pages()
    const page = open.find(({ url }) => new URL(url).pathname === path) ?? open[0]
    if (!page) return self.clients.openWindow(path)
    await page.focus()
    if (new URL(page.url).pathname !== path) {
      await page.navigate(path).catch(() => self.clients.openWindow(path))
    }
  })())
})
`

export const GET = () =>
  new Response(worker, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  })

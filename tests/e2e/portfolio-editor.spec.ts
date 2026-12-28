import { deflateSync } from "node:zlib"

import { expect, signIn, test } from "./fixtures"

const coachApp = "http://localhost:3000"

/** A plain PNG, large enough that it has to be shrunk. */
function photo(size = 2000) {
  const crc = (data: Buffer) => {
    let c = ~0
    for (const byte of data) {
      c ^= byte
      for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1
    }
    return ~c >>> 0
  }
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const out = Buffer.alloc(body.length + 8)
    out.writeUInt32BE(data.length)
    body.copy(out, 4)
    out.writeUInt32BE(crc(body), body.length + 4)
    return out
  }
  const header = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 2, 0, 0, 0])
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, 120)])
  return {
    name: "me.png",
    mimeType: "image/png",
    buffer: Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(Buffer.concat(Array(size).fill(row)))),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  }
}

test("a coach builds, previews and publishes their portfolio", async ({ page, studio }) => {
  const username = `asha${studio.coach.id.slice(0, 8)}`
  await signIn(page, studio.coach, coachApp)
  await page.goto(`${coachApp}/portfolio`)
  await expect(page.getByText("Not public")).toBeVisible()

  await page.getByLabel("Your link").fill("pricing")
  await page.getByLabel("Name", { exact: true }).fill("Asha Rao")
  await page.getByRole("button", { name: "Publish" }).click()
  await expect(page.getByText("That username isn't available.")).toBeVisible()

  await page.getByLabel("Your link").fill(username)
  await page.getByRole("button", { name: "Publish" }).click()
  await expect(page.getByText("Add a headline before publishing.")).toBeVisible()

  await page.getByLabel("Headline").fill("Strength coach for beginners")
  await page.getByLabel("WhatsApp number").fill("98765 43210")
  await page.getByText("Online and in person").click()
  await page.getByRole("button", { name: "Add Fat loss" }).click()
  await page.getByLabel("Languages").fill("Hindi")
  await page.getByRole("button", { name: "Add language" }).click()
  // Typed but not added: the next click still lands, and saving keeps it.
  await page.getByLabel("Languages").fill("Tulu")
  await page.getByRole("button", { name: "Add service" }).click()
  await page.getByLabel("Service", { exact: true }).fill("Online coaching")
  await page.getByLabel("Price").fill("₹5,000 a month")
  await page.getByLabel("Add your photo").setInputFiles(photo())
  await expect(page.getByAltText("Your photo")).toBeVisible()
  await page.getByLabel("Add photos").setInputFiles([photo(300), photo(301)])
  await expect(page.getByAltText("Photo 2")).toBeVisible()
  // The upload really is a smaller JPEG.
  const src = await page.getByAltText("Your photo").getAttribute("src")
  const saved = await page.request.get(src!)
  expect(saved.headers()["content-type"]).toBe("image/jpeg")
  await expect
    .poll(() => page.getByAltText("Your photo").evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(1200)

  await page.getByRole("button", { name: "Preview" }).click()
  const preview = page.getByRole("dialog")
  await expect(preview.getByRole("heading", { name: "Asha Rao" })).toBeVisible()
  await expect(preview.getByText("Speaks Hindi, Tulu")).toBeVisible()
  await expect(
    preview.getByRole("link", { name: "Message on WhatsApp" }).first()
  ).toHaveAttribute("href", /^https:\/\/wa\.me\/919876543210\?/)
  await page.keyboard.press("Escape")

  await page.getByRole("button", { name: "Publish" }).click()
  await expect(page.getByText("Your portfolio is live")).toBeVisible()
  await expect(page.getByText("Live", { exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: "Open page" })).toHaveAttribute(
    "href",
    `http://localhost:3002/${username}`
  )

  await expect(page.getByRole("button", { name: "Remove Tulu" })).toBeVisible()

  await page.reload()
  await expect(page.getByLabel("Headline")).toHaveValue("Strength coach for beginners")
  await expect(page.getByAltText("Photo 2")).toBeVisible()
  await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled()
})

test("a username belongs to one coach", async ({ page, studio, browser }) => {
  const rival = await studio.addCoach()
  const username = `taken${studio.coach.id.slice(0, 8)}`

  await signIn(page, studio.coach, coachApp)
  await page.goto(`${coachApp}/portfolio`)
  await page.getByLabel("Your link").fill(username)
  await page.getByRole("button", { name: "Save draft" }).click()
  await expect(page.getByText("Portfolio saved")).toBeVisible()

  const theirs = await (await browser.newContext()).newPage()
  await signIn(theirs, rival, coachApp)
  await theirs.goto(`${coachApp}/portfolio`)
  await theirs.getByLabel("Your link").fill(username)
  await theirs.getByRole("button", { name: "Save draft" }).click()
  await expect(theirs.getByText("That username is taken.")).toBeVisible()
})

test("only the form scrolls, not the whole app", async ({ page, studio }) => {
  await signIn(page, studio.coach, coachApp)
  await page.goto(`${coachApp}/portfolio`)
  await page.getByText("Don't show").click()
  await page.getByLabel("Add photos").focus()
  await expect(page.getByRole("heading", { level: 1, name: "Portfolio" })).toBeInViewport()
  const size = await page.evaluate(() => ({
    page: document.documentElement.scrollHeight,
    window: window.innerHeight,
    scrolled: window.scrollY,
  }))
  expect(size).toEqual({ page: size.window, window: size.window, scrolled: 0 })
})

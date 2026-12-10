import { expect, test } from '@playwright/test'

test('the ⓘ button opens a window about the app in the middle of the screen', async ({
  page,
}) => {
  await page.goto('./')
  const about = page.getByRole('dialog', { name: 'About' })
  await expect(about).toBeHidden()

  await page.getByRole('button', { name: 'About this app' }).click()
  await expect(about).toBeVisible()
  await expect(about).toContainText(
    "a 2x2, 3x3, 4x4 or 5x5 Rubik's Cube, or a Pyraminx",
  )
  await expect(about).toContainText('scan it with your camera')
  await expect(about.getByRole('listitem').first()).toBeVisible() // tech stack
  for (const name of ['GitHub', 'LinkedIn', 'Email', 'Personal Profile']) {
    await expect(about).toContainText(name)
  }

  // Centred: the same gap on the left as the right, and above as below.
  const box = (await about.boundingBox())!
  const screen = page.viewportSize()!
  expect(box.x).toBeCloseTo(screen.width - box.x - box.width, 0)
  expect(box.y).toBeCloseTo(screen.height - box.y - box.height, 0)
})

test('says which puzzles it solves to search engines and when installed', async ({
  page,
}) => {
  await page.goto('./')
  const wording =
    "Paint or scan your scrambled 2x2, 3x3, 4x4 or 5x5 Rubik's cube or Pyraminx, then follow the solution step by step."
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    wording,
  )
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>(
      'link[rel="manifest"]',
    )!
    return (await fetch(link.href)).json()
  })
  expect(manifest.description).toBe(wording)
})

test('the About window closes with its × button, or by tapping outside it', async ({
  page,
}) => {
  await page.goto('./')
  const open = page.getByRole('button', { name: 'About this app' })
  const about = page.getByRole('dialog', { name: 'About' })

  await open.click()
  await about.getByRole('button', { name: 'Close' }).click()
  await expect(about).toBeHidden()

  await open.click()
  await expect(about).toBeVisible()
  const box = (await about.boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height + 40)
  await expect(about).toBeHidden()
})

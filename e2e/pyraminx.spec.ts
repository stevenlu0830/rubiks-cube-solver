import { expect, test } from '@playwright/test'

/**
 * The Pyraminx so far: it can be painted on a flat map of its four faces,
 * but not yet checked, solved or scanned (see the plan's later phases).
 */

const triangle = (name: string) => ({ name: new RegExp(`^${name}, `) })

test('opens from its Coming soon card, and paints on the map, kept after a reload', async ({
  page,
}) => {
  await page.goto('./')
  const card = page.getByRole('listitem').filter({ hasText: 'Pyraminx' })
  await expect(card).toContainText('The triangular pyramid')
  await expect(card).toContainText('Coming soon')

  await card.getByRole('link').click()
  await expect(page).toHaveURL(/#\/pyraminx$/)
  await expect(page).toHaveTitle("Pyraminx · Rubik's Cube Solver")
  await expect(
    page.getByRole('heading', { name: 'Pyraminx Solver', level: 1 }),
  ).toBeVisible()
  const map = page.getByRole('group', { name: 'Map of all four faces' })
  await expect(map.getByRole('button')).toHaveCount(36)

  // Only its four colours, starting with yellow.
  const palette = page.getByRole('group', { name: 'Paint colour' })
  await expect(palette.getByRole('button')).toHaveText([
    'yellow, 0/9',
    'green, 0/9',
    'blue, 0/9',
    'red, 0/9',
  ])

  await map
    .getByRole('button', triangle('front face, row 1, triangle 1'))
    .click()
  await palette.getByRole('button', { name: /^green,/ }).click()
  await map
    .getByRole('button', triangle('bottom face, row 3, triangle 5'))
    .click()
  await map
    .getByRole('button', triangle('left face, row 2, triangle 2'))
    .click()
  await expect(
    map.getByRole('button', { name: 'front face, row 1, triangle 1, yellow' }),
  ).toBeVisible()
  await expect(
    palette.getByRole('button', { name: 'green, 2/9' }),
  ).toBeVisible()

  // Undo takes back the last one; the rest stays after a reload.
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(
    palette.getByRole('button', { name: 'green, 1/9' }),
  ).toBeVisible()
  await page.reload()
  await expect(
    palette.getByRole('button', { name: 'yellow, 1/9' }),
  ).toBeVisible()
  await expect(
    map.getByRole('button', { name: 'bottom face, row 3, triangle 5, green' }),
  ).toBeVisible()

  // Nothing to scan or solve with yet.
  await expect(page.getByRole('button', { name: 'Scan' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Fill centres' })).toHaveCount(
    0,
  )
  await expect(
    page.getByRole('button', { name: 'Solving a Pyraminx is coming soon' }),
  ).toBeDisabled()

  // The cubes are just as they were.
  await page.getByRole('link', { name: '‹ Cubes' }).click()
  await expect(page.getByText('In progress')).toHaveCount(0)
  await page.getByRole('link', { name: /^3x3/ }).click()
  await expect(page.getByRole('button', { name: 'white, 0/9' })).toBeVisible()
})

test('paints with the keyboard too', async ({ page }) => {
  await page.goto('./#/pyraminx')
  const map = page.getByRole('group', { name: 'Map of all four faces' })
  await map
    .getByRole('button', triangle('front face, row 1, triangle 1'))
    .focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.press(' ')
  await expect(
    map.getByRole('button', { name: 'front face, row 2, triangle 1, yellow' }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'yellow, 2/9' })).toBeVisible()
})

import { expect, test, type Page } from '@playwright/test'
import { applyMoves, parseMoves } from '../src/cube/moves.ts'
import { PYRAMINX, type Color } from '../src/cube/puzzle.ts'
import { emptyState, isSolved, type CubeState } from '../src/cube/state.ts'
import {
  PYRAMINX_ORIENTATIONS,
  pyraminxAsShown,
} from '../src/pyraminx/orientation.ts'
import { EDGES, solvedPyraminx } from '../src/pyraminx/pyraminx.ts'
import { validatePyraminx } from '../src/pyraminx/validate.ts'
import { toPyraminxFacelets } from '../src/solver/facelets.ts'
import { solvePyraminx } from '../src/solver/pyraminx.ts'
import { STICKER_COLORS } from '../src/view/colors.ts'
import { PyraminxPainter } from './pyraminxPainter.ts'

/**
 * The Pyraminx so far: it can be painted in 3D, swiped round to every
 * face, with a map of all four faces beside it, checked and solved, but
 * its solution is only listed: it can't yet be played step by step, nor
 * the Pyraminx scanned (see the plan's later phases).
 */

/**
 * Every triangle painted, 9 of each colour, mixed up so that no two
 * triangles next to each other on a face are the same colour: a tap on the
 * wrong triangle shows.
 */
const MIXED: Color[] = Array.from(
  { length: PYRAMINX.cellCount },
  (_, cell) => PYRAMINX.colors[(cell * 7) % 4],
)

/** The cells as the page saved them. */
const saved = (page: Page) =>
  page.evaluate(() =>
    JSON.parse(localStorage.getItem('rubiks-cube-solver/pyraminx') ?? 'null'),
  )

/** The colour of each triangle on the map, as #rrggbb, or null for grey. */
const mapColors = (page: Page) =>
  page
    .getByRole('img', { name: 'Map of all four faces' })
    .locator('[data-cell]')
    .evaluateAll((triangles) =>
      triangles.map((triangle) => (triangle as SVGElement).style.fill || null),
    )

/**
 * Reads the listed moves, and checks they solve `pyraminx` held as it's
 * shown (whichever of its 12 ways round the painting left it), in the
 * fewest moves: as many as the solver finds for it held any other way.
 */
async function expectSolution(page: Page, pyraminx: CubeState) {
  const listed = page.getByRole('status').locator('strong')
  await expect(listed).toBeVisible()
  const moves = parseMoves(await listed.innerText())
  expect(moves.length).toBeLessThanOrEqual(15)
  expect(moves).toHaveLength(solvePyraminx(toPyraminxFacelets(pyraminx)).length)
  expect(
    PYRAMINX_ORIENTATIONS.some((orientation) =>
      isSolved(applyMoves(pyraminxAsShown(pyraminx, orientation), moves)),
    ),
  ).toBe(true)
  await expect(page.getByRole('status')).toContainText(
    `(${moves.length} ${moves.length === 1 ? 'move' : 'moves'}).`,
  )
}

const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`

test('opens from its Coming soon card, and paints every face in 3D, kept after a reload', async ({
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

  // Only its four colours, starting with yellow.
  const palette = page.getByRole('group', { name: 'Paint colour' })
  await expect(palette.getByRole('button')).toHaveText([
    'yellow, 0/9',
    'green, 0/9',
    'blue, 0/9',
    'red, 0/9',
  ])

  // Tapping the triangles, swiping round to the right, left and bottom faces.
  await new PyraminxPainter(page).paint(MIXED)
  for (const color of PYRAMINX.colors) {
    await expect(
      palette.getByRole('button', { name: `${color}, 9/9` }),
    ).toBeVisible()
  }
  expect(await saved(page)).toEqual(MIXED)
  // The map shows them all, each in its place.
  expect(await mapColors(page)).toEqual(
    MIXED.map((color) => rgb(STICKER_COLORS[color])),
  )

  // Mixed up like this, it can't be a real Pyraminx: Solve says why, and
  // outlines the triangles to look at, on the map too.
  const check = validatePyraminx(MIXED)
  if (check.valid) throw new Error('MIXED should fail a check')
  await page.getByRole('button', { name: 'Solve' }).click()
  await expect(page.getByRole('status')).toContainText(check.message)
  await expect(page.locator('.pyraminx-net-outlined')).toHaveCount(
    check.cells.length,
  )

  // Undo takes back the last one; the rest stays after a reload.
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(palette.getByText('8/9')).toBeVisible()
  const undone = await saved(page)
  expect(undone.filter((cell: Color | null) => cell === null)).toHaveLength(1)
  await page.reload()
  expect(await saved(page)).toEqual(undone)
  expect(await mapColors(page)).toEqual(
    undone.map((color: Color | null) =>
      color ? rgb(STICKER_COLORS[color]) : null,
    ),
  )

  // Nothing to scan with yet, nor centres to fill.
  await expect(page.getByRole('button', { name: 'Scan' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Fill centres' })).toHaveCount(
    0,
  )

  // The cubes are just as they were.
  await page.getByRole('link', { name: '‹ Cubes' }).click()
  await expect(page.getByText('In progress')).toHaveCount(0)
  await page.getByRole('link', { name: /^3x3/ }).click()
  await expect(page.getByRole('button', { name: 'white, 0/9' })).toBeVisible()
})

test('finds a flipped edge on a Pyraminx painted in 3D, and solves it once painted the right way round', async ({
  page,
}) => {
  await page.goto('./#/pyraminx')
  const real = applyMoves(solvedPyraminx(), parseMoves("U L' r B u' R l' b"))
  const [a, b] = EDGES[0].cells
  const flipped = [...real]
  ;[flipped[a], flipped[b]] = [real[b], real[a]]
  const painter = new PyraminxPainter(page)
  await painter.paint(flipped)

  await page.getByRole('button', { name: 'Solve' }).click()
  const status = page.getByRole('status')
  await expect(status).toContainText(
    'An edge is flipped: its two colours are the wrong way round.',
  )
  await expect(status).toContainText('outlined in pink, on the map too')
  // Every edge's two triangles.
  await expect(page.locator('.pyraminx-net-outlined')).toHaveCount(12)

  // Painting the edge's two triangles again, the other way round.
  const fix = [...emptyState(PYRAMINX)]
  fix[a] = real[a]
  fix[b] = real[b]
  await painter.paint(fix)
  await expect(status).toHaveCount(0)
  await page.getByRole('button', { name: 'Solve' }).click()
  await expect(status).toContainText("Hold your Pyraminx as it's shown")
  await expect(page.locator('.pyraminx-net-outlined')).toHaveCount(0)
  await expectSolution(page, real)
})

test('solves a scrambled Pyraminx with its own solver, listing the moves', async ({
  page,
}) => {
  await page.goto('./#/pyraminx')
  const scrambled = applyMoves(
    solvedPyraminx(),
    parseMoves("R' B l U' L R' b' U B' u L r'"),
  )
  await new PyraminxPainter(page).paint(scrambled)
  await page.getByRole('button', { name: 'Solve' }).click()
  const status = page.getByRole('status')
  await expect(status).toContainText(
    "U, L, R and B turn a corner's top two layers a third of a turn clockwise",
  )
  await expect(status).toContainText('Step-by-step help is coming soon.')
  await expectSolution(page, scrambled)
  // Only listed: nothing to play yet.
  await expect(page.getByRole('button', { name: 'Next' })).toHaveCount(0)

  // The Pyraminx's own solver ran, and the 3x3's (cubejs) was never started.
  const workers = page.workers().map((worker) => worker.url())
  expect(workers.some((url) => url.includes('pyraminx.worker'))).toBe(true)
  expect(
    workers.some((url) =>
      /(solver|twoByTwo|fourByFour|fiveByFive)\.worker/.test(url),
    ),
  ).toBe(false)
})

test('paints nothing on a tap on the map, which is only a picture, or off the Pyraminx', async ({
  page,
}) => {
  await page.goto('./#/pyraminx')
  const canvas = page.locator('canvas')
  await expect(canvas).toBeVisible()
  const map = page.getByRole('img', { name: 'Map of all four faces' })
  const mapBox = (await map.boundingBox())!
  await page.touchscreen.tap(
    mapBox.x + mapBox.width / 2,
    mapBox.y + mapBox.height / 3,
  )
  const box = (await canvas.boundingBox())!
  await page.touchscreen.tap(box.x + 4, box.y + box.height - 4)
  await expect(page.getByRole('button', { name: 'yellow, 0/9' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
})

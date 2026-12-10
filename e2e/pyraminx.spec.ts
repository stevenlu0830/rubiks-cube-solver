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
import {
  cameraIsOff,
  fakeCamera,
  pictureWidth,
  scanEveryPyraminxSide,
} from './fakeCamera.ts'
import { PyraminxPainter } from './pyraminxPainter.ts'

/**
 * The Pyraminx: painted in 3D, swiped round to every face, with a map of
 * all four faces beside it, or scanned with the camera, then checked,
 * solved, and its solution played step by step.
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
 * Reads the steps, and checks they solve `pyraminx` held as it's shown
 * (whichever of its 12 ways round the painting left it), in the fewest
 * moves: as many as the solver finds for it held any other way.
 */
async function expectSteps(page: Page, pyraminx: CubeState) {
  const moves = parseMoves(
    (
      await page
        .getByRole('list', { name: 'Steps' })
        .locator('.move-notation')
        .allTextContents()
    ).join(' '),
  )
  expect(moves.length).toBeLessThanOrEqual(15)
  expect(moves).toHaveLength(solvePyraminx(toPyraminxFacelets(pyraminx)).length)
  expect(
    PYRAMINX_ORIENTATIONS.some((orientation) =>
      isSolved(applyMoves(pyraminxAsShown(pyraminx, orientation), moves)),
    ),
  ).toBe(true)
  return moves
}

const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`

test('opens from its card, and paints every face in 3D, kept after a reload', async ({
  page,
}) => {
  await page.goto('./')
  const card = page.getByRole('listitem').filter({ hasText: 'Pyraminx' })
  await expect(card).toContainText('The triangular pyramid')
  await expect(card).not.toContainText('Coming soon')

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

  // No centres to fill: its middle pieces twist.
  await expect(page.getByRole('button', { name: 'Fill centres' })).toHaveCount(
    0,
  )

  // Its card says it's in progress; the cubes are just as they were.
  await page.getByRole('link', { name: '‹ Cubes' }).click()
  await expect(page.getByText('In progress')).toHaveCount(1)
  await expect(card).toContainText('In progress')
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
  await expect(page.getByLabel('How to hold your Pyraminx')).toBeVisible()
  await expect(page.locator('.pyraminx-net-outlined')).toHaveCount(0)
  await expectSteps(page, real)
})

test('paints a scrambled Pyraminx, solves it with its own solver, and plays it through to Solved 🎉', async ({
  page,
}) => {
  await page.goto('./#/pyraminx')
  const scrambled = applyMoves(
    solvedPyraminx(),
    parseMoves("R' B l U' L R' b' U B' u L r'"),
  )
  await new PyraminxPainter(page).paint(scrambled)
  await page.getByRole('button', { name: 'Solve' }).click()

  // How to hold it, read from its corners.
  const hold = page.getByLabel('How to hold your Pyraminx')
  await expect(hold).toContainText(
    /Hold your Pyraminx with (yellow|green|blue|red) on the bottom and (yellow|green|blue|red) facing you\./,
  )
  await expect(hold).toContainText('the corner with no')
  const moves = await expectSteps(page, scrambled)
  await page.getByRole('button', { name: "I'm ready" }).click()

  // One turn forward and back, each animated, with an arrow and its
  // corner outlined on the map.
  await expect(page.getByText(`Step 1 of ${moves.length}`)).toBeVisible()
  await expect(page.locator('.pyraminx-net-turning')).toHaveCount(3)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByText(`Step 2 of ${moves.length}`)).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByText(`Step 1 of ${moves.length}`)).toBeVisible()

  // Then the rest by itself, at double speed.
  await page.getByRole('button', { name: /^Speed 1×/ }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Solved 🎉' })).toBeVisible({
    timeout: 30_000,
  })
  await expect(
    page.getByText(
      `That's all ${moves.length} moves: your Pyraminx is solved.`,
    ),
  ).toBeVisible()
  // The map shows it solved: each face one colour.
  const colors = await mapColors(page)
  for (let face = 0; face < 4; face++) {
    expect(new Set(colors.slice(face * 9, face * 9 + 9)).size).toBe(1)
  }
  await expect(page.locator('.pyraminx-net-turning')).toHaveCount(0)

  // The Pyraminx's own solver ran, and the 3x3's (cubejs) was never started.
  const workers = page.workers().map((worker) => worker.url())
  expect(workers.some((url) => url.includes('pyraminx.worker'))).toBe(true)
  expect(
    workers.some((url) =>
      /(solver|twoByTwo|fourByFour|fiveByFive)\.worker/.test(url),
    ),
  ).toBe(false)

  // Solve another: a blank Pyraminx.
  await page.getByRole('button', { name: 'Solve another Pyraminx' }).click()
  await expect(page.getByRole('button', { name: 'yellow, 0/9' })).toBeVisible()
})

test('scans all four sides of a scrambled Pyraminx by following the instructions, then solves it', async ({
  page,
}) => {
  await page.addInitScript(fakeCamera)
  await page.goto('./#/pyraminx')
  const scrambled = applyMoves(
    solvedPyraminx(),
    parseMoves("L' u R B' U' r L B b' R' l U"),
  )
  await page.getByRole('button', { name: 'Scan' }).click()
  await expect(
    page.getByRole('region', { name: 'Scan your Pyraminx' }),
  ).toBeVisible()
  await expect.poll(() => pictureWidth(page)).toBe(640)
  // A triangle to line each side up in, split into 9.
  await expect(page.locator('.scan-guide polygon')).toBeVisible()
  await expect(page.locator('.scan-instruction')).toHaveText(
    /^Hold any side of your Pyraminx up to the camera, a corner on top/,
  )

  // Held still, each photo takes itself: left, left again, then over.
  const said = await scanEveryPyraminxSide(page, scrambled)
  expect(said.map((words) => words.split(',')[0])).toEqual([
    'Turn your Pyraminx to the left',
    'Turn your Pyraminx to the left',
    'Turn your Pyraminx over',
  ])
  await expect(page.locator('.scan-instruction')).toContainText(
    'All four sides are in. Tap Done, then check the Pyraminx and tap Solve.',
  )

  await page.getByRole('button', { name: 'Done', exact: true }).click()
  for (const color of PYRAMINX.colors) {
    await expect(
      page.getByRole('button', { name: `${color}, 9/9` }),
    ).toBeVisible()
  }
  expect(await saved(page)).toEqual(scrambled)
  expect(await mapColors(page)).toEqual(
    scrambled.map((color) => rgb(STICKER_COLORS[color!])),
  )
  expect(await cameraIsOff(page)).toBe(true)

  await page.getByRole('button', { name: 'Solve' }).click()
  await expect(page.getByLabel('How to hold your Pyraminx')).toBeVisible()
  await expectSteps(page, scrambled)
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

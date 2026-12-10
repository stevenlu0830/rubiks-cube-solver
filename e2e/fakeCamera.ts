import { expect, type Page } from '@playwright/test'
import { Quaternion } from 'three'
import { cubeOf } from '../src/cube/puzzle.ts'
import type { CubeState } from '../src/cube/state.ts'
import { turnCells } from '../src/scan/turnedSides.ts'
import { shownPart, type Rect } from '../src/scan/viewfinder.ts'
import { STICKER_COLORS } from '../src/view/colors.ts'
import type { SwipeDirection } from '../src/view/gestures.ts'
import { frontCells, turnBySwipe } from '../src/view/orientation.ts'
import {
  pyraminxFrontCells,
  turnPyraminxBySwipe,
  turnTriangles,
} from '../src/scan/pyraminxSides.ts'

/**
 * Runs in the page before it loads: swaps the camera for a drawing, so
 * tests can scan without one. Chromium has its own fake camera, but it's
 * switched on with a Chromium-only flag; this works the same in WebKit too.
 * With `refuseFirst`, the first request is refused, as if the user said no.
 * `facing` is which way the camera says it faces: a phone's back camera,
 * or one facing the user, like a laptop's.
 */
export function fakeCamera({
  refuseFirst = false,
  facing = 'environment',
}: { refuseFirst?: boolean; facing?: 'environment' | 'user' } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 480
  const context = canvas.getContext('2d')!
  /**
   * A side of a cube to show, if any: where in the picture, and its colours
   * (9, 4 for a 2x2, 16 for a 4x4 or 25 for a 5x5). Or a side of a
   * Pyraminx: its 9 triangles, in the triangle guide's box.
   */
  let side: { area: Rect; colors: string[]; triangles: boolean } | null = null
  const draw = () => {
    // Until a side is shown: a plain wall, which Auto photo won't take.
    context.fillStyle = '#777'
    context.fillRect(0, 0, 640, 480)
    if (!side) return
    // Black plastic, with a sticker in each square.
    const { area, colors, triangles } = side
    if (triangles) {
      drawTriangles(area, colors)
      return
    }
    const across = Math.round(Math.sqrt(colors.length)) // squares each way
    const size = area.width / across
    context.fillStyle = '#111'
    context.fillRect(area.x, area.y, area.width, area.height)
    colors.forEach((color, n) => {
      context.fillStyle = color
      context.fillRect(
        area.x + (n % across) * size + size * 0.08,
        area.y + Math.floor(n / across) * size + size * 0.08,
        size * 0.84,
        size * 0.84,
      )
    })
  }
  /**
   * A Pyraminx's side: a black triangle, corner on top, filling the box,
   * with each of its 9 triangles in a sticker a little smaller, as the
   * squares are. (Numbered as in src/pyraminx/pyraminx.ts; see
   * pyraminxTriangle in this file.)
   */
  function drawTriangles(area: Rect, colors: string[]) {
    const point = ([x, y]: number[]) =>
      [area.x + x * area.width, area.y + y * area.height] as const
    const fill = (corners: number[][], color: string) => {
      context.fillStyle = color
      context.beginPath()
      corners.map(point).forEach(([x, y], i) => {
        if (i === 0) context.moveTo(x, y)
        else context.lineTo(x, y)
      })
      context.fill()
    }
    fill(
      [
        [0.5, 0],
        [0, 1],
        [1, 1],
      ],
      '#111',
    )
    colors.forEach((color, n) => {
      // Its corners, as shares of the box, a third of a side apart.
      const row = Math.floor(Math.sqrt(n))
      const along = n - row * row
      const m = Math.floor(along / 2)
      const at = (i: number, j: number) => [0.5 - i / 6 + j / 6, (i + j) / 3]
      const corners =
        along % 2 === 0
          ? [at(row - m, m), at(row + 1 - m, m), at(row - m, m + 1)]
          : [at(row - m, m), at(row - m - 1, m + 1), at(row - m, m + 1)]
      const middle = [0, 1].map(
        (k) => (corners[0][k] + corners[1][k] + corners[2][k]) / 3,
      )
      fill(
        corners.map((corner) =>
          corner.map((value, k) => middle[k] + (value - middle[k]) * 0.8),
        ),
        color,
      )
    })
  }
  draw()
  // A canvas only sends a new picture when it's drawn on, so keep drawing.
  setInterval(draw, 100)

  let refusals = refuseFirst ? 1 : 0
  const streams: MediaStream[] = []
  Object.assign(window, {
    fakeCameraStreams: streams,
    showFakeSide: (area: Rect, colors: string[], triangles = false) => {
      side = { area, colors, triangles }
      draw()
    },
  })
  // On the prototype, not navigator.mediaDevices itself: WebKit swaps that
  // object for a new one after this script has run.
  MediaDevices.prototype.getUserMedia = async () => {
    if (refusals-- > 0) throw new DOMException('No', 'NotAllowedError')
    const stream = canvas.captureStream()
    for (const track of stream.getVideoTracks()) {
      const settings = track.getSettings.bind(track)
      track.getSettings = () => ({ ...settings(), facingMode: facing })
    }
    streams.push(stream)
    return stream
  }
}

/** True once every stream the fake camera handed out has been switched off. */
export function cameraIsOff(page: Page) {
  return page.evaluate(() =>
    (
      window as unknown as { fakeCameraStreams: MediaStream[] }
    ).fakeCameraStreams
      .flatMap((stream) => stream.getTracks())
      .every((track) => track.readyState === 'ended'),
  )
}

/** How wide the pictures showing in the viewfinder are: 0 until they arrive. */
export function pictureWidth(page: Page) {
  return page
    .locator('video')
    .evaluate((video: HTMLVideoElement) => video.videoWidth)
}

/**
 * The middle of each of a Pyraminx side's 9 triangles, as shares of the
 * triangle guide's box: corner on top, then rows of 3 and 5.
 */
const TRIANGLE_MIDDLES: readonly (readonly [number, number])[] = [
  [3 / 6, 2 / 9],
  [2 / 6, 5 / 9],
  [3 / 6, 4 / 9],
  [4 / 6, 5 / 9],
  [1 / 6, 8 / 9],
  [2 / 6, 7 / 9],
  [3 / 6, 8 / 9],
  [4 / 6, 7 / 9],
  [5 / 6, 8 / 9],
]

/**
 * Holds a side of a cube in these colours (CSS colours, row by row from the
 * top left: 9 for a 3x3, 4 for a 2x2, 16 for a 4x4, 25 for a 5x5) up to the
 * fake camera, lined up with the guide on screen. With `triangles`, a side
 * of a Pyraminx: its 9 triangles, corner on top first.
 */
export async function showSide(
  page: Page,
  colors: string[],
  { triangles = false }: { triangles?: boolean } = {},
) {
  const [video, guide] = await Promise.all([
    page.locator('video').boundingBox(),
    page.locator('.scan-guide').boundingBox(),
  ])
  if (!video || !guide) throw new Error('The camera is not on screen')
  const area = shownPart(
    {
      x: guide.x - video.x,
      y: guide.y - video.y,
      width: guide.width,
      height: guide.height,
    },
    video,
    { width: 640, height: 480 },
  )
  await page.evaluate(
    ([area, colors, triangles]) =>
      (
        window as unknown as {
          showFakeSide: (
            area: Rect,
            colors: string[],
            triangles: boolean,
          ) => void
        }
      ).showFakeSide(area, colors, triangles),
    [area, colors, triangles] as const,
  )
  // Wait for the camera's picture to catch up: the middle of every square
  // shows its colour.
  const middles = colors.map((_, n) => {
    if (triangles) {
      const [x, y] = TRIANGLE_MIDDLES[n]
      return [area.x + x * area.width, area.y + y * area.height]
    }
    const across = Math.round(Math.sqrt(colors.length))
    const size = area.width / across
    return [
      area.x + ((n % across) + 0.5) * size,
      area.y + (Math.floor(n / across) + 0.5) * size,
    ]
  })
  await page.waitForFunction(
    ([middles, colors]) => {
      const video = document.querySelector('video')!
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1
      const context = canvas.getContext('2d')!
      return colors.every((color, n) => {
        const [x, y] = middles[n]
        context.drawImage(video, x, y, 1, 1, 0, 0, 1, 1)
        const [r, g, b] = context.getImageData(0, 0, 1, 1).data
        context.fillStyle = color
        context.fillRect(0, 0, 1, 1)
        const [er, eg, eb] = context.getImageData(0, 0, 1, 1).data
        return Math.abs(r - er) + Math.abs(g - eg) + Math.abs(b - eb) < 30
      })
    },
    [middles, colors] as const,
  )
}

/**
 * What each instruction asks a person to do with their real cube, as
 * swipes: turns about their own left-right and up-down, whichever way the
 * camera faces.
 */
export const INSTRUCTIONS: [RegExp, SwipeDirection[]][] = [
  [/^Turn your cube to the left/, ['left']],
  [/^Turn your cube to the right/, ['right']],
  [/^Tip the top of your cube away from you/, ['up']],
  [/^Tip the top of your cube towards you/, ['down']],
  [/^Turn your cube around/, ['left', 'left']],
]

/** What each instruction asks a person to do with their real Pyraminx, as swipes. */
export const PYRAMINX_INSTRUCTIONS: [RegExp, SwipeDirection[]][] = [
  [/^Turn your Pyraminx to the left/, ['left']],
  [/^Turn your Pyraminx to the right/, ['right']],
  [/^Turn your Pyraminx over/, ['up']],
]

/**
 * Scans all four sides of `pyraminx` with the fake camera (a phone's back
 * camera), holding the pretend real Pyraminx the same way as the 3D one to
 * start with and turning it as each "Next side" instruction says. Auto
 * photo takes each photo. Returns what each instruction said.
 * `firstSideTurned`: hold the first side this many thirds of a turn
 * round, as if by mistake.
 */
export async function scanEveryPyraminxSide(
  page: Page,
  pyraminx: CubeState,
  { firstSideTurned = 0 }: { firstSideTurned?: number } = {},
): Promise<string[]> {
  let holding = new Quaternion()
  const said: string[] = []
  for (let side = 1; side <= 4; side++) {
    const cells = pyraminxFrontCells(holding)
    const colors = (
      side === 1 ? turnTriangles(cells, firstSideTurned) : cells
    ).map((cell) => STICKER_COLORS[pyraminx[cell]!])
    await showSide(page, colors, { triangles: true })
    await expect(page.getByText(`${side} of 4 sides`)).toBeVisible()
    await expect(page.locator('.scan-dot')).toHaveCount(9)
    if (side === 4) return said

    await page.getByRole('button', { name: 'Next side ›' }).click()
    const instruction = (await page.locator('.scan-instruction').textContent())!
    said.push(instruction)
    const [, swipes] = PYRAMINX_INSTRUCTIONS.find(([pattern]) =>
      pattern.test(instruction),
    )!
    holding = swipes.reduce(turnPyraminxBySwipe, holding)
  }
  return said
}

/**
 * Scans all six sides of `cube` with the fake camera (whose camera is a
 * phone's back camera), holding the pretend real cube the same way as the
 * 3D one to start with and turning it as each "Next side" instruction says.
 * Auto photo takes each photo. `firstSideTurned`: hold the first side this
 * many quarter turns round, as if by mistake.
 */
export async function scanEverySide(
  page: Page,
  cube: CubeState,
  { firstSideTurned = 0 }: { firstSideTurned?: number } = {},
) {
  const puzzle = cubeOf(cube)
  let holding = new Quaternion()
  for (let side = 1; side <= 6; side++) {
    const colors = frontCells(holding, puzzle).map(
      (cell) => STICKER_COLORS[cube[cell]!],
    )
    await showSide(
      page,
      side === 1 ? turnCells(colors, firstSideTurned) : colors,
    )
    await expect(page.getByText(`${side} of 6 sides`)).toBeVisible()
    await expect(page.locator('.scan-dot')).toHaveCount(puzzle.cellsPerFace)
    if (side === 6) return

    await page.getByRole('button', { name: 'Next side ›' }).click()
    const said = await page.locator('.scan-instruction').textContent()
    const [, swipes] = INSTRUCTIONS.find(([pattern]) => pattern.test(said!))!
    holding = swipes.reduce(turnBySwipe, holding)
  }
}

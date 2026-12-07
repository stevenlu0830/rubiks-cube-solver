import { expect, type Page } from '@playwright/test'
import { PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { stickersOf } from '../src/cube/geometry.ts'
import { PUZZLE_3X3, type CubePuzzle } from '../src/cube/puzzle.ts'
import { COLORS, type Color, type CubeState } from '../src/cube/state.ts'
import {
  CAMERA_FOV,
  cubeCamera,
  placeCamera,
  type CameraSetup,
} from '../src/view/camera.ts'
import type { SwipeDirection } from '../src/view/gestures.ts'
import { CUBIE_SIZE } from '../src/view/layout.ts'
import { CUBE_SWIPES } from '../src/view/orientation.ts'
import { turnBy, type SwipeTurns } from '../src/view/swipeTurns.ts'

/** What a painter needs to know about a puzzle's shape to paint it in 3D. */
export interface PaintableShape {
  camera: CameraSetup
  swipes: SwipeTurns
  /** Where each cell's sticker is (its middle) and which way it faces, unturned. */
  stickers: readonly { centre: Vector3; normal: Vector3 }[]
  colors: readonly Color[]
  /** Turns that, between them, bring every face into view. */
  tour: readonly (SwipeDirection | null)[]
  /** How long a swipe's turn takes, with time to spare. */
  settleMs: number
  /** Stickers seen more edge-on than this are skipped: they're hard to hit. */
  minFacing: number
}

/**
 * Paints a puzzle in 3D the way a person would: picks a colour, taps
 * stickers, swipes to see the other sides. It keeps track of how the
 * puzzle is turned, using the app's own camera and swipe code, to work out
 * where on screen each sticker is.
 */
export class PuzzlePainter {
  /** How the puzzle is turned on screen right now. */
  orientation = new Quaternion()
  private readonly page: Page
  private readonly shape: PaintableShape

  constructor(page: Page, shape: PaintableShape) {
    this.page = page
    this.shape = shape
  }

  /** Paints every cell that has a colour in `cube`; blank (null) ones are left alone. */
  async paint(cube: CubeState) {
    await this.waitUntilSized()
    const left = new Set([...cube.keys()].filter((cell) => cube[cell] !== null))
    for (const swipe of this.shape.tour) {
      if (swipe) await this.swipe(swipe)
      const onScreen = await this.stickersOnScreen()
      for (const color of this.shape.colors) {
        const cells = [...left].filter(
          (cell) => cube[cell] === color && onScreen.has(cell),
        )
        if (cells.length === 0) continue
        await this.page
          .getByRole('button', { name: new RegExp(`^${color},`) })
          .click()
        for (const cell of cells) {
          const { x, y } = onScreen.get(cell)!
          await this.page.touchscreen.tap(x, y)
          left.delete(cell)
        }
      }
    }
    if (left.size > 0) throw new Error(`Never saw cells ${[...left]}`)
  }

  /** Drags a finger (well, a mouse) across the middle of the puzzle. */
  async swipe(direction: SwipeDirection) {
    const box = await this.canvasBox()
    const [dx, dy] = {
      left: [-1, 0],
      right: [1, 0],
      up: [0, -1],
      down: [0, 1],
    }[direction].map((unit) => unit * 50)
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await this.page.mouse.move(x - dx, y - dy)
    await this.page.mouse.down()
    await this.page.mouse.move(x + dx, y + dy, { steps: 5 })
    await this.page.mouse.up()
    this.orientation = turnBy(this.shape.swipes, this.orientation, direction)
    await this.page.waitForTimeout(this.shape.settleMs)
  }

  /** Where each sticker facing the camera shows on the page, in CSS pixels. */
  private async stickersOnScreen() {
    const box = await this.canvasBox()
    // The same camera as the app's CameraFit.
    const aspect = box.width / box.height
    const camera = new PerspectiveCamera(CAMERA_FOV, aspect, 0.1, 100)
    placeCamera(camera, this.shape.camera, aspect)

    const found = new Map<number, { x: number; y: number }>()
    this.shape.stickers.forEach(({ centre, normal }, cell) => {
      const facing = normal.clone().applyQuaternion(this.orientation)
      if (facing.dot(this.shape.camera.direction) < this.shape.minFacing) return
      const onScreen = centre
        .clone()
        .applyQuaternion(this.orientation)
        .project(camera)
      found.set(cell, {
        x: box.x + ((onScreen.x + 1) / 2) * box.width,
        y: box.y + ((1 - onScreen.y) / 2) * box.height,
      })
    })
    return found
  }

  /**
   * The 3D view starts at a placeholder size and is resized to fill its
   * space a moment later; positions worked out before then would be wrong.
   */
  private async waitUntilSized() {
    const stage = this.page.getByRole('main')
    await expect
      .poll(async () => {
        const [canvas, space] = [
          await this.canvasBox(),
          await stage.boundingBox(),
        ]
        return canvas.width === space?.width && canvas.height === space.height
      })
      .toBe(true)
    // Let the camera move back to fit and the puzzle be drawn at that size.
    await this.page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    )
  }

  private async canvasBox() {
    const box = await this.page.locator('canvas').boundingBox()
    if (!box) throw new Error('The 3D view is not on screen')
    return box
  }
}

/**
 * Paints the 3D cube (a 3x3 unless told otherwise) the way a person
 * would: see PuzzlePainter.
 */
export class CubePainter extends PuzzlePainter {
  constructor(page: Page, puzzle: CubePuzzle = PUZZLE_3X3) {
    super(page, {
      camera: cubeCamera(puzzle),
      swipes: CUBE_SWIPES,
      stickers: stickersOf(puzzle).map(({ position, normal }) => ({
        centre: new Vector3(...position).addScaledVector(
          new Vector3(...normal),
          CUBIE_SIZE / 2,
        ),
        normal: new Vector3(...normal),
      })),
      colors: COLORS,
      // Front, right and top; then back and left; then bottom.
      tour: [null, 'left', 'left', 'up'],
      settleMs: 400,
      minFacing: 0.3,
    })
  }
}

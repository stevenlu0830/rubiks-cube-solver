import { Matrix4, Quaternion, Vector3 } from 'three'
import {
  faceNormal,
  snapToGrid,
  stickerIndexAt,
  stickersOf,
} from '../cube/geometry.ts'
import { perCube, PUZZLE_3X3, cubeOf, type CubePuzzle } from '../cube/puzzle.ts'
import { cellIndex, FACES, type Face } from '../cube/state.ts'
import type { SwipeDirection } from './gestures.ts'
import { turnBy, type SwipeTurn, type SwipeTurns } from './swipeTurns.ts'

/**
 * Which way round the 3D cube is shown. This only turns the picture: the
 * cells and their colours never change, which is why painting still works
 * after any number of turns.
 *
 * Orientations are stored as quaternions, three.js's way of describing a
 * rotation. A cube turned only in quarter turns can sit in exactly 24 ways
 * (6 faces that can point at you × 4 ways to spin it), so after every turn
 * the result is snapped to the nearest of those 24. Otherwise tiny rounding
 * errors from each turn would pile up and the cube would slowly go crooked.
 */

const UP_AXIS = new Vector3(0, 1, 0)
const RIGHT_AXIS = new Vector3(1, 0, 0)
/** How long a swipe's quarter turn of the whole cube takes to animate. */
const QUARTER_TURN_MS = 250
const quarter = (axis: Vector3, clockwise: boolean): SwipeTurn => ({
  steps: [{ axis, angle: clockwise ? -Math.PI / 2 : Math.PI / 2 }],
  durationMs: QUARTER_TURN_MS,
})

/**
 * Each swipe turns the whole cube a quarter turn about the screen's
 * vertical or horizontal axis, matching cube notation:
 * - left = y: clockwise seen from above, so the right face comes to the front
 * - right = y': the left face comes to the front
 * - up = x: like an R turn, so the bottom face comes to the front
 * - down = x': the top face comes to the front
 */
export const CUBE_SWIPES: SwipeTurns = {
  turns: {
    left: quarter(UP_AXIS, true),
    right: quarter(UP_AXIS, false),
    up: quarter(RIGHT_AXIS, true),
    down: quarter(RIGHT_AXIS, false),
  },
  snap: (rotation) => snapToCubeOrientation(rotation),
}

/** The orientation after a swipe, snapped exactly to one of the 24. */
export function turnBySwipe(
  current: Quaternion,
  direction: SwipeDirection,
): Quaternion {
  return turnBy(CUBE_SWIPES, current, direction)
}

/**
 * Rounds an almost-exact quarter-turn rotation to the exact one. For such
 * rotations every entry of the rotation matrix is -1, 0 or 1.
 */
export function snapToCubeOrientation(rotation: Quaternion): Quaternion {
  const matrix = new Matrix4().makeRotationFromQuaternion(rotation)
  matrix.fromArray(matrix.elements.map((value) => Math.round(value)))
  return new Quaternion().setFromRotationMatrix(matrix)
}

/** Which of the cube's faces points towards `direction` when shown in this orientation. */
export function faceTowards(orientation: Quaternion, direction: Vector3): Face {
  return FACES.find((face) => {
    const normal = new Vector3(...faceNormal(face)).applyQuaternion(orientation)
    return normal.dot(direction) > 0.9
  })!
}

/** The face nearest the viewer: the one facing out of the screen. */
export function frontFace(orientation: Quaternion): Face {
  return faceTowards(orientation, new Vector3(0, 0, 1))
}

/** The face on top. */
export function topFace(orientation: Quaternion): Face {
  return faceTowards(orientation, UP_AXIS)
}

/** Where a side of the cube is as seen on screen. */
export type ScreenSide = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'

const SCREEN_SIDES: readonly [ScreenSide, Vector3][] = [
  ['front', new Vector3(0, 0, 1)],
  ['back', new Vector3(0, 0, -1)],
  ['left', new Vector3(-1, 0, 0)],
  ['right', new Vector3(1, 0, 0)],
  ['top', new Vector3(0, 1, 0)],
  ['bottom', new Vector3(0, -1, 0)],
]

/**
 * Where `face` of the cube is when it's shown in this orientation: on a 2x2,
 * whose sides have no centre colour to name them by, it's how they're named.
 */
export function screenSideOf(orientation: Quaternion, face: Face): ScreenSide {
  return SCREEN_SIDES.find(
    ([, direction]) => faceTowards(orientation, direction) === face,
  )![0]
}

/**
 * The cells as the user sees them on screen: cell U4 is whatever centre is
 * on top right now, F4 whatever centre faces them, and so on. The solver is
 * given the cube this way, so its moves (R, U, …) mean the sides the user
 * actually sees, and the user can hold their real cube the same way. Works
 * for any cube (see cubeOf).
 */
export function cubeAsShown<T>(
  cube: readonly T[],
  orientation: Quaternion,
): T[] {
  const puzzle = cubeOf(cube)
  const turnBack = orientation.clone().invert()
  return stickersOf(puzzle).map(({ position, normal }) => {
    // Turn this spot on the screen back to where it is on the unturned cube.
    const from = new Vector3(...position).applyQuaternion(turnBack)
    const facing = new Vector3(...normal).applyQuaternion(turnBack)
    return cube[
      stickerIndexAt(
        snapToGrid(from.toArray()),
        snapToGrid(facing.toArray()),
        puzzle,
      )
    ]
  })
}

/** Each cell's own number: cubeAsShown on these says which cell shows where. */
const cellNumbers = perCube((puzzle) =>
  Array.from({ length: puzzle.cellCount }, (_, cell) => cell),
)

/**
 * The cells on the side facing the viewer (9 on a 3x3, 4 on a 2x2, 16 on
 * a 4x4, 25 on a 5x5), in the order a photo of that side reads them: row by row from
 * the top left, as seen on screen.
 */
export function frontCells(
  orientation: Quaternion,
  puzzle: CubePuzzle = PUZZLE_3X3,
): number[] {
  return cubeAsShown(cellNumbers(puzzle), orientation).slice(
    cellIndex('F', 0, puzzle),
    cellIndex('F', puzzle.cellsPerFace, puzzle),
  )
}

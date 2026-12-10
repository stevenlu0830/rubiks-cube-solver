/**
 * Scanning a Pyraminx: its four sides, one photo each, the way a cube's six
 * are scanned (see sides.ts and turnedSides.ts), with triangles for squares.
 *
 * A Pyraminx's faces are named F, L, R and D, like four of a cube's sides,
 * so its photos are kept in the same ScannedSides. Each photo fills the
 * face towards the user, as the 3D Pyraminx shows it, read with the corner
 * on top first (see pyraminx/pyraminx.ts for how a face's triangles are
 * numbered).
 */

import type { Quaternion } from 'three'
import { PYRAMINX } from '../cube/puzzle.ts'
import type { Cell, Face } from '../cube/state.ts'
import {
  frontFace,
  PYRAMINX_SWIPES,
  pyraminxAsShown,
} from '../pyraminx/orientation.ts'
import {
  faceAndTriangle,
  PYRAMINX_FACE_NAMES,
  PYRAMINX_FACES,
  triangleCornerShares,
} from '../pyraminx/pyraminx.ts'
import { validatePyraminx } from '../pyraminx/validate.ts'
import type { SwipeDirection } from '../view/gestures.ts'
import { turnBy } from '../view/swipeTurns.ts'
import { classifySides, type Classified } from './classify.ts'
import type { Lab } from './colorSpace.ts'
import { settlePyraminxCloseCalls } from './pyraminxCloseCalls.ts'
import { lookAlikeSide, type Fixes, type ScannedSides } from './sides.ts'
import { TurnAnswers, turnSides, type SideTurns } from './turnedSides.ts'

const ALL_CELLS = Array.from({ length: PYRAMINX.cellCount }, (_, cell) => cell)

/**
 * The cells of the face towards the user, in photo order: the corner on
 * top first, then rows of 3 and 5 from the left.
 */
export function pyraminxFrontCells(orientation: Quaternion): number[] {
  return pyraminxAsShown(ALL_CELLS, orientation).slice(0, PYRAMINX.cellsPerFace)
}

/**
 * Where a face is on screen now, to name it to the user: "front", "left",
 * "right" or "bottom". A Pyraminx's sides have no centre to name them by,
 * as a 2x2's haven't.
 */
export function pyraminxScreenSideOf(
  orientation: Quaternion,
  face: Face,
): string {
  const shown = pyraminxAsShown(ALL_CELLS, orientation)
  const place = PYRAMINX_FACES.find(
    (_, i) => faceAndTriangle(shown[i * PYRAMINX.cellsPerFace]).face === face,
  )
  return place ? PYRAMINX_FACE_NAMES[place] : face
}

/**
 * For a side turned a third of a turn clockwise: which triangle of the
 * side each triangle of the photo now shows. Turning it moves what was at
 * the bottom left corner to the top, the top to the bottom right, and the
 * bottom right to the bottom left, so the photo's top shows what was the
 * bottom left tip (triangle 4), and so on.
 */
const THIRD_TURN: readonly number[] = (() => {
  // Each triangle's corners, as shares of the face's top, left and right
  // corners (F's are U, L and R, the first three).
  const cornersOf = (n: number) =>
    triangleCornerShares('F', n).map((shares) => shares.slice(0, 3))
  const key = (corners: readonly (readonly number[])[]) =>
    corners
      .map((point) => point.join())
      .sort()
      .join(' ')
  const byCorners = new Map(
    Array.from({ length: 9 }, (_, n) => [key(cornersOf(n)), n]),
  )
  // A third of a turn back: what's at the top now was at the left, and so on.
  return Array.from({ length: 9 }, (_, n) =>
    byCorners.get(
      key(cornersOf(n).map(([top, left, right]) => [right, top, left])),
    )!,
  )
})()

/**
 * A photo's cells (see ScannedSide), for the side turned this many thirds
 * of a turn clockwise, as turnCells does for a cube's quarter turns. Works
 * on anything listed in photo order, such as the colours read.
 */
export function turnTriangles<T>(cells: readonly T[], thirds: number): T[] {
  let turned = [...cells]
  for (let i = 0; i < thirds % 3; i++) {
    const before = turned
    turned = THIRD_TURN.map((from) => before[from])
  }
  return turned
}

/** A photo turned each of the 3 ways it could have been held. */
const waysRound = <T>(cells: readonly T[]): T[][] =>
  [0, 1, 2].map((thirds) => turnTriangles(cells, thirds))

/**
 * Names every scanned triangle at once, by cell, as readScannedCube does:
 * all the sides, and the "9 of each colour" rule, help with each (see
 * classifySides), never changing the ones in `fixes`. Once all four sides
 * are in, its close calls are settled by the Pyraminx's checks (see
 * pyraminxCloseCalls.ts), unless a side looks photographed turned.
 */
export function readScannedPyraminx(
  sides: ScannedSides,
  fixes: Fixes = {},
): ReadonlyMap<number, Classified> {
  const faces = PYRAMINX_FACES.filter((face) => sides[face])
  if (faces.length === 0) return new Map()
  const named = classifySides(
    faces.map((face) => sides[face]!.readings),
    {
      fixed: faces.map((face) =>
        sides[face]!.cells.map((cell) => fixes[cell] ?? null),
      ),
      puzzle: PYRAMINX,
    },
  )
  const pyraminx = new Map<number, Classified>()
  faces.forEach((face, i) =>
    sides[face]!.cells.forEach((cell, n) => pyraminx.set(cell, named[i][n])),
  )
  if (findTurnedPyraminxSides(sides, pyraminx)) return pyraminx
  return settlePyraminxCloseCalls(pyraminx)
}

/**
 * The side already scanned that this photo looks like a second photo of,
 * if any, as repeatedSide (sides.ts) says for a 2x2: every triangle reads
 * almost the same as that side's, with the photo turned any of the 3 ways.
 * With no centre to go by, this is only "looks like".
 */
export function repeatedPyraminxSide(
  sides: ScannedSides,
  face: Face,
): Face | null {
  const side = sides[face]
  if (!side) return null
  const others = PYRAMINX_FACES.filter(
    (other) => other !== face && sides[other],
  )
  if (others.length === 0) return null
  return lookAlikeSide(
    sides,
    side.readings,
    others,
    (readings: readonly Lab[]) => waysRound(readings),
  )
}

/**
 * Which swipe brings each other side to the front: every side is one swipe
 * away, as a Pyraminx has only four. Turning it left or right in your hand
 * is easier than turning it over, so those come first.
 */
const SWIPES: readonly SwipeDirection[] = ['left', 'right', 'up']

/**
 * The swipes that turn the Pyraminx to the next side to scan, as
 * nextSideTurns (sides.ts) does for a cube. From the start that's left,
 * left again, then turning it over: three turns in all. Empty when the
 * side in front still needs scanning; null once all four are done.
 */
export function nextPyraminxSideTurns(
  orientation: Quaternion,
  scanned: ReadonlySet<Face>,
): SwipeDirection[] | null {
  if (PYRAMINX_FACES.every((face) => scanned.has(face))) return null
  if (!scanned.has(frontFace(orientation))) return []
  const swipe = SWIPES.find(
    (direction) =>
      !scanned.has(frontFace(turnBy(PYRAMINX_SWIPES, orientation, direction))),
  )!
  return [swipe]
}

/** The orientation after a swipe, as the 3D Pyraminx turns. */
export function turnPyraminxBySwipe(
  orientation: Quaternion,
  direction: SwipeDirection,
): Quaternion {
  return turnBy(PYRAMINX_SWIPES, orientation, direction)
}

type TurnWords = Record<SwipeDirection, { turn: string; then: string }>

/**
 * How to turn a real Pyraminx the way these swipes turn the 3D one, with a
 * phone's back camera, as for a cube (see TURNS in sides.ts). Swiping up
 * or down both turn it over, so the bottom side faces you; the corner that
 * was at the back ends up on top (see FACE_CORNERS in pyraminx.ts).
 */
const TURNS: TurnWords = {
  left: {
    turn: 'turn your Pyraminx to the left',
    then: 'its right side faces you',
  },
  right: {
    turn: 'turn your Pyraminx to the right',
    then: 'its left side faces you',
  },
  up: {
    turn: 'turn your Pyraminx over',
    then: 'its bottom side faces you, with the corner that was at the back on top',
  },
  down: {
    turn: 'turn your Pyraminx over',
    then: 'its bottom side faces you, with the corner that was at the back on top',
  },
}

/**
 * The same with a camera facing you, like a laptop's: the side to
 * photograph faces the camera, so the corner at its back is the one
 * nearest you.
 */
const TURNS_FACING_YOU: TurnWords = {
  left: {
    turn: 'turn your Pyraminx to the left',
    then: 'the side on your left faces the camera',
  },
  right: {
    turn: 'turn your Pyraminx to the right',
    then: 'the side on your right faces the camera',
  },
  up: {
    turn: 'turn your Pyraminx over',
    then: 'its bottom side faces the camera, with the corner that was nearest you on top',
  },
  down: {
    turn: 'turn your Pyraminx over',
    then: 'its bottom side faces the camera, with the corner that was nearest you on top',
  },
}

/**
 * The swipes as an instruction for someone holding a real Pyraminx, e.g.
 * "Turn your Pyraminx to the left, so its right side faces you".
 * `facingYou`: the camera faces the user, like a laptop's.
 */
export function pyraminxTurnInstruction(
  swipes: readonly SwipeDirection[],
  { facingYou = false }: { facingYou?: boolean } = {},
): string {
  const words = facingYou ? TURNS_FACING_YOU : TURNS
  const text =
    swipes.length === 1
      ? `${words[swipes[0]].turn}, so ${words[swipes[0]].then}`
      : swipes.map((swipe) => words[swipe].turn).join(', then ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * Spotting a side photographed turned, as findTurnedSides (turnedSides.ts)
 * does for a cube: the real Pyraminx was held a third of a turn round from
 * the 3D one, so that photo's colours went on turned. Every triangle is
 * still the right colour, but the pieces no longer fit together. Every way
 * of turning the four photos (3 ways each: 3⁴ = 81) is put through the
 * Pyraminx's checks; the one that passes turning the fewest sides wins,
 * unless another ties with it. Null if it passes as it is, or until all
 * four are in.
 */
export function findTurnedPyraminxSides(
  sides: ScannedSides,
  named: ReadonlyMap<number, Classified>,
): SideTurns | null {
  if (!PYRAMINX_FACES.every((face) => sides[face])) return null
  /** Each side's colours in photo order, and its cells turned each of the 3 ways. */
  const photos = PYRAMINX_FACES.map((face) => {
    const { cells } = sides[face]!
    return {
      colors: cells.map((cell) => named.get(cell)!.color),
      turns: waysRound(cells),
    }
  })
  const turned = (turns: readonly number[]) => {
    const pyraminx = Array<Cell>(PYRAMINX.cellCount).fill(null)
    photos.forEach(({ colors, turns: cells }, side) =>
      cells[turns[side]].forEach((cell, n) => (pyraminx[cell] = colors[n])),
    )
    return pyraminx
  }

  const asIs = validatePyraminx(turned([0, 0, 0, 0]))
  // Turning a photo can't change how many of each colour there are.
  if (asIs.valid || asIs.problem === 'unpainted') return null
  if (asIs.problem === 'color-count') return null
  const answers = new TurnAnswers()
  for (let combination = 0; combination < 3 ** 4; combination++) {
    const turns = PYRAMINX_FACES.map(
      (_, side) => Math.floor(combination / 3 ** side) % 3,
    )
    const pyraminx = turned(turns)
    if (validatePyraminx(pyraminx).valid) answers.add(pyraminx, turns)
  }
  return answers.likeliest(PYRAMINX_FACES)
}

/**
 * The sides with these turned back, and any colours picked by hand moved
 * with their triangles (see turnSides).
 */
export function turnPyraminxSides(
  sides: ScannedSides,
  fixes: Fixes,
  turns: SideTurns,
): { sides: ScannedSides; fixes: Fixes } {
  return turnSides(sides, fixes, turns, turnTriangles)
}

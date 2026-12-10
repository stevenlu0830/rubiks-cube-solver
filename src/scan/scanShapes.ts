/**
 * What scanning needs to know about each shape of puzzle: a cube's six
 * square sides, or a Pyraminx's four triangular ones. The scan screen
 * (Scanner.tsx) works the same way for both through this: photograph the
 * side facing you, turn to the next, and fix anything that looks wrong.
 */

import type { Quaternion } from 'three'
import type { CubePuzzle, Puzzle } from '../cube/puzzle.ts'
import { centerOf, FACES, type Face } from '../cube/state.ts'
import { PYRAMINX_FACES } from '../pyraminx/pyraminx.ts'
import { frontFace as pyraminxFrontFace } from '../pyraminx/orientation.ts'
import type { SwipeDirection } from '../view/gestures.ts'
import {
  frontCells,
  frontFace,
  screenSideOf,
  turnBySwipe,
} from '../view/orientation.ts'
import type { Classified } from './classify.ts'
import {
  findTurnedPyraminxSides,
  nextPyraminxSideTurns,
  pyraminxFrontCells,
  pyraminxScreenSideOf,
  pyraminxTurnInstruction,
  readScannedPyraminx,
  repeatedPyraminxSide,
  turnPyraminxBySwipe,
  turnPyraminxSides,
} from './pyraminxSides.ts'
import { inspectSquares, inspectTriangles, type Pixels } from './sample.ts'
import type { Square } from './sample.ts'
import {
  nextSideTurns,
  readScannedCube,
  repeatedSide,
  turnInstruction,
  type Fixes,
  type ScannedSides,
} from './sides.ts'
import { findTurnedSides, turnSides, type SideTurns } from './turnedSides.ts'

/** How a side's photo is cut up: a grid of squares, `size` each way, or a Pyraminx's 9 triangles. */
export type Guide = { shape: 'squares'; size: number } | { shape: 'triangles' }

export interface ScanShape {
  /** Its sides, by the faces they fill. A Pyraminx's F, L, R and D are named like four of a cube's. */
  faces: readonly Face[]
  /** The puzzle in words: "cube" or "Pyraminx". */
  noun: string
  /** How many sides, in words: "six" or "four". */
  sideCount: string
  /** What a photo is cut into, in words: "square" or "triangle". */
  piece: string
  guide: Guide
  /** How to hold the first side up to the camera. */
  holdUp: string
  /** Each square's name, in photo order, for screen readers: "top left", or "row 2, triangle 3". */
  squareNames: readonly string[]
  /** A square by its name, mid-sentence: "the top left square", "triangle 3 in row 2". */
  theSquare: (name: string) => string
  /** How many squares are in each row of a photo, from the top. */
  rows: readonly number[]
  /** Which square of a photo is a centre that stays put, naming its side; null without one. */
  center: number | null
  /** Reads a side's squares from what grabFrame copied. */
  inspect: (pixels: Pixels) => Square[]
  /** The face towards the user, which the next photo fills. */
  frontFace: (orientation: Quaternion) => Face
  /** Its cells, in photo order. */
  frontCells: (orientation: Quaternion) => number[]
  /** Names every square scanned so far (see readScannedCube). */
  read: (sides: ScannedSides, fixes: Fixes) => ReadonlyMap<number, Classified>
  /** The side already scanned that this side's photo looks like a second one of (see repeatedSide). */
  repeatedSide: (sides: ScannedSides, face: Face) => Face | null
  /** The swipes to the next side to scan (see nextSideTurns). */
  nextSideTurns: (
    orientation: Quaternion,
    scanned: ReadonlySet<Face>,
  ) => SwipeDirection[] | null
  /** The orientation after a swipe. */
  turnBySwipe: (
    orientation: Quaternion,
    direction: SwipeDirection,
  ) => Quaternion
  /** The swipes in words, for someone holding the real puzzle (see turnInstruction). */
  turnInstruction: (
    swipes: readonly SwipeDirection[],
    options: { facingYou: boolean },
  ) => string
  /** The sides that look photographed turned (see findTurnedSides). */
  findTurnedSides: (
    sides: ScannedSides,
    named: ReadonlyMap<number, Classified>,
  ) => SideTurns | null
  /** The sides with those turned back (see turnSides). */
  turnSides: (
    sides: ScannedSides,
    fixes: Fixes,
    turns: SideTurns,
  ) => { sides: ScannedSides; fixes: Fixes }
  /** Where a side is on screen now, to name it: "left". */
  screenSideOf: (orientation: Quaternion, face: Face) => string
}

/** A bigger cube's squares, too many to name by words alone: by row and column, counted from the top left. */
function byRowAndColumn(size: number): string[] {
  return Array.from(
    { length: size * size },
    (_, n) => `row ${Math.floor(n / size) + 1}, column ${(n % size) + 1}`,
  )
}

/**
 * The squares of a side, by name, for screen readers: a 3x3's 9, a 2x2's
 * 4, a 4x4's 16 or a 5x5's 25 (see byRowAndColumn).
 */
const SQUARE_NAMES: Record<CubePuzzle['size'], readonly string[]> = {
  3: [
    'top left',
    'top',
    'top right',
    'left',
    'centre',
    'right',
    'bottom left',
    'bottom',
    'bottom right',
  ],
  2: ['top left', 'top right', 'bottom left', 'bottom right'],
  4: byRowAndColumn(4),
  5: byRowAndColumn(5),
}

/**
 * A Pyraminx's triangles, by name: the one at the top, then by row and
 * where along it, from the left (rows of 3 and 5).
 */
const TRIANGLE_NAMES: readonly string[] = [
  'top',
  ...[1, 2, 3].map((along) => `row 2, triangle ${along}`),
  ...[1, 2, 3, 4, 5].map((along) => `row 3, triangle ${along}`),
]

function cubeShape(puzzle: CubePuzzle): ScanShape {
  return {
    faces: FACES,
    noun: 'cube',
    sideCount: 'six',
    piece: 'square',
    guide: { shape: 'squares', size: puzzle.size },
    holdUp: 'Hold any side of your cube up to the camera so it fills the grid',
    squareNames: SQUARE_NAMES[puzzle.size],
    theSquare: (name) =>
      name.startsWith('row') ? `the square in ${name}` : `the ${name} square`,
    rows: Array<number>(puzzle.size).fill(puzzle.size),
    center: puzzle.hasCenters ? centerOf(puzzle) : null,
    inspect: (pixels) => inspectSquares(pixels, puzzle.size),
    frontFace,
    frontCells: (orientation) => frontCells(orientation, puzzle),
    read: readScannedCube,
    repeatedSide,
    nextSideTurns,
    turnBySwipe,
    turnInstruction,
    findTurnedSides,
    turnSides: (sides, fixes, turns) => turnSides(sides, fixes, turns),
    screenSideOf,
  }
}

const PYRAMINX_SHAPE: ScanShape = {
  faces: PYRAMINX_FACES,
  noun: 'Pyraminx',
  sideCount: 'four',
  piece: 'triangle',
  guide: { shape: 'triangles' },
  holdUp:
    'Hold any side of your Pyraminx up to the camera, a corner on top, so it fills the triangle',
  squareNames: TRIANGLE_NAMES,
  theSquare: (name) => {
    const [row, triangle] = name.split(', ')
    return triangle ? `${triangle} in ${row}` : `the ${name} triangle`
  },
  rows: [1, 3, 5],
  center: null,
  inspect: inspectTriangles,
  frontFace: pyraminxFrontFace,
  frontCells: pyraminxFrontCells,
  read: readScannedPyraminx,
  repeatedSide: repeatedPyraminxSide,
  nextSideTurns: nextPyraminxSideTurns,
  turnBySwipe: turnPyraminxBySwipe,
  turnInstruction: pyraminxTurnInstruction,
  findTurnedSides: findTurnedPyraminxSides,
  turnSides: turnPyraminxSides,
  screenSideOf: pyraminxScreenSideOf,
}

const cubeShapes = new Map<CubePuzzle, ScanShape>()

/** How to scan this puzzle. */
export function scanShapeOf(puzzle: Puzzle): ScanShape {
  if (puzzle.shape === 'pyraminx') return PYRAMINX_SHAPE
  let shape = cubeShapes.get(puzzle)
  if (!shape) {
    shape = cubeShape(puzzle)
    cubeShapes.set(puzzle, shape)
  }
  return shape
}

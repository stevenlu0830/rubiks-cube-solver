import {
  COLORS,
  cubeOf,
  PUZZLE_3X3,
  type Color,
  type CubePuzzle,
  type Puzzle,
} from './puzzle.ts'

// Every colour a sticker can be: kept with the puzzles (see puzzle.ts), as
// each puzzle has its own, and offered here too as before.
export { COLORS, type Color }

/**
 * The cube as coloured cells: the app's single source of truth. A 3x3 has
 * 54 cells, as below; a 2x2 has 24, a 4x4 96 and a 5x5 150, in the same
 * order (see puzzle.ts).
 *
 * Faces come in the order U R F D L B (Up, Right, Front, Down, Left, Back),
 * 9 cells each, which is the order the Kociemba solver expects. Each face is
 * read left-to-right, top-to-bottom while looking straight at it from
 * outside, so the cells fold out into this net:
 *
 *              U0 U1 U2
 *              U3 U4 U5
 *              U6 U7 U8
 *    L0 L1 L2  F0 F1 F2  R0 R1 R2  B0 B1 B2
 *    L3 L4 L5  F3 F4 F5  R3 R4 R5  B3 B4 B5
 *    L6 L7 L8  F6 F7 F8  R6 R7 R8  B6 B7 B8
 *              D0 D1 D2
 *              D3 D4 D5
 *              D6 D7 D8
 *
 * Cell U0 is index 0, R0 is index 9, F0 is 18, D0 is 27, L0 is 36, B0 is 45.
 */

export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'] as const
export type Face = (typeof FACES)[number]

/** A cell's colour, or null while the user hasn't painted it yet. */
export type Cell = Color | null

/**
 * All the cells (54 on a 3x3, 24 on a 2x2, 96 on a 4x4, 150 on a 5x5),
 * indexed as described at the top of this file. A Pyraminx's 36 triangles
 * are kept in a list like this too, in their own order (see
 * pyraminx/pyraminx.ts).
 */
export type CubeState = readonly Cell[]

/** Which colour each face's centre has. */
export type ColorScheme = Readonly<Record<Face, Color>>

export const STANDARD_SCHEME: ColorScheme = {
  U: 'white',
  R: 'red',
  F: 'green',
  D: 'yellow',
  L: 'orange',
  B: 'blue',
}

/**
 * The colour on the opposite side of the cube, with the standard colours.
 * A 3x3's centres show which colours are opposite; a 2x2 has no centres,
 * so this is assumed (nearly every cube is coloured this way).
 */
export const OPPOSITE_COLOR: Readonly<Record<Color, Color>> = {
  white: 'yellow',
  yellow: 'white',
  red: 'orange',
  orange: 'red',
  green: 'blue',
  blue: 'green',
}

/** How many cells of each colour a real 3x3 has (see Puzzle for any cube). */
export const CELLS_PER_COLOR = PUZZLE_3X3.cellsPerColor

/**
 * Position of the centre square within a face, counted along each row (see
 * above), on a cube that has one that never moves (see Puzzle.hasCenters):
 * 4 of a 3x3's 0–8, 12 of a 5x5's 0–24. A 2x2 or 4x4 has none.
 */
export function centerOf(puzzle: CubePuzzle = PUZZLE_3X3): number {
  if (!puzzle.hasCenters) {
    throw new Error(`A ${puzzle.name} has no centre square that stays put`)
  }
  return (puzzle.cellsPerFace - 1) / 2
}

/** The index of cell `n` (counted along each row, see above) of a face. */
export function cellIndex(
  face: Face,
  n: number,
  puzzle: CubePuzzle = PUZZLE_3X3,
): number {
  return FACES.indexOf(face) * puzzle.cellsPerFace + n
}

/** The index of a face's centre square (see centerOf): U4 on a 3x3, U12 on a 5x5. */
export function centerCell(
  face: Face,
  puzzle: CubePuzzle = PUZZLE_3X3,
): number {
  return cellIndex(face, centerOf(puzzle), puzzle)
}

/** A puzzle with no cells painted: what the user starts from. Works for a Pyraminx too. */
export function emptyState(puzzle: Puzzle = PUZZLE_3X3): CubeState {
  return Array<Cell>(puzzle.cellCount).fill(null)
}

export function solvedState(
  scheme: ColorScheme = STANDARD_SCHEME,
  puzzle: CubePuzzle = PUZZLE_3X3,
): CubeState {
  return FACES.flatMap((face) =>
    Array<Cell>(puzzle.cellsPerFace).fill(scheme[face]),
  )
}

/** True when every face is painted in a single colour. */
export function isSolved(state: CubeState): boolean {
  const puzzle = cubeOf(state)
  return FACES.every((face) => {
    const first = state[cellIndex(face, 0, puzzle)]
    return (
      first !== null &&
      state
        .slice(
          cellIndex(face, 0, puzzle),
          cellIndex(face, puzzle.cellsPerFace, puzzle),
        )
        .every((c) => c === first)
    )
  })
}

/** How many cells are painted in each colour, on any puzzle. */
export function colorCounts(cube: CubeState): Record<Color, number> {
  const counts = Object.fromEntries(
    COLORS.map((color) => [color, 0]),
  ) as Record<Color, number>
  for (const cell of cube) {
    if (cell !== null) counts[cell]++
  }
  return counts
}

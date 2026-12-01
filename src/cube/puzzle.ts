/**
 * The puzzles the app knows, and the numbers that follow from each one's
 * shape and size. Code that works for any cube takes a CubePuzzle (or
 * works it out from how many cells a cube has, see cubeOf) instead of
 * assuming 3×3. The Pyraminx is a different shape altogether (see
 * pyraminx/pyraminx.ts), so code written for cubes asks for a CubePuzzle,
 * and TypeScript stops a Pyraminx from being handed to it by mistake.
 *
 * A 2x2 is a 3x3 without its middle layers: the same six faces in the same
 * order (see state.ts), but 4 cells per face instead of 9, and no centres.
 * Each face is still read left-to-right, top-to-bottom from outside, so a
 * 2x2's cells fold out into this net:
 *
 *           U0 U1
 *           U2 U3
 *    L0 L1  F0 F1  R0 R1  B0 B1
 *    L2 L3  F2 F3  R2 R3  B2 B3
 *           D0 D1
 *           D2 D3
 *
 * Cell U0 is index 0, R0 is 4, F0 is 8, D0 is 12, L0 is 16, B0 is 20.
 *
 * A 4x4 is the same again with 16 cells per face (U0 to U15, …), 96 in
 * all. It has four centre squares on each face, but they move about as the
 * inner layers turn, so like a 2x2 it has no fixed centre to say which
 * colour a face is.
 *
 * A 5x5 has 25 cells per face (U0 to U24, …), 150 in all. Like a 3x3, the
 * middle square of each face (U12, …) never moves, so it says which colour
 * that face is. The 8 squares around it move about, like a 4x4's centres.
 *
 * A Pyraminx has 4 triangular faces of 9 triangles each, 36 in all, in 4
 * colours.
 */

/**
 * Every colour a sticker can be, on any puzzle. A cube uses all six; a
 * Pyraminx uses four of them (see Puzzle.colors).
 */
export const COLORS = [
  'white',
  'yellow',
  'green',
  'blue',
  'red',
  'orange',
] as const
export type Color = (typeof COLORS)[number]

/** A Pyraminx's four colours, in the same order as COLORS. */
export const PYRAMINX_COLORS = [
  'yellow',
  'green',
  'blue',
  'red',
] as const satisfies readonly Color[]

export const CUBE_TYPES = ['2x2', '3x3', '4x4', '5x5'] as const
export type CubeType = (typeof CUBE_TYPES)[number]

/** Every puzzle the app knows, in the order the picker shows them. */
export const PUZZLE_TYPES = [...CUBE_TYPES, 'pyraminx'] as const
export type PuzzleType = (typeof PUZZLE_TYPES)[number]

/** What every puzzle has, whatever its shape. */
interface PuzzleBase {
  /** What the app calls it in addresses and saved data: '3x3', 'pyraminx'. */
  name: PuzzleType
  /** Its name on screen: '3x3', 'Pyraminx'. */
  label: string
  /** Squares (or triangles) on each face: 4, 9, 16 or 25 on a cube, 9 on a Pyraminx. */
  cellsPerFace: number
  /** Squares on the whole puzzle: 24, 54, 96 or 150 on a cube, 36 on a Pyraminx. */
  cellCount: number
  /** How many squares of each colour a real one has: one face's worth, 4, 9, 16, 25, or 9 on a Pyraminx. */
  cellsPerColor: number
  /** The colours its stickers come in: the palette offers these. */
  colors: readonly Color[]
}

/** A Rubik's cube of any size. */
export interface CubePuzzle extends PuzzleBase {
  shape: 'cube'
  name: CubeType
  /** Squares along each edge of a face: 2, 3, 4 or 5. */
  size: 2 | 3 | 4 | 5
  /**
   * Whether each face has a single centre square, which never moves, so the
   * centres say which colour each face is (see centerOf in state.ts). A
   * 3x3 and a 5x5 do. A 2x2 has none; a 4x4's four centre squares on each
   * face move about, so it counts as having none too.
   */
  hasCenters: boolean
}

/** The Pyraminx: a triangular pyramid (see pyraminx/pyraminx.ts). */
export interface PyraminxPuzzle extends PuzzleBase {
  shape: 'pyraminx'
  name: 'pyraminx'
}

export type Puzzle = CubePuzzle | PyraminxPuzzle

function cube(name: CubeType, size: CubePuzzle['size']): CubePuzzle {
  const cellsPerFace = size * size
  return {
    shape: 'cube',
    name,
    label: name,
    size,
    cellsPerFace,
    cellCount: 6 * cellsPerFace,
    cellsPerColor: cellsPerFace,
    colors: COLORS,
    hasCenters: size % 2 === 1,
  }
}

export const PUZZLE_2X2 = cube('2x2', 2)
export const PUZZLE_3X3 = cube('3x3', 3)
export const PUZZLE_4X4 = cube('4x4', 4)
export const PUZZLE_5X5 = cube('5x5', 5)

export const PYRAMINX: PyraminxPuzzle = {
  shape: 'pyraminx',
  name: 'pyraminx',
  label: 'Pyraminx',
  cellsPerFace: 9,
  cellCount: 36,
  cellsPerColor: 9,
  colors: PYRAMINX_COLORS,
}

/**
 * Each puzzle by its name. PUZZLES['3x3'] is known to be a cube, and
 * PUZZLES[name] for any name is a Puzzle of either shape.
 */
export const PUZZLES = {
  '2x2': PUZZLE_2X2,
  '3x3': PUZZLE_3X3,
  '4x4': PUZZLE_4X4,
  '5x5': PUZZLE_5X5,
  pyraminx: PYRAMINX,
} as const satisfies Readonly<Record<PuzzleType, Puzzle>>

/** The four cubes, smallest first. */
const CUBES: readonly CubePuzzle[] = CUBE_TYPES.map((name) => PUZZLES[name])

/**
 * Which puzzle a list of cells is for, told by how many there are: 24 for
 * a 2x2, 54 for a 3x3, 96 for a 4x4, 150 for a 5x5, 36 for a Pyraminx.
 * Works on colours, cell numbers, anything.
 */
export function puzzleOf(cells: { readonly length: number }): Puzzle {
  const found = Object.values(PUZZLES).find(
    ({ cellCount }) => cellCount === cells.length,
  )
  if (!found) throw new Error(`No puzzle has ${cells.length} cells`)
  return found
}

/**
 * Which cube a list of cells is for (see puzzleOf), for code that only
 * works on cubes. Throws for a Pyraminx's 36 cells.
 */
export function cubeOf(cells: { readonly length: number }): CubePuzzle {
  const puzzle = puzzleOf(cells)
  if (puzzle.shape !== 'cube') {
    throw new Error(`A ${puzzle.label} isn't a cube`)
  }
  return puzzle
}

/**
 * Which cube one side's worth of squares is from, told by how many there
 * are: 4 for a 2x2, 9 for a 3x3, 16 for a 4x4, 25 for a 5x5. Works on
 * colours, cell numbers, anything.
 *
 * Only for cubes: a side of a Pyraminx has 9 triangles too, so it would be
 * taken for a 3x3. Code for a Pyraminx is told which puzzle it's for
 * instead of working it out from one side.
 */
export function cubeOfSide(squares: { readonly length: number }): CubePuzzle {
  const found = CUBES.find(
    ({ cellsPerFace }) => cellsPerFace === squares.length,
  )
  if (!found) throw new Error(`No cube has ${squares.length} squares a side`)
  return found
}

/**
 * Wraps `make` so it runs once per puzzle and its answer is kept: for
 * tables worked out from a puzzle's size, such as where every sticker is.
 */
export function perPuzzle<P extends Puzzle, T>(
  make: (puzzle: P) => T,
): (puzzle: P) => T {
  const made = new Map<P, T>()
  return (puzzle) => {
    if (!made.has(puzzle)) made.set(puzzle, make(puzzle))
    return made.get(puzzle)!
  }
}

/** perPuzzle for tables only a cube has, such as where every sticker is in 3D. */
export function perCube<T>(
  make: (puzzle: CubePuzzle) => T,
): (puzzle: CubePuzzle) => T {
  return perPuzzle(make)
}

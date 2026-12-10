import { PYRAMINX } from '../cube/puzzle.ts'
import {
  faceAndTriangle,
  FACE_CORNERS,
  OPPOSITE_FACE,
  PYRAMINX_CORNERS,
  triangleCornerShares,
  type PyraminxCorner,
  type Shares,
} from './pyraminx.ts'

/**
 * Pyraminx notation, as speedcubers write it:
 * - U L R B turn the layer at that corner a third of a turn clockwise, as
 *   seen looking at that corner from outside: its tip, the middle piece
 *   under the tip, and the three edge pieces round that. That's the top
 *   two thirds of the way to the corner; the rest stays still.
 * - u l r b turn only the tip at that corner.
 * - A ' suffix means anticlockwise. There's no 2: two thirds of a turn one
 *   way is the same as a third of a turn the other way.
 *
 * Every one of these names is also a cube move (r is a 4x4's inner
 * layer), so a list of moves doesn't say which puzzle it's for: the
 * puzzle being turned does (see applyMove in cube/moves.ts).
 */
export type PyraminxMove =
  `${PyraminxCorner | Lowercase<PyraminxCorner>}${'' | "'"}`

/** The 8 turns of a whole layer, then the 8 turns of a tip alone. */
export const PYRAMINX_MOVES: readonly PyraminxMove[] = [
  ...PYRAMINX_CORNERS,
  ...PYRAMINX_CORNERS.map((corner) => corner.toLowerCase() as PyraminxMove),
].flatMap((base) => [base, `${base}'` as PyraminxMove])

/** The corner a move turns about: U for U, U', u and u'. */
export function cornerOf(move: PyraminxMove): PyraminxCorner {
  return move[0].toUpperCase() as PyraminxCorner
}

/** True for a tip turn (u, l, r, b), which turns the tip alone. */
export function isTipTurn(move: PyraminxMove): boolean {
  return move[0] !== cornerOf(move)
}

/** Where a turn takes each corner (each corner to itself, for those it doesn't move). */
export type CornerMap = Readonly<Record<PyraminxCorner, PyraminxCorner>>

/**
 * Where the corners go when the layer at `corner` turns clockwise: the
 * other three move round one place. They're the corners of the face
 * opposite, which in the order FACE_CORNERS gives them (top, left, right)
 * go anticlockwise as seen from outside that face, so clockwise as seen
 * from this corner, on the other side.
 */
export function clockwiseAbout(corner: PyraminxCorner): CornerMap {
  const [top, left, right] = FACE_CORNERS[OPPOSITE_FACE[corner]]
  return {
    [corner]: corner,
    [top]: left,
    [left]: right,
    [right]: top,
  } as Record<PyraminxCorner, PyraminxCorner>
}

/**
 * A point turned so its corners go where `to` says: whatever share of a
 * corner it had, it now has of the corner that one went to.
 */
function turnPoint(shares: Shares, to: CornerMap): Shares {
  const turned = [0, 0, 0, 0]
  PYRAMINX_CORNERS.forEach((corner, i) => {
    turned[PYRAMINX_CORNERS.indexOf(to[corner])] = shares[i]
  })
  return turned as unknown as Shares
}

/** Each triangle's corners, as shares of the Pyraminx's four. */
const TRIANGLES = Array.from({ length: PYRAMINX.cellCount }, (_, cell) => {
  const { face, n } = faceAndTriangle(cell)
  return triangleCornerShares(face, n)
})

/**
 * Each triangle's middle, as shares: its corners' added up, which keeps
 * them whole numbers. No two triangles share a middle, so it says which
 * triangle is where.
 */
const middleOf = (corners: readonly Shares[]): Shares =>
  corners.reduce(
    (sum, corner) =>
      sum.map((share, i) => share + corner[i]) as unknown as Shares,
    [0, 0, 0, 0],
  )

const cellAtMiddle = new Map(
  TRIANGLES.map((corners, cell) => [middleOf(corners).join(), cell]),
)

/**
 * Which triangle's place a triangle moves to when the corners go where
 * `to` says: a turn of a layer or tip, or of the whole Pyraminx.
 */
export function turnedCell(cell: number, to: CornerMap): number {
  const moved = cellAtMiddle.get(
    middleOf(TRIANGLES[cell].map((corner) => turnPoint(corner, to))).join(),
  )
  if (moved === undefined) throw new Error(`Triangle ${cell} has nowhere to go`)
  return moved
}

/**
 * A permutation p describes a move as "new cell j takes the colour of old
 * cell p[j]", as a cube's do (see cube/moves.ts).
 */
type Permutation = readonly number[]

/**
 * A third of a turn clockwise. A layer turn takes every triangle at least
 * a third of the way to its corner (all three of its own corners have at
 * least one share of it); a tip turn only those at least two thirds of
 * the way: the tip's own.
 */
function clockwiseTurn(base: PyraminxMove): Permutation {
  const corner = base.toUpperCase() as PyraminxCorner
  const reach = base === corner ? 1 : 2
  const at = PYRAMINX_CORNERS.indexOf(corner)
  const to = clockwiseAbout(corner)
  const source = TRIANGLES.map((_, cell) => cell)
  TRIANGLES.forEach((corners, cell) => {
    if (corners.every((shares) => shares[at] >= reach)) {
      source[turnedCell(cell, to)] = cell
    }
  })
  return source
}

/** The permutation for doing `first`, then `second`. */
const then = (first: Permutation, second: Permutation): Permutation =>
  second.map((k) => first[k])

/** Every move's permutation: a third of a turn, and twice that for '. */
export const PYRAMINX_PERMUTATIONS: ReadonlyMap<string, Permutation> = new Map(
  PYRAMINX_MOVES.filter((move) => !move.endsWith("'")).flatMap((base) => {
    const clockwise = clockwiseTurn(base)
    return [
      [base, clockwise],
      [`${base}'`, then(clockwise, clockwise)],
    ] as const
  }),
)

import { PYRAMINX, type Color } from '../cube/puzzle.ts'
import type { Cell, CubeState } from '../cube/state.ts'

/**
 * The Pyraminx as coloured cells, like a cube's (see cube/state.ts): a list
 * of 36, one for each triangle, holding its colour or null while it isn't
 * painted yet.
 *
 * A Pyraminx is a triangular pyramid. It's held the standard way: sitting
 * on one face, with another facing you and a corner on top.
 *
 * Its four faces come in the order F L R D:
 * - F, the front face, facing you;
 * - L, the left face, behind on the left;
 * - R, the right face, behind on the right;
 * - D, the bottom face, which it sits on.
 *
 * Its four corners are named after the turns that turn them, as in the
 * standard Pyraminx notation: U, the top; L, at the front, bottom left;
 * R, at the front, bottom right; B, at the back, bottom. So "L" can mean
 * the left face or the left corner. Each face has three of the corners,
 * and is opposite the fourth: F is opposite B, L is opposite R, R is
 * opposite L, and D is opposite U.
 *
 * Each face is read with one of its corners on top, looking straight at it
 * from outside (see FACE_CORNERS), in rows of 1, 3 and 5 triangles, from
 * the left of each row:
 *
 *                 /\
 *                / 0\
 *               /____\
 *              /\    /\
 *             / 1\ 2/ 3\
 *            /____\/____\
 *           /\    /\    /\
 *          / 4\ 5/ 6\ 7/ 8\
 *         /____\/____\/____\
 *
 * Triangle F0 is index 0, L0 is 9, R0 is 18 and D0 is 27.
 *
 * Unfolded flat around the front face, the faces make one big triangle
 * pointing down (see net.ts), with the B corner at each of its points:
 *
 *        B __________ U __________ B
 *          \        /  \        /
 *           \  L   /    \  R   /
 *            \    /  F   \    /
 *             \  /        \  /
 *              \/__________\/
 *             L \          / R
 *                \   D    /
 *                 \      /
 *                  \    /
 *                   \  /
 *                    \/
 *                    B
 *
 * The pieces, on each face, with its corners on top, bottom left and
 * bottom right:
 * - a tip on each corner (triangles 0, 4 and 8): the small pyramid at the
 *   very corner, which can also be twisted on its own.
 * - a middle piece just inside each corner (2, 5 and 7): it twists with
 *   its corner, but never leaves it.
 * - an edge piece halfway along each side (1, 3 and 6). Its two
 *   triangles are on the two faces either side.
 */

export const PYRAMINX_FACES = ['F', 'L', 'R', 'D'] as const
export type PyraminxFace = (typeof PYRAMINX_FACES)[number]

export const PYRAMINX_CORNERS = ['U', 'L', 'R', 'B'] as const
export type PyraminxCorner = (typeof PYRAMINX_CORNERS)[number]

/**
 * Each face's corners as read in the diagram above: the one on top, then
 * bottom left, then bottom right, looking straight at that face from
 * outside. F is read as it's held, with U on top; L and R as they are when
 * turned round to face you, U still on top; D as it is when the Pyraminx
 * is flipped over to show it, with the B corner on top.
 */
export const FACE_CORNERS: Readonly<
  Record<
    PyraminxFace,
    readonly [top: PyraminxCorner, left: PyraminxCorner, right: PyraminxCorner]
  >
> = {
  F: ['U', 'L', 'R'],
  L: ['U', 'B', 'L'],
  R: ['U', 'R', 'B'],
  D: ['B', 'R', 'L'],
}

/** The corner a face doesn't have: the one opposite it. */
export const OPPOSITE_CORNER: Readonly<Record<PyraminxFace, PyraminxCorner>> = {
  F: 'B',
  L: 'R',
  R: 'L',
  D: 'U',
}

/**
 * The colours most Pyraminxes have, held the standard way: green in front,
 * red on the left, blue on the right and yellow underneath.
 */
export const PYRAMINX_SCHEME: Readonly<Record<PyraminxFace, Color>> = {
  F: 'green',
  L: 'red',
  R: 'blue',
  D: 'yellow',
}

/** The index of triangle `n` (0–8, numbered as in the diagram above) of a face. */
export function pyraminxCell(face: PyraminxFace, n: number): number {
  return PYRAMINX_FACES.indexOf(face) * PYRAMINX.cellsPerFace + n
}

/** Which face a cell is on, and which of its triangles (0–8) it is. */
export function faceAndTriangle(cell: number): {
  face: PyraminxFace
  n: number
} {
  return {
    face: PYRAMINX_FACES[Math.floor(cell / PYRAMINX.cellsPerFace)],
    n: cell % PYRAMINX.cellsPerFace,
  }
}

/** Each face's name in words. */
export const PYRAMINX_FACE_NAMES: Readonly<Record<PyraminxFace, string>> = {
  F: 'front',
  L: 'left',
  R: 'right',
  D: 'bottom',
}

/** A triangle in words, for screen readers: "front face, row 2, triangle 3". */
export function triangleName(cell: number): string {
  const { face, n } = faceAndTriangle(cell)
  const { row, along } = rowOf(n)
  return `${PYRAMINX_FACE_NAMES[face]} face, row ${row + 1}, triangle ${along + 1}`
}

/** Which row of its face triangle `n` is in (0, 1 or 2), and where along it (0 at the left). */
export function rowOf(n: number): { row: number; along: number } {
  const row = Math.floor(Math.sqrt(n))
  return { row, along: n - row * row }
}

/**
 * True for a triangle pointing the same way as its face (up, in the
 * diagram above); false for one pointing the other way.
 */
export function pointsUp(n: number): boolean {
  return rowOf(n).along % 2 === 0
}

/** The face a corner doesn't touch: the one opposite it. */
export const OPPOSITE_FACE: Readonly<Record<PyraminxCorner, PyraminxFace>> = {
  U: 'D',
  L: 'R',
  R: 'L',
  B: 'F',
}

/**
 * A point on the Pyraminx as shares of its four corners, in the order U,
 * L, R, B, adding up to 3: [3, 0, 0, 0] is the U corner itself, and
 * [1, 1, 1, 0] the middle of the front face. Every corner of every
 * triangle is such a point, in whole numbers (layout.ts places them in 3D).
 */
export type Shares = readonly [number, number, number, number]

/**
 * The three corners of triangle `n` (0–8) of a face, as shares of the
 * four corners. A face is cut into thirds along each side: a point i
 * thirds of the way from its top corner towards its left one, and j
 * towards its right one, has shares 3 - i - j, i and j of them. The map
 * (see triangleIn in net.ts) is cut up the same way.
 */
export function triangleCornerShares(
  face: PyraminxFace,
  n: number,
): [Shares, Shares, Shares] {
  const [top, left, right] = FACE_CORNERS[face]
  const at = (i: number, j: number) =>
    PYRAMINX_CORNERS.map((corner) =>
      corner === top
        ? 3 - i - j
        : corner === left
          ? i
          : corner === right
            ? j
            : 0,
    ) as unknown as Shares
  const { row, along } = rowOf(n)
  const m = Math.floor(along / 2)
  return along % 2 === 0
    ? [at(row - m, m), at(row + 1 - m, m), at(row - m, m + 1)]
    : [at(row - m, m), at(row - m - 1, m + 1), at(row - m, m + 1)]
}

/** Which of a face's triangles is at each of its corners, by where the corner is (top, left, right). */
const TIP_AT = [0, 4, 8] as const
const MIDDLE_AT = [2, 5, 7] as const

/** Which of a face's triangles is halfway along the side between two of its corners. */
function edgeBetween(a: number, b: number): number {
  const sides = a + b // top + left = 1, top + right = 2, left + right = 3
  return [1, 3, 6][sides - 1]
}

export type PieceKind = 'tip' | 'middle' | 'edge'

export interface Piece {
  kind: PieceKind
  /** The corner it's at ('U'), or for an edge piece the two corners it's between ('UL'). */
  name: string
  /** Its triangles, one on each face it shows on, in face order (F L R D). */
  cells: readonly number[]
}

/** The faces that have this corner, in face order, and where on each the corner is. */
function facesAround(corner: PyraminxCorner) {
  return PYRAMINX_FACES.filter((face) =>
    FACE_CORNERS[face].includes(corner),
  ).map((face) => ({ face, at: FACE_CORNERS[face].indexOf(corner) }))
}

function cornerPiece(kind: 'tip' | 'middle', corner: PyraminxCorner): Piece {
  const at = kind === 'tip' ? TIP_AT : MIDDLE_AT
  return {
    kind,
    name: corner,
    cells: facesAround(corner).map(({ face, at: where }) =>
      pyraminxCell(face, at[where]),
    ),
  }
}

/** The four tips, one at each corner (U, L, R, B). */
export const TIPS: readonly Piece[] = PYRAMINX_CORNERS.map((corner) =>
  cornerPiece('tip', corner),
)

/** The four middle pieces, one inside each corner (U, L, R, B). */
export const MIDDLES: readonly Piece[] = PYRAMINX_CORNERS.map((corner) =>
  cornerPiece('middle', corner),
)

/** The six edge pieces, one for each pair of corners: UL, UR, UB, LR, LB and RB. */
export const EDGES: readonly Piece[] = PYRAMINX_CORNERS.flatMap((a, i) =>
  PYRAMINX_CORNERS.slice(i + 1).map((b): Piece => {
    const cells = PYRAMINX_FACES.filter(
      (face) =>
        FACE_CORNERS[face].includes(a) && FACE_CORNERS[face].includes(b),
    ).map((face) =>
      pyraminxCell(
        face,
        edgeBetween(
          FACE_CORNERS[face].indexOf(a),
          FACE_CORNERS[face].indexOf(b),
        ),
      ),
    )
    return { kind: 'edge', name: `${a}${b}`, cells }
  }),
)

/** Every piece that shows: 4 tips, 4 middle pieces and 6 edge pieces. */
export const PIECES: readonly Piece[] = [...TIPS, ...MIDDLES, ...EDGES]

const pieceByCell: readonly Piece[] = (() => {
  const pieces: Piece[] = []
  for (const piece of PIECES) {
    for (const cell of piece.cells) pieces[cell] = piece
  }
  return pieces
})()

/** The piece a triangle is on. */
export function pieceOf(cell: number): Piece {
  return pieceByCell[cell]
}

/** A solved Pyraminx: each face all one colour. */
export function solvedPyraminx(
  scheme: Readonly<Record<PyraminxFace, Color>> = PYRAMINX_SCHEME,
): CubeState {
  return PYRAMINX_FACES.flatMap((face) =>
    Array<Cell>(PYRAMINX.cellsPerFace).fill(scheme[face]),
  )
}

/**
 * The colour each face is once solved, told by the middle pieces: each
 * never leaves its corner, and shows every colour but the one of the face
 * opposite it. For a Pyraminx that passes validatePyraminx (validate.ts),
 * so it works whatever colours the Pyraminx has, and however it's held.
 */
export function pyraminxFaceColors(
  state: CubeState,
): Record<PyraminxFace, Color> {
  return Object.fromEntries(
    PYRAMINX_FACES.map((face) => {
      const middle = MIDDLES[PYRAMINX_CORNERS.indexOf(OPPOSITE_CORNER[face])]
      const shown = middle.cells.map((cell) => state[cell])
      return [face, PYRAMINX.colors.find((color) => !shown.includes(color))!]
    }),
  ) as Record<PyraminxFace, Color>
}

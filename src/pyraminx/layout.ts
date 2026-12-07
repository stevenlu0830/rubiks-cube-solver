import { Matrix4, Quaternion, Vector3 } from 'three'
import { PYRAMINX } from '../cube/puzzle.ts'
import {
  FACE_CORNERS,
  faceAndTriangle,
  PIECES,
  pointsUp,
  PYRAMINX_CORNERS,
  rowOf,
  type Piece,
  type PyraminxCorner,
  type PyraminxFace,
} from './pyraminx.ts'

/**
 * Where every part of the 3D Pyraminx goes, kept apart from the React
 * component (PyraminxView.tsx) so it can be tested without a browser.
 *
 * Axes are three.js's, as for the cubes: x right, y up, z towards the
 * viewer. The Pyraminx is held the standard way (see pyraminx.ts): its
 * bottom face flat underneath, the U corner straight above its middle, the
 * front face towards the viewer. Its middle is at 0, 0, 0.
 *
 * Its edges are 3 long, so each small triangle has sides 1, as a cube's
 * squares do.
 *
 * Every point on it is a mix of its four corners, in thirds: a "lattice
 * point" is three corners' worth of shares, such as [2, 1, 0, 0] (two
 * thirds of the way to U, one third to L). The pieces sit between these
 * points, as small pyramids and octahedra (eight-sided shapes):
 * - a tip is a small pyramid at a corner;
 * - a middle piece is an octahedron just inside its tip;
 * - an edge piece is a small pyramid halfway along an edge;
 * - a small upside-down pyramid in the very middle is hidden: the core.
 */

type Tuple3 = [number, number, number]

/** Edge length of the whole Pyraminx. */
const EDGE = 3
/** Its height, from the bottom face to the top corner. */
const HEIGHT = EDGE * Math.sqrt(2 / 3)
/** How far each bottom corner is from the middle of the bottom face. */
const BASE_RADIUS = EDGE / Math.sqrt(3)

/** Where each corner is, held the standard way. */
export const CORNER_POSITIONS: Readonly<Record<PyraminxCorner, Vector3>> = {
  // The middle is a quarter of the way up from the bottom face.
  U: new Vector3(0, (3 * HEIGHT) / 4, 0),
  L: new Vector3(-EDGE / 2, -HEIGHT / 4, BASE_RADIUS / 2),
  R: new Vector3(EDGE / 2, -HEIGHT / 4, BASE_RADIUS / 2),
  B: new Vector3(0, -HEIGHT / 4, -BASE_RADIUS),
}

/** Shares of each corner, in the order U, L, R, B: on the surface they add up to 3. */
type Shares = readonly [number, number, number, number]

/** The point with these shares of the corners: [3, 0, 0, 0] is the U corner itself, [0, 0, 0, 0] the middle. */
export function latticePoint(shares: Shares): Vector3 {
  return PYRAMINX_CORNERS.reduce(
    (point, corner, i) =>
      point.addScaledVector(CORNER_POSITIONS[corner], shares[i] / 3),
    new Vector3(),
  )
}

const unit = (corner: PyraminxCorner): Shares =>
  PYRAMINX_CORNERS.map((c) => (c === corner ? 1 : 0)) as unknown as Shares

const add = (a: Shares, b: Shares): Shares =>
  a.map((share, i) => share + b[i]) as unknown as Shares

/**
 * The corners of a small pyramid pointing the same way as the whole
 * Pyraminx, around its middle: a third of the size. Every tip and edge
 * piece is this shape, moved into its place.
 */
export const SMALL_PYRAMID: readonly Vector3[] = PYRAMINX_CORNERS.map(
  (corner) => CORNER_POSITIONS[corner].clone().divideScalar(3),
)

/**
 * The corners of an octahedron around its middle: halfway between each
 * pair of the small pyramid's corners, twice over. Every middle piece is
 * this shape, moved into its place.
 */
export const OCTAHEDRON: readonly Vector3[] = PYRAMINX_CORNERS.flatMap((a, i) =>
  PYRAMINX_CORNERS.slice(i + 1).map((b) =>
    CORNER_POSITIONS[a].clone().add(CORNER_POSITIONS[b]).divideScalar(3),
  ),
)

/** The hidden core: a small pyramid upside down, in the very middle. */
export const CORE: readonly Vector3[] = SMALL_PYRAMID.map((corner) =>
  corner.clone().negate(),
)

/** Each piece's shape: a small pyramid (tips and edges) or an octahedron (middle pieces). */
export type PieceShape = 'pyramid' | 'octahedron'

/**
 * Where a piece's middle is, and its shape. A small pyramid's corners are
 * one share of each corner away from its middle, and an octahedron's
 * corners one share of each of two; so the U tip, whose top corner is the
 * U corner itself ([3, 0, 0, 0]), has its middle at [2, 0, 0, 0].
 */
function placement(piece: Piece): { shape: PieceShape; middle: Vector3 } {
  const [a, b] = [...piece.name] as PyraminxCorner[]
  switch (piece.kind) {
    case 'tip':
      return { shape: 'pyramid', middle: latticePoint(add(unit(a), unit(a))) }
    case 'edge':
      return { shape: 'pyramid', middle: latticePoint(add(unit(a), unit(b))) }
    case 'middle':
      return { shape: 'octahedron', middle: latticePoint(unit(a)) }
  }
}

/**
 * How big each piece is drawn, leaving a hairline gap between pieces, as
 * between a cube's cubies. Any wider, and the background shows through
 * in specks where the corners of several pieces meet.
 */
export const PIECE_SCALE = 0.995
/** Stickers float this far off the plastic, so the two never flicker through each other. */
const STICKER_LIFT = 0.003

/** The three corners of triangle `n` (0–8) of a face, in 3D, before any gap is left round it. */
export function triangleCorners(
  face: PyraminxFace,
  n: number,
): [Vector3, Vector3, Vector3] {
  const [top, left, right] = FACE_CORNERS[face].map(
    (corner) => CORNER_POSITIONS[corner],
  )
  const at = (i: number, j: number) =>
    top
      .clone()
      .addScaledVector(left.clone().sub(top), i / 3)
      .addScaledVector(right.clone().sub(top), j / 3)
  // The same lattice as the map's (see triangleIn in net.ts).
  const { row, along } = rowOf(n)
  const m = Math.floor(along / 2)
  return along % 2 === 0
    ? [at(row - m, m), at(row + 1 - m, m), at(row - m, m + 1)]
    : [at(row - m, m), at(row - m - 1, m + 1), at(row - m, m + 1)]
}

/** Which way a face points, out of the Pyraminx. */
export function faceNormal(face: PyraminxFace): Vector3 {
  const [top, left, right] = FACE_CORNERS[face].map(
    (corner) => CORNER_POSITIONS[corner],
  )
  return left.clone().sub(top).cross(right.clone().sub(top)).normalize()
}

/** Which way is "up" on a face as read in pyraminx.ts: from the middle of its bottom side towards its top corner. */
export function faceUp(face: PyraminxFace): Vector3 {
  const [top, left, right] = FACE_CORNERS[face].map(
    (corner) => CORNER_POSITIONS[corner],
  )
  return top
    .clone()
    .sub(left.clone().add(right).multiplyScalar(0.5))
    .normalize()
}

export interface PyraminxStickerLayout {
  /** Index into the cells: the triangle this sticker shows, and what a tap on it refers to. */
  cell: number
  /** True for a triangle pointing the same way as its face (see pointsUp). */
  pointsUp: boolean
  /** Position of its middle, from the middle of its piece. */
  offset: Tuple3
  /**
   * Turns a flat sticker lying in the x-y plane (facing +z, the top of its
   * face towards +y) so it faces outwards, with its face's top corner up.
   */
  quaternion: Quaternion
  /**
   * The same, spun 0, 1 or 2 thirds of a turn anticlockwise about the
   * sticker's own middle (spun[0] is `quaternion`). Stickers are triangles,
   * so spinning a third of a turn only shows on a letter drawn on one: see
   * pyraminx/orientation.ts.
   */
  spun: readonly Quaternion[]
}

export interface PyraminxPieceLayout {
  piece: Piece
  shape: PieceShape
  /** Where its middle is. */
  position: Tuple3
  stickers: PyraminxStickerLayout[]
}

/** A flat sticker's own centre line, before it's turned into place. */
const SPIN_AXIS = new Vector3(0, 0, 1)

function stickerLayout(cell: number, middle: Vector3): PyraminxStickerLayout {
  const { face, n } = faceAndTriangle(cell)
  const corners = triangleCorners(face, n)
  const centre = corners[0]
    .clone()
    .add(corners[1])
    .add(corners[2])
    .divideScalar(3)
  const normal = faceNormal(face)
  const up = faceUp(face)
  const right = new Vector3().crossVectors(up, normal)
  const quaternion = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(right, up, normal),
  )
  return {
    cell,
    pointsUp: pointsUp(n),
    offset: centre
      .sub(middle)
      .multiplyScalar(PIECE_SCALE)
      .addScaledVector(normal, STICKER_LIFT)
      .toArray(),
    quaternion,
    spun: [
      quaternion,
      ...[1, 2].map((thirds) =>
        quaternion
          .clone()
          .multiply(
            new Quaternion().setFromAxisAngle(
              SPIN_AXIS,
              (thirds * 2 * Math.PI) / 3,
            ),
          ),
      ),
    ],
  }
}

/**
 * The 14 pieces that show, each with its stickers: 4 tips with 3 each,
 * 4 middle pieces with 3 each, and 6 edge pieces with 2 each. Each is
 * drawn on its own, so a layer can turn without the rest.
 */
export const PYRAMINX_PIECES: readonly PyraminxPieceLayout[] = PIECES.map(
  (piece) => {
    const { shape, middle } = placement(piece)
    return {
      piece,
      shape,
      position: middle.toArray(),
      stickers: piece.cells.map((cell) => stickerLayout(cell, middle)),
    }
  },
)

/** Each cell's sticker, by cell. */
export const STICKER_LAYOUTS: readonly PyraminxStickerLayout[] = (() => {
  const stickers: PyraminxStickerLayout[] = []
  for (const { stickers: own } of PYRAMINX_PIECES) {
    for (const sticker of own) stickers[sticker.cell] = sticker
  }
  return stickers
})()

/** How many stickers there are: one per cell. */
export const STICKER_COUNT = PYRAMINX.cellCount

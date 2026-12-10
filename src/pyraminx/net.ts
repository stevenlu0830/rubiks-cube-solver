import { PYRAMINX } from '../cube/puzzle.ts'
import { cornerOf, isTipTurn, type PyraminxMove } from './moves.ts'
import {
  FACE_CORNERS,
  faceAndTriangle,
  PYRAMINX_FACES,
  rowOf,
  type PyraminxCorner,
  type PyraminxFace,
} from './pyraminx.ts'

/**
 * Where every triangle goes on the flat map of a Pyraminx: its four faces
 * unfolded around the front one, making one big triangle pointing down
 * (see the drawing in pyraminx.ts). Kept apart from the React component
 * (PyraminxNet.tsx) so it can be tested without a browser.
 *
 * Points are [x, y] with y going down the page, as in SVG. The big
 * triangle is 2 wide, its top side along y = 0 from x = 0 to x = 2, its
 * bottom point at x = 1.
 */

export type Point = readonly [x: number, y: number]
export type Triangle = readonly [Point, Point, Point]

/** Height of a face on the map: a triangle 1 wide. */
const HEIGHT = Math.sqrt(3) / 2

/** The whole map's size, for the SVG's viewBox. */
export const NET_WIDTH = 2
export const NET_HEIGHT = 2 * HEIGHT

/**
 * Where each face's corners land on the map, in the order of FACE_CORNERS
 * (top, left, right). The B corner shows three times, once at each point of
 * the big triangle, as the faces around it are cut apart to lie flat.
 */
const CORNERS_ON_MAP: Readonly<Record<PyraminxFace, Triangle>> = (() => {
  const top: Point = [1, 0] // U
  const left: Point = [0.5, HEIGHT] // corner L
  const right: Point = [1.5, HEIGHT] // corner R
  return {
    F: [top, left, right],
    L: [top, [0, 0], left],
    R: [top, right, [2, 0]],
    D: [[1, 2 * HEIGHT], right, left],
  }
})()

/** Where `corner` is on `face` of the map. */
export function cornerOnMap(face: PyraminxFace, corner: PyraminxCorner): Point {
  return CORNERS_ON_MAP[face][FACE_CORNERS[face].indexOf(corner)]
}

/** The point a share of the way from `from` to `to`. */
const towards = (from: Point, to: Point, share: number): Point => [
  from[0] + (to[0] - from[0]) * share,
  from[1] + (to[1] - from[1]) * share,
]

/**
 * The three corners of triangle `n` (0–8) of a face whose own corners (top,
 * left, right) are at `face`. A face is cut into thirds along each side;
 * a point i thirds of the way towards the left corner and j thirds towards
 * the right is (i, j), and each triangle is three such points.
 *
 * Works for any flat drawing of a face, not only the map: the same
 * triangles fit any triangle, stretched to match.
 */
export function triangleIn(face: Triangle, n: number): Triangle {
  const [top, left, right] = face
  const at = (i: number, j: number): Point => {
    const down = towards(top, left, i / 3)
    return [
      down[0] + ((right[0] - top[0]) * j) / 3,
      down[1] + ((right[1] - top[1]) * j) / 3,
    ]
  }
  const { row, along } = rowOf(n)
  const m = Math.floor(along / 2)
  return along % 2 === 0
    ? // Pointing the same way as the face: one corner above, two below.
      [at(row - m, m), at(row + 1 - m, m), at(row - m, m + 1)]
    : // Pointing the other way: two corners above, one below.
      [at(row - m, m), at(row - m - 1, m + 1), at(row - m, m + 1)]
}

/** The middle of a triangle: where a letter goes. */
export function middleOf([a, b, c]: Triangle): Point {
  return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]
}

/** The same triangle shrunk towards its middle, leaving a gap round it. */
export function shrink(triangle: Triangle, scale: number): Triangle {
  const middle = middleOf(triangle)
  return triangle.map((point) =>
    towards(middle, point, scale),
  ) as unknown as Triangle
}

/** How big each face is drawn, leaving a gap between faces, like the plastic between stickers. */
const FACE_SCALE = 0.95

/** Each face's outline on the map, a little smaller than its place, so faces stand apart. */
export const FACE_OUTLINES: Readonly<Record<PyraminxFace, Triangle>> =
  Object.fromEntries(
    PYRAMINX_FACES.map((face) => [
      face,
      shrink(CORNERS_ON_MAP[face], FACE_SCALE),
    ]),
  ) as Record<PyraminxFace, Triangle>

/** Each triangle's place on the map, before any gap is left round it; same indexing as the cells. */
export const TRIANGLES_ON_MAP: readonly Triangle[] = Array.from(
  { length: PYRAMINX.cellCount },
  (_, cell) => {
    const { face, n } = faceAndTriangle(cell)
    return triangleIn(CORNERS_ON_MAP[face], n)
  },
)

/** How big each sticker is drawn within its triangle's place on the map. */
const STICKER_SCALE = 0.8

/** Each sticker as drawn on the map: inside its face's outline, with a gap round it. */
export const STICKERS_ON_MAP: readonly Triangle[] = Array.from(
  { length: PYRAMINX.cellCount },
  (_, cell) => {
    const { face, n } = faceAndTriangle(cell)
    return shrink(triangleIn(FACE_OUTLINES[face], n), STICKER_SCALE)
  },
)

/**
 * What a turn turns, on the map: on each face the corner is on, a triangle
 * at that corner, two thirds of the way along its sides for a layer turn,
 * or a third for a tip turn. Its sides run along the gaps between
 * triangles, so an outline round it doesn't cover any. The back corner is
 * at all three of the map's outer corners, where it was cut open, so its
 * outlines are apart.
 */
export function turnOutlinesOnMap(move: PyraminxMove): Triangle[] {
  const corner = cornerOf(move)
  const share = isTipTurn(move) ? 1 / 3 : 2 / 3
  return PYRAMINX_FACES.filter((face) =>
    FACE_CORNERS[face].includes(corner),
  ).map((face) => {
    const at = cornerOnMap(face, corner)
    const [b, c] = FACE_CORNERS[face]
      .filter((other) => other !== corner)
      .map((other) => towards(at, cornerOnMap(face, other), share))
    // Shrunk with its face, to stay on its black plastic.
    const middle = middleOf(CORNERS_ON_MAP[face])
    return [at, b, c].map((point) =>
      towards(middle, point, FACE_SCALE),
    ) as unknown as Triangle
  })
}

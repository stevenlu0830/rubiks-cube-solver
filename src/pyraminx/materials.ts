import {
  BufferGeometry,
  Float32BufferAttribute,
  Shape,
  ShapeGeometry,
  Vector3,
} from 'three'
import { arrowGeometries } from '../view/materials.ts'
import {
  CORE,
  OCTAHEDRON,
  PIECE_SCALE,
  SMALL_PYRAMID,
  type PieceShape,
} from './layout.ts'

/**
 * The shapes of the 3D Pyraminx. Its paints are the cubes' (see
 * view/materials.ts): the same black plastic, sticker colours, letters and
 * pink outline.
 *
 * Every tip and edge piece shares one body shape, every middle piece
 * another, and every sticker one of two triangles (pointing up or down
 * its face), so the graphics card only has to know about a handful of
 * shapes.
 */

/** Side of a sticker: a small triangle's place is 1, leaving a black plastic border round it. */
export const STICKER_SIDE = 0.8
const STICKER_CORNER_RADIUS = 0.05
/** The pink outline round a sticker pointed out: this much wider all round. */
const HIGHLIGHT_BORDER = 0.05
/**
 * How wide a square the letter picture (see stickerMaterial) covers,
 * centred on the sticker's middle, so its letter fits inside the triangle.
 * Outside it, the picture's edge colour (the sticker's) carries on.
 */
const LETTER_SPAN = 0.62

/** A piece's black plastic body: a small pyramid or an octahedron, a hairline smaller than its place. */
export const BODY_GEOMETRIES: Readonly<Record<PieceShape, BufferGeometry>> = {
  pyramid: solid(SMALL_PYRAMID, PIECE_SCALE),
  octahedron: solid(OCTAHEDRON, PIECE_SCALE),
}

/**
 * The hidden core, filling the middle so nothing shows through the
 * hairline gaps between pieces.
 */
export const CORE_GEOMETRY = solid(CORE, 1)

/** A sticker: a triangle with its point up (pointsUp) or down, in the x-y plane, its middle at 0, 0. */
export const STICKER_GEOMETRIES = {
  up: roundedTriangle(STICKER_SIDE, STICKER_CORNER_RADIUS, true),
  down: roundedTriangle(STICKER_SIDE, STICKER_CORNER_RADIUS, false),
}

/** A slightly larger triangle behind a highlighted sticker, showing as a border. */
export const HIGHLIGHT_GEOMETRIES = (() => {
  // A triangle's side is 2√3 times the distance from its middle to a side.
  const side = STICKER_SIDE + 2 * Math.sqrt(3) * HIGHLIGHT_BORDER
  const radius = STICKER_CORNER_RADIUS + HIGHLIGHT_BORDER
  return {
    up: roundedTriangle(side, radius, true),
    down: roundedTriangle(side, radius, false),
  }
})()

/**
 * A convex solid with triangular faces, from its corners (around 0, 0, 0),
 * shrunk by `scale`. Its faces are found as every three corners with all
 * the others on one side, and are lit flat, so each looks like a plastic face.
 */
function solid(corners: readonly Vector3[], scale: number): BufferGeometry {
  const points = corners.map((corner) => corner.clone().multiplyScalar(scale))
  const positions: number[] = []
  for (let a = 0; a < points.length; a++) {
    for (let b = a + 1; b < points.length; b++) {
      for (let c = b + 1; c < points.length; c++) {
        const [p, q, r] = [points[a], points[b], points[c]]
        const normal = q.clone().sub(p).cross(r.clone().sub(p))
        const sides = points
          .filter((_, i) => i !== a && i !== b && i !== c)
          .map((point) => Math.sign(point.clone().sub(p).dot(normal)))
        if (!sides.every((side) => side === sides[0])) continue
        // Wind each face anticlockwise seen from outside, so it faces outwards.
        const outwards = sides[0] < 0
        for (const point of outwards ? [p, q, r] : [p, r, q]) {
          positions.push(point.x, point.y, point.z)
        }
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.computeVertexNormals()
  return geometry
}

/**
 * A triangle with rounded corners, `side` long, its middle at 0, 0, with
 * one corner straight up (pointsUp) or straight down.
 */
function roundedTriangle(
  side: number,
  radius: number,
  pointsUp: boolean,
): ShapeGeometry {
  const reach = side / Math.sqrt(3) // from the middle to each corner
  const corners = [90, 210, 330].map((degrees) => {
    const angle = ((pointsUp ? degrees : degrees + 180) * Math.PI) / 180
    return [reach * Math.cos(angle), reach * Math.sin(angle)] as const
  })
  // A corner of 60° is rounded off this far along each side.
  const cut = radius * Math.sqrt(3)
  const along = (
    from: readonly [number, number],
    to: readonly [number, number],
  ) => {
    const share = cut / side
    return [
      from[0] + (to[0] - from[0]) * share,
      from[1] + (to[1] - from[1]) * share,
    ] as const
  }
  const shape = new Shape()
  corners.forEach((corner, i) => {
    const before = corners[(i + 2) % 3]
    const after = corners[(i + 1) % 3]
    const [startX, startY] = along(corner, before)
    const [endX, endY] = along(corner, after)
    if (i === 0) shape.moveTo(startX, startY)
    else shape.lineTo(startX, startY)
    shape.quadraticCurveTo(corner[0], corner[1], endX, endY)
  })
  shape.closePath()
  const geometry = new ShapeGeometry(shape, 6)
  // ShapeGeometry uses raw x/y as texture coordinates; rescale them so the
  // letter picture is centred on the triangle's middle, LETTER_SPAN wide.
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / LETTER_SPAN + 0.5, uv.getY(i) / LETTER_SPAN + 0.5)
  }
  return geometry
}

/**
 * The arrow showing which way the next turn goes, in the cubes' black and
 * white (see view/materials.ts). It reaches across the band of triangles
 * round a tip, whose middles are 1 apart, plus a quarter past each.
 */
export const ARROW_GEOMETRIES = arrowGeometries(0.75)

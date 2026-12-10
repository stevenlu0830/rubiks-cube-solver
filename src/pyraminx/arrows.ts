import { Matrix4, Quaternion, Vector3 } from 'three'
import { faceNormal, triangleCorners } from './layout.ts'
import { PYRAMINX_TURN_GUIDES } from './moveGuide.ts'
import { cornerOf, isTipTurn, type PyraminxMove } from './moves.ts'
import { faceAndTriangle } from './pyraminx.ts'

/** How far arrows float above the stickers, so they're always on top. */
const ARROW_LIFT = 0.03

/** How big a tip turn's arrow is, beside a layer turn's: it lies on the tip alone. */
export const TIP_ARROW_SCALE = 0.5

export interface PyraminxArrowPlacement {
  position: Vector3
  quaternion: Quaternion
  /** A tip turn's arrow, drawn smaller (TIP_ARROW_SCALE), on the tip. */
  tipOnly: boolean
}

/** The middle of a triangle, on the surface of the Pyraminx. */
export function triangleMiddle(cell: number): Vector3 {
  const { face, n } = faceAndTriangle(cell)
  const [a, b, c] = triangleCorners(face, n)
  return a.add(b).add(c).divideScalar(3)
}

/**
 * Where to draw the arrow for a turn, as view/arrows.ts does for the
 * cubes: lying on the face its guide is on (see moveGuide.ts), pointing
 * the way the stickers go. A layer turn's arrow runs along the band of
 * triangles round the tip; a tip turn's, the same way, on the tip. The
 * arrow shape is drawn along +x, lying flat facing +z; `quaternion` turns
 * it onto the Pyraminx.
 */
export function pyraminxArrowPlacement(
  move: PyraminxMove,
): PyraminxArrowPlacement {
  const guide = PYRAMINX_TURN_GUIDES[cornerOf(move)]
  const cells = move.endsWith("'") ? [...guide.cells].reverse() : guide.cells
  const from = triangleMiddle(cells[0])
  const to = triangleMiddle(cells[cells.length - 1])
  const normal = faceNormal(guide.face)
  const along = to.clone().sub(from).normalize()
  const across = normal.clone().cross(along)
  const tipOnly = isTipTurn(move)
  const middle = tipOnly
    ? triangleMiddle(guide.tip)
    : from.add(to).multiplyScalar(0.5)
  return {
    position: middle.addScaledVector(normal, ARROW_LIFT),
    quaternion: new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(along, across, normal),
    ),
    tipOnly,
  }
}

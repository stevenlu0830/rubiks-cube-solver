import type { Color } from '../cube/state.ts'
import {
  shrink,
  triangleIn,
  type Point,
  type Triangle,
} from '../pyraminx/net.ts'
import {
  FACE_CORNERS,
  PYRAMINX_SCHEME,
  type PyraminxCorner,
  type PyraminxFace,
} from '../pyraminx/pyraminx.ts'
import { STICKER_COLORS } from '../view/colors.ts'

/**
 * A small drawing of a solved Pyraminx, seen from the front, a little to
 * the right and a little above: its front face (green) and, narrower, its
 * right face (blue), 9 triangles each. Only decoration, so screen readers
 * skip it. Drawn the same size as the cube pictures (CubeIcon.tsx).
 */

type Vec3 = readonly [number, number, number]

/**
 * The corners of a Pyraminx with sides 2 long, sitting on its bottom face
 * with its middle on the vertical axis: x right, y up, z towards the viewer.
 */
const CORNERS: Readonly<Record<PyraminxCorner, Vec3>> = {
  U: [0, Math.sqrt(8 / 3), 0],
  L: [-1, 0, 1 / Math.sqrt(3)],
  R: [1, 0, 1 / Math.sqrt(3)],
  B: [0, 0, -2 / Math.sqrt(3)],
}

/** Where it's seen from: 40° round to the right, 20° above. */
const AROUND = (40 * Math.PI) / 180
const ABOVE = (20 * Math.PI) / 180

/** Flattens a point onto the page, seen from that way: x across, y down. */
function project([x, y, z]: Vec3): Point {
  // The page's "right" and "up", as directions in the Pyraminx's space.
  const right: Vec3 = [Math.cos(AROUND), 0, -Math.sin(AROUND)]
  const up: Vec3 = [
    -Math.sin(AROUND) * Math.sin(ABOVE),
    Math.cos(ABOVE),
    -Math.cos(AROUND) * Math.sin(ABOVE),
  ]
  const along = (axis: Vec3) => x * axis[0] + y * axis[1] + z * axis[2]
  return [along(right), -along(up)]
}

const ON_PAGE = Object.fromEntries(
  Object.entries(CORNERS).map(([corner, point]) => [corner, project(point)]),
) as Record<PyraminxCorner, Point>

/** A face's corners on the page, in FACE_CORNERS order (top, left, right). */
const faceOnPage = (face: PyraminxFace): Triangle =>
  FACE_CORNERS[face].map((corner) => ON_PAGE[corner]) as unknown as Triangle

/** The two faces in view. */
const SHOWN: readonly PyraminxFace[] = ['F', 'R']

/** The outline round the whole Pyraminx, as seen. */
const OUTLINE = (['U', 'L', 'R', 'B'] as const).map((c) => ON_PAGE[c])

/** Each sticker in view, with a gap round it. */
const STICKERS: readonly { color: Color; triangle: Triangle }[] = SHOWN.flatMap(
  (face) =>
    Array.from({ length: 9 }, (_, n) => ({
      color: PYRAMINX_SCHEME[face],
      triangle: shrink(triangleIn(faceOnPage(face), n), 0.78),
    })),
)

/** The box the drawing fits in, with a little room round it. */
const VIEW_BOX = (() => {
  const xs = OUTLINE.map(([x]) => x)
  const ys = OUTLINE.map(([, y]) => y)
  const room = 0.12
  const left = Math.min(...xs) - room
  const top = Math.min(...ys) - room
  return [
    left,
    top,
    Math.max(...xs) + room - left,
    Math.max(...ys) + room - top,
  ]
    .map(round)
    .join(' ')
})()

const pointsOf = (points: readonly Point[]) =>
  points.map(([x, y]) => `${round(x)},${round(y)}`).join(' ')

function round(n: number): number {
  return Math.round(n * 1000) / 1000
}

export function PyraminxIcon() {
  return (
    <svg
      className="cube-icon"
      viewBox={VIEW_BOX}
      aria-hidden="true"
      focusable="false"
    >
      <polygon
        points={pointsOf(OUTLINE)}
        fill="#1c1c22"
        stroke="#1c1c22"
        strokeWidth="0.1"
        strokeLinejoin="round"
      />
      {STICKERS.map(({ color, triangle }) => (
        <polygon
          key={pointsOf(triangle)}
          points={pointsOf(triangle)}
          fill={STICKER_COLORS[color]}
        />
      ))}
    </svg>
  )
}

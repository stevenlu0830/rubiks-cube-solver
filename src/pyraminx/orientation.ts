import { Quaternion, Vector3 } from 'three'
import {
  cameraDirection,
  screenUpFor,
  type CameraSetup,
} from '../view/camera.ts'
import type { SwipeTurns } from '../view/swipeTurns.ts'
import { CORNER_POSITIONS, faceNormal, STICKER_LAYOUTS } from './layout.ts'
import { turnedCell, type CornerMap } from './moves.ts'
import {
  PYRAMINX_CORNERS,
  PYRAMINX_FACES,
  type PyraminxCorner,
  type PyraminxFace,
} from './pyraminx.ts'

/**
 * Which way round the 3D Pyraminx is shown. As for the cubes (see
 * view/orientation.ts), this only turns the picture: the cells and their
 * colours never change.
 *
 * Sitting on a face with a corner on top, a Pyraminx can be held in exactly
 * 12 ways: any of its 4 faces underneath, turned any of 3 ways. All 12 look
 * the same shape, so after every turn it's snapped to the nearest of them.
 */

/**
 * The camera looks from in front, above and to the right, so the front
 * face fills most of the view and part of the right face shows the
 * Pyraminx is 3D. The front face leans back (about 19° from upright), so
 * from this high the camera looks at it nearly straight on. Chosen from
 * screenshots: further round, the front face's triangles get too narrow
 * to tap; less, and the right face is only a thin strip.
 */
const CAMERA_AZIMUTH = 40
const CAMERA_ELEVATION = 28

const CAMERA_DIRECTION = cameraDirection(CAMERA_AZIMUTH, CAMERA_ELEVATION)

/** The 3D direction that points straight up the screen. */
export const PYRAMINX_SCREEN_UP = screenUpFor(CAMERA_DIRECTION)

const UP_AXIS = new Vector3(0, 1, 0)
const RIGHT_AXIS = new Vector3(1, 0, 0)

/**
 * The camera, and the points that must fit in its view: the four corners,
 * and the path of the bottom corners round the top one as it turns. It's
 * aimed at the middle of the corners, so the Pyraminx sits in the middle
 * of the view while it's still.
 */
export const PYRAMINX_CAMERA: CameraSetup = {
  direction: CAMERA_DIRECTION,
  fit: [
    ...Object.values(CORNER_POSITIONS),
    ...Array.from({ length: 12 }, (_, i) =>
      CORNER_POSITIONS.B.clone().applyAxisAngle(UP_AXIS, (i * Math.PI) / 6),
    ),
  ],
  centreOn: Object.values(CORNER_POSITIONS),
}

/** How far the Pyraminx tips over to bring its bottom face to the front: the angle between two faces' outward directions. */
const TIP_OVER = Math.acos(-1 / 3)
/** Which way the front face points (it leans back): the axis the Pyraminx spins about to stand the right way up after tipping back. */
const FRONT_AXIS = faceNormal('F')

/**
 * Each swipe turns the whole Pyraminx:
 * - left: a third of a turn about the top corner, clockwise seen from
 *   above, so the right face comes to the front;
 * - right: the other way, so the left face comes to the front;
 * - up: tipped back, so the bottom face comes up to the front, then spun
 *   half a turn so a corner is on top again;
 * - down: tipped forwards, so the front face goes underneath, then spun
 *   half a turn round so the old bottom face is at the front.
 *
 * Up and down end the same way: the front and bottom faces swap places,
 * and so do the left and right faces. Swiping up or down again swaps them
 * back.
 */
export const PYRAMINX_SWIPES: SwipeTurns = {
  turns: {
    left: {
      steps: [{ axis: UP_AXIS, angle: (-2 * Math.PI) / 3 }],
      durationMs: 300,
    },
    right: {
      steps: [{ axis: UP_AXIS, angle: (2 * Math.PI) / 3 }],
      durationMs: 300,
    },
    up: {
      steps: [
        { axis: RIGHT_AXIS, angle: -TIP_OVER },
        { axis: FRONT_AXIS, angle: -Math.PI },
      ],
      durationMs: 650,
    },
    down: {
      steps: [
        { axis: RIGHT_AXIS, angle: TIP_OVER },
        { axis: UP_AXIS, angle: -Math.PI },
      ],
      durationMs: 650,
    },
  },
  snap: snapToPyraminxOrientation,
}

/**
 * The 12 ways to hold it, as exact rotations: everything a third of a turn
 * about the top corner and a half turn swapping the front and bottom faces
 * can reach. The first is the standard way, unturned.
 */
export const PYRAMINX_ORIENTATIONS: readonly Quaternion[] = (() => {
  const third = new Quaternion().setFromAxisAngle(UP_AXIS, (2 * Math.PI) / 3)
  // The half turn's axis goes through the middle of the bottom front edge
  // (between corners L and R) and the middle of the top back one (U to B).
  const flipAxis = CORNER_POSITIONS.L.clone()
    .add(CORNER_POSITIONS.R)
    .normalize()
  const flip = new Quaternion().setFromAxisAngle(flipAxis, Math.PI)
  const found = [new Quaternion()]
  for (let i = 0; i < found.length; i++) {
    for (const turn of [third, flip]) {
      const next = turn.clone().multiply(found[i]).normalize()
      if (!found.some((q) => Math.abs(q.dot(next)) > 0.9999)) found.push(next)
    }
  }
  return found
})()

/** The nearest of the 12 ways to hold it: an orientation a swipe has turned, with its rounding errors removed. */
export function snapToPyraminxOrientation(rotation: Quaternion): Quaternion {
  let nearest = PYRAMINX_ORIENTATIONS[0]
  for (const candidate of PYRAMINX_ORIENTATIONS) {
    if (Math.abs(candidate.dot(rotation)) > Math.abs(nearest.dot(rotation))) {
      nearest = candidate
    }
  }
  return nearest.clone()
}

/** Which face points towards `direction` when the Pyraminx is shown in this orientation (the nearest, as faces aren't square to the screen). */
export function faceTowards(
  orientation: Quaternion,
  direction: Vector3,
): PyraminxFace {
  const facing = (face: PyraminxFace) =>
    faceNormal(face).applyQuaternion(orientation).dot(direction)
  return PYRAMINX_FACES.reduce((best, face) =>
    facing(face) > facing(best) ? face : best,
  )
}

/** The face at the front: the one towards the viewer. */
export function frontFace(orientation: Quaternion): PyraminxFace {
  return faceTowards(orientation, new Vector3(0, 0, 1))
}

/** The face underneath, which it sits on. */
export function bottomFace(orientation: Quaternion): PyraminxFace {
  return faceTowards(orientation, new Vector3(0, -1, 0))
}

/** Where each corner is taken by turning the Pyraminx to this orientation (the nearest, after any rounding). */
function cornersMovedBy(orientation: Quaternion): CornerMap {
  return Object.fromEntries(
    PYRAMINX_CORNERS.map((corner) => {
      const moved = CORNER_POSITIONS[corner]
        .clone()
        .applyQuaternion(orientation)
      const distance = (to: PyraminxCorner) =>
        CORNER_POSITIONS[to].distanceToSquared(moved)
      return [
        corner,
        PYRAMINX_CORNERS.reduce((best, to) =>
          distance(to) < distance(best) ? to : best,
        ),
      ]
    }),
  ) as Record<PyraminxCorner, PyraminxCorner>
}

/**
 * The cells as the user sees them on screen, the Pyraminx version of
 * cubeAsShown (view/orientation.ts): triangle F0 is whatever is at the
 * top of the face towards them right now, D0 whatever is underneath at
 * the back corner, and so on. A solver given the Pyraminx this way gives
 * moves (U, L, …) for the corners the user actually sees, so they can hold
 * their real one the same way.
 */
export function pyraminxAsShown<T>(
  cells: readonly T[],
  orientation: Quaternion,
): T[] {
  // Each place on screen shows the triangle that turning back from it reaches.
  const back = cornersMovedBy(orientation.clone().invert())
  return cells.map((_, cell) => cells[turnedCell(cell, back)])
}

/**
 * Keeps the colour letters on the triangles the right way up (see
 * view/letters.ts for the cubes'). Each triangle can be spun a third of a
 * turn at a time and still fit its place, so it's spun (0–2 thirds) to
 * whichever way puts its letter closest to upright on screen. On a face
 * with a corner on top, as the front, left and right faces always have,
 * that's exactly upright.
 */
export function pyraminxLetterSpins(orientation: Quaternion): number[] {
  return STICKER_LAYOUTS.map(({ spun }) => {
    const upness = spun.map((quaternion) =>
      new Vector3(0, 1, 0)
        .applyQuaternion(quaternion)
        .applyQuaternion(orientation)
        .dot(PYRAMINX_SCREEN_UP),
    )
    return upness.indexOf(Math.max(...upness))
  })
}

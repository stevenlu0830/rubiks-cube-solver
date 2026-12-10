import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { applyMove } from '../../src/cube/moves.ts'
import { PUZZLE_3X3, PYRAMINX } from '../../src/cube/puzzle.ts'
import {
  pyraminxArrowPlacement,
  triangleMiddle,
} from '../../src/pyraminx/arrows.ts'
import { faceNormal } from '../../src/pyraminx/layout.ts'
import {
  describePyraminxMove,
  PYRAMINX_TURN_GUIDES,
  type Direction,
} from '../../src/pyraminx/moveGuide.ts'
import { PYRAMINX_MOVES, type PyraminxMove } from '../../src/pyraminx/moves.ts'
import { PYRAMINX_CAMERA } from '../../src/pyraminx/orientation.ts'
import {
  faceAndTriangle,
  PYRAMINX_CORNERS,
  TIPS,
} from '../../src/pyraminx/pyraminx.ts'
import { pyraminxTurnRotation } from '../../src/pyraminx/turns.ts'
import { describeTurn } from '../../src/solve/moveGuide.ts'
import { screenUpFor } from '../../src/view/camera.ts'
import { NUMBERED_PYRAMINX } from '../helpers/pyraminx.ts'

/** Which way is up, and right, on screen, for the Pyraminx's camera. */
const SCREEN_UP = screenUpFor(PYRAMINX_CAMERA.direction)
const SCREEN_RIGHT = new Vector3(0, 1, 0)
  .cross(PYRAMINX_CAMERA.direction)
  .normalize()

/** Which way a direction in 3D mostly points on screen. */
function onScreen(direction: Vector3): Direction {
  const right = direction.dot(SCREEN_RIGHT)
  const up = direction.dot(SCREEN_UP)
  if (Math.abs(right) > Math.abs(up)) return right > 0 ? 'right' : 'left'
  return up > 0 ? 'up' : 'down'
}

/** Which way the arrow for a move points, in 3D: its shape points along +x. */
const arrowDirection = (move: PyraminxMove) =>
  new Vector3(1, 0, 0).applyQuaternion(pyraminxArrowPlacement(move).quaternion)

/** Which way a point on the Pyraminx moves as a clockwise turn begins. */
function motionAt(point: Vector3, move: PyraminxMove): Vector3 {
  const { axis, angle } = pyraminxTurnRotation(move)
  return axis.clone().cross(point).multiplyScalar(Math.sign(angle))
}

describe('describePyraminxMove', () => {
  it.each([
    ['U', 'Turn the top corner clockwise (front stickers move left)'],
    ["U'", 'Turn the top corner anticlockwise (front stickers move right)'],
    ['L', 'Turn the left corner clockwise (front stickers move down)'],
    ["L'", 'Turn the left corner anticlockwise (front stickers move up)'],
    ['R', 'Turn the right corner clockwise (front stickers move up)'],
    ["R'", 'Turn the right corner anticlockwise (front stickers move down)'],
    [
      'B',
      'Turn the back corner clockwise (stickers on the right face move up)',
    ],
    [
      "B'",
      'Turn the back corner anticlockwise (stickers on the right face move down)',
    ],
    ['u', 'Turn just the top tip clockwise (its front sticker moves left)'],
    [
      "r'",
      'Turn just the right tip anticlockwise (its front sticker moves down)',
    ],
    [
      'b',
      'Turn just the back tip clockwise (its sticker on the right face moves up)',
    ],
  ] as const)('describes %s as "%s"', (move, words) => {
    expect(describePyraminxMove(move)).toBe(words)
  })

  it('is what describeTurn says for a Pyraminx, while a cube’s U is its top face', () => {
    expect(describeTurn('U', PYRAMINX)).toBe(
      'Turn the top corner clockwise (front stickers move left)',
    )
    expect(describeTurn('U', PUZZLE_3X3)).toBe(
      'Turn the top face clockwise (front stickers move left)',
    )
  })
})

describe('PYRAMINX_TURN_GUIDES', () => {
  it.each(PYRAMINX_CORNERS)(
    "the %s corner's guide is a band of its layer round its tip, on a face in view",
    (corner) => {
      const { face, cells, tip } = PYRAMINX_TURN_GUIDES[corner]
      const turned = applyMove(NUMBERED_PYRAMINX, corner)
      for (const cell of [...cells, tip]) {
        expect(faceAndTriangle(cell).face).toBe(face)
        expect(turned[cell]).not.toBe(cell) // in the turning layer
      }
      expect(TIPS[PYRAMINX_CORNERS.indexOf(corner)].cells).toContain(tip)
      expect(cells).not.toContain(tip)
      // The front face, or for the back corner (not on it) the right face.
      expect(face).toBe(corner === 'B' ? 'R' : 'F')
    },
  )

  it.each(PYRAMINX_CORNERS)(
    "the %s corner's band is listed the way it moves during a clockwise turn",
    (corner) => {
      const { cells } = PYRAMINX_TURN_GUIDES[corner]
      const along = triangleMiddle(cells[2]).sub(triangleMiddle(cells[0]))
      for (const cell of cells) {
        expect(
          motionAt(triangleMiddle(cell), corner).dot(along),
        ).toBeGreaterThan(0)
      }
    },
  )
})

describe('pyraminxArrowPlacement', () => {
  it.each(PYRAMINX_MOVES)(
    'points %s the way its words say, as seen on screen',
    (move) => {
      const words = describePyraminxMove(move)
      expect(words).toContain(
        `move${/^[a-z]/.test(move) ? 's' : ''} ${onScreen(arrowDirection(move))})`,
      )
    },
  )

  it.each(PYRAMINX_MOVES)(
    "lies flat on its guide's face, just off it, the way the stickers under it move (%s)",
    (move) => {
      const { position, quaternion, tipOnly } = pyraminxArrowPlacement(move)
      const guide = PYRAMINX_TURN_GUIDES[move[0].toUpperCase() as 'U']
      const normal = faceNormal(guide.face)
      expect(
        new Vector3(0, 0, 1).applyQuaternion(quaternion).distanceTo(normal),
      ).toBeLessThan(1e-9)
      // Just above the face's surface, where its stickers are.
      const surface = triangleMiddle(guide.tip).dot(normal)
      const lift = position.dot(normal) - surface
      expect(lift).toBeGreaterThan(0)
      expect(lift).toBeLessThan(0.05)
      expect(tipOnly).toBe(/^[a-z]/.test(move))
      const under = tipOnly
        ? triangleMiddle(guide.tip)
        : triangleMiddle(guide.cells[0])
            .add(triangleMiddle(guide.cells[2]))
            .multiplyScalar(0.5)
      expect(
        position.clone().addScaledVector(normal, -lift).distanceTo(under),
      ).toBeLessThan(1e-9)
      expect(motionAt(under, move).dot(arrowDirection(move))).toBeGreaterThan(0)
    },
  )

  it("points an anticlockwise turn's arrow the other way", () => {
    for (const move of PYRAMINX_MOVES.filter((m) => !m.endsWith("'"))) {
      const back = `${move}'` as PyraminxMove
      expect(arrowDirection(move).dot(arrowDirection(back))).toBeCloseTo(-1)
    }
  })
})

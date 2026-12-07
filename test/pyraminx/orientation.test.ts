import { PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import {
  CORNER_POSITIONS,
  faceNormal,
  STICKER_LAYOUTS,
  triangleCorners,
} from '../../src/pyraminx/layout.ts'
import { STICKER_SIDE } from '../../src/pyraminx/materials.ts'
import {
  bottomFace,
  frontFace,
  PYRAMINX_CAMERA,
  PYRAMINX_ORIENTATIONS,
  PYRAMINX_SCREEN_UP,
  PYRAMINX_SWIPES,
  pyraminxAsShown,
  pyraminxLetterSpins,
  snapToPyraminxOrientation,
} from '../../src/pyraminx/orientation.ts'
import {
  FACE_CORNERS,
  faceAndTriangle,
  pyraminxCell,
  PYRAMINX_CORNERS,
  PYRAMINX_FACES,
  solvedPyraminx,
} from '../../src/pyraminx/pyraminx.ts'
import { validatePyraminx } from '../../src/pyraminx/validate.ts'
import { NUMBERED_PYRAMINX, scrambledPyraminx } from '../helpers/pyraminx.ts'
import { CAMERA_FOV, placeCamera } from '../../src/view/camera.ts'
import type { SwipeDirection } from '../../src/view/gestures.ts'
import { partWayThrough, turnBy } from '../../src/view/swipeTurns.ts'

const SWIPES: SwipeDirection[] = ['left', 'right', 'up', 'down']

const swipe = (orientation: Quaternion, direction: SwipeDirection) =>
  turnBy(PYRAMINX_SWIPES, orientation, direction)
const swipeAll = (directions: SwipeDirection[]) =>
  directions.reduce(swipe, new Quaternion())

/** Two quaternions can describe the same rotation (q and -q). */
const sameRotation = (a: Quaternion, b: Quaternion) =>
  Math.abs(a.dot(b)) > 1 - 1e-9

const isOneOfThe12 = (q: Quaternion) =>
  PYRAMINX_ORIENTATIONS.some((orientation) => sameRotation(orientation, q))

describe('PYRAMINX_ORIENTATIONS', () => {
  it('has the 12 ways to hold it, starting unturned', () => {
    expect(PYRAMINX_ORIENTATIONS).toHaveLength(12)
    expect(sameRotation(PYRAMINX_ORIENTATIONS[0], new Quaternion())).toBe(true)
    for (const [i, a] of PYRAMINX_ORIENTATIONS.entries()) {
      for (const b of PYRAMINX_ORIENTATIONS.slice(i + 1)) {
        expect(sameRotation(a, b)).toBe(false)
      }
    }
  })

  it.each(PYRAMINX_ORIENTATIONS.map((q, i) => [i, q] as const))(
    'orientation %i: looks the same shape, a corner on top and a face underneath',
    (_, orientation) => {
      const corners = PYRAMINX_CORNERS.map((corner) =>
        CORNER_POSITIONS[corner].clone().applyQuaternion(orientation),
      )
      // The four corners land exactly where the four corners are unturned.
      for (const corner of PYRAMINX_CORNERS) {
        expect(
          Math.min(
            ...corners.map((point) =>
              point.distanceTo(CORNER_POSITIONS[corner]),
            ),
          ),
        ).toBeCloseTo(0)
      }
    },
  )

  it('shows each face at the front 3 ways, and underneath 3 ways', () => {
    const count = (faceOf: (q: Quaternion) => string) =>
      Object.fromEntries(
        PYRAMINX_FACES.map((face) => [
          face,
          PYRAMINX_ORIENTATIONS.filter((q) => faceOf(q) === face).length,
        ]),
      )
    expect(count(frontFace)).toEqual({ F: 3, L: 3, R: 3, D: 3 })
    expect(count(bottomFace)).toEqual({ F: 3, L: 3, R: 3, D: 3 })
  })
})

describe('snapToPyraminxOrientation', () => {
  it.each(PYRAMINX_ORIENTATIONS.map((q, i) => [i, q] as const))(
    'orientation %i: rounds a slightly crooked version back to exactly it',
    (_, orientation) => {
      const crooked = new Quaternion()
        .setFromAxisAngle(new Vector3(1, 2, 3).normalize(), 0.05)
        .multiply(orientation)
      const snapped = snapToPyraminxOrientation(crooked)
      expect(snapped.equals(orientation)).toBe(true)
      expect(snapped).not.toBe(orientation) // a copy, so nothing can change the 12
    },
  )
})

describe('swiping the Pyraminx', () => {
  it('turns the right face to the front with a left swipe, and the left face with a right swipe', () => {
    expect(frontFace(swipeAll(['left']))).toBe('R')
    expect(frontFace(swipeAll(['right']))).toBe('L')
    expect(frontFace(swipeAll(['left', 'left']))).toBe('L')
    // Always about the top corner: the bottom face stays underneath.
    expect(bottomFace(swipeAll(['left']))).toBe('D')
    expect(bottomFace(swipeAll(['right', 'right']))).toBe('D')
  })

  it('swaps the front and bottom faces with a swipe up or down, keeping a corner on top', () => {
    for (const direction of ['up', 'down'] as const) {
      const turned = swipeAll([direction])
      expect(frontFace(turned)).toBe('D')
      expect(bottomFace(turned)).toBe('F')
      // The back corner comes to the top, and the left and right faces swap.
      expect(
        CORNER_POSITIONS.B.clone()
          .applyQuaternion(turned)
          .distanceTo(CORNER_POSITIONS.U),
      ).toBeCloseTo(0)
      expect(faceNormal('L').applyQuaternion(turned).x).toBeGreaterThan(0.5)
    }
    expect(sameRotation(swipeAll(['up']), swipeAll(['down']))).toBe(true)
  })

  it('undoes each swipe with the opposite one, and comes round again after 3 left or right, or 2 up or down', () => {
    const unturned = new Quaternion()
    expect(sameRotation(swipeAll(['left', 'right']), unturned)).toBe(true)
    expect(sameRotation(swipeAll(['up', 'down']), unturned)).toBe(true)
    expect(sameRotation(swipeAll(['left', 'left', 'left']), unturned)).toBe(
      true,
    )
    expect(sameRotation(swipeAll(['up', 'up']), unturned)).toBe(true)
  })

  it('brings every face to the front, the bottom one with a swipe up', () => {
    expect(
      new Set(
        [[], ['left'], ['right'], ['up']].map((swipes) =>
          frontFace(swipeAll(swipes as SwipeDirection[])),
        ),
      ),
    ).toEqual(new Set(PYRAMINX_FACES))
  })

  it.each(PYRAMINX_ORIENTATIONS.map((q, i) => [i, q] as const))(
    'orientation %i: every swipe ends exactly on one of the 12, where its animation ends',
    (_, orientation) => {
      for (const direction of SWIPES) {
        const turned = swipe(orientation, direction)
        expect(isOneOfThe12(turned)).toBe(true)
        // The animation follows the swipe's steps; its end is the snapped orientation.
        const { steps } = PYRAMINX_SWIPES.turns[direction]
        expect(
          sameRotation(partWayThrough(steps, orientation, 1), turned),
        ).toBe(true)
      }
    },
  )

  it('reaches all 12 ways to hold it by swiping', () => {
    const found = [new Quaternion()]
    for (let i = 0; i < found.length; i++) {
      for (const direction of SWIPES) {
        const next = swipe(found[i], direction)
        if (!found.some((q) => sameRotation(q, next))) found.push(next)
      }
    }
    expect(found).toHaveLength(12)
  })

  it('tips it over towards the swipe first: a swipe up lifts the front face, a swipe down lowers it', () => {
    const frontMiddle = (direction: SwipeDirection) =>
      faceNormal('F').applyQuaternion(
        partWayThrough(
          PYRAMINX_SWIPES.turns[direction].steps,
          new Quaternion(),
          0.1,
        ),
      )
    expect(frontMiddle('up').y).toBeGreaterThan(faceNormal('F').y)
    expect(frontMiddle('down').y).toBeLessThan(faceNormal('F').y)
    expect(frontMiddle('left').x).toBeLessThan(0)
    expect(frontMiddle('right').x).toBeGreaterThan(0)
  })

  it('takes longer to tip it over than to turn it about its top corner', () => {
    const { turns } = PYRAMINX_SWIPES
    expect(turns.up.durationMs).toBeGreaterThan(turns.left.durationMs)
    expect(turns.down.durationMs).toBe(turns.up.durationMs)
    expect(turns.right.durationMs).toBe(turns.left.durationMs)
  })
})

/** Where the top of each cell's letter points, with the Pyraminx in `orientation`. */
function letterTops(orientation: Quaternion) {
  const spins = pyraminxLetterSpins(orientation)
  return STICKER_LAYOUTS.map(({ cell, spun }) => ({
    cell,
    spin: spins[cell],
    top: new Vector3(0, 1, 0)
      .applyQuaternion(spun[spins[cell]])
      .applyQuaternion(orientation),
    facing: faceNormal(faceAndTriangle(cell).face).applyQuaternion(orientation),
  }))
}

describe('pyraminxLetterSpins', () => {
  it('spins nothing on the Pyraminx held the standard way: each face is read with its top corner up', () => {
    const tops = letterTops(new Quaternion())
    for (const { cell, spin } of tops) {
      if (faceAndTriangle(cell).face !== 'D') expect(spin).toBe(0)
    }
  })

  it.each(PYRAMINX_ORIENTATIONS.map((q, i) => [i, q] as const))(
    'orientation %i: letters on the front face point straight at its top corner, and every letter you can see points up the screen',
    (_, orientation) => {
      const tops = letterTops(orientation)
      const front = frontFace(orientation)
      // The front face's corner on top, and the middle of the side across from it.
      const corners = FACE_CORNERS[front].map((corner) =>
        CORNER_POSITIONS[corner].clone().applyQuaternion(orientation),
      )
      const top = corners.reduce((a, b) => (b.y > a.y ? b : a))
      const middle = corners
        .reduce((sum, corner) => sum.add(corner), new Vector3())
        .divideScalar(3)
      const upTheFace = top.clone().sub(middle).normalize()
      const onFront = tops.filter(
        ({ cell }) => faceAndTriangle(cell).face === front,
      )
      expect(onFront).toHaveLength(9)
      for (const { top: letterTop } of onFront) {
        expect(letterTop.dot(upTheFace)).toBeCloseTo(1)
        expect(letterTop.dot(PYRAMINX_SCREEN_UP)).toBeGreaterThan(0.9)
      }
      const visible = tops.filter(
        ({ facing }) => facing.dot(PYRAMINX_CAMERA.direction) > 0.1,
      )
      expect(visible).toHaveLength(18) // the front and right faces
      for (const { top: letterTop } of visible) {
        expect(letterTop.dot(PYRAMINX_SCREEN_UP)).toBeGreaterThan(0.5)
      }
    },
  )

  it('turns letters a third of a turn when a face is shown with another corner on top', () => {
    // Swiped up, the left face is on the right with the B corner on top, not U.
    const spins = pyraminxLetterSpins(swipeAll(['up']))
    const left = spins.filter((_, cell) => faceAndTriangle(cell).face === 'L')
    expect(new Set(left).size).toBe(1)
    expect(left[0]).not.toBe(0)
  })
})

describe('PYRAMINX_CAMERA', () => {
  /** Where points land on a canvas `aspect` times as wide as tall, from -1 to 1 each way. */
  function onScreen(points: readonly Vector3[], aspect: number) {
    const camera = new PerspectiveCamera(CAMERA_FOV, aspect, 0.1, 100)
    placeCamera(camera, PYRAMINX_CAMERA, aspect)
    return points.map((point) => point.clone().project(camera))
  }

  const corners = Object.values(CORNER_POSITIONS)

  it('looks from in front, above and to the right, seeing the front face and part of the right face', () => {
    const { direction } = PYRAMINX_CAMERA
    expect(direction.x).toBeGreaterThan(0)
    expect(direction.y).toBeGreaterThan(0)
    expect(direction.z).toBeGreaterThan(direction.x)
    const facing = (face: 'F' | 'L' | 'R' | 'D') =>
      faceNormal(face).dot(direction)
    expect(facing('F')).toBeGreaterThan(0.75)
    expect(facing('R')).toBeGreaterThan(0.15)
    expect(facing('L')).toBeLessThan(0)
    expect(facing('D')).toBeLessThan(0)
  })

  // Tall phone, square, and wide desktop screens.
  it.each([0.45, 0.6, 1, 1.8])(
    'fits the Pyraminx on a %s-wide screen, still or turning about its top corner, in the middle',
    (aspect) => {
      for (const point of onScreen(PYRAMINX_CAMERA.fit, aspect)) {
        expect(Math.abs(point.x)).toBeLessThanOrEqual(1)
        expect(Math.abs(point.y)).toBeLessThanOrEqual(1)
      }
      const still = onScreen(corners, aspect)
      const [xs, ys] = [still.map((p) => p.x), still.map((p) => p.y)]
      // In the middle: about as much room on the left as on the right, and
      // above as below (not exactly: nearer parts look bigger).
      expect(Math.abs(Math.min(...xs) + Math.max(...xs))).toBeLessThan(0.12)
      expect(Math.abs(Math.min(...ys) + Math.max(...ys))).toBeLessThan(0.12)
      // As big as it can be, with room to turn: reaching the margin at one
      // edge of the screen at least.
      const reach = onScreen(PYRAMINX_CAMERA.fit, aspect).map((p) =>
        Math.max(Math.abs(p.x), Math.abs(p.y)),
      )
      expect(Math.max(...reach)).toBeGreaterThan(0.9)
    },
  )

  // WCAG 2.2 asks for anything to tap to be at least 24 pixels across. The
  // right face's strip is far narrower: as on the cubes, swipe to paint it.
  it('makes every front triangle at least 30px across on a 375px-wide phone, well over the 24 asked', () => {
    const [width, height] = [375, 527]
    const camera = new PerspectiveCamera(CAMERA_FOV, width / height, 0.1, 100)
    placeCamera(camera, PYRAMINX_CAMERA, width / height)
    /** The widest circle that fits in each sticker as seen on screen, in pixels. */
    const across = (face: 'F') =>
      STICKER_LAYOUTS.filter(
        ({ cell }) => faceAndTriangle(cell).face === face,
      ).map(({ cell }) => {
        const { face: f, n } = faceAndTriangle(cell)
        const [a, b, c] = triangleCorners(f, n).map((corner) => {
          const p = corner.clone().project(camera)
          return new Vector3((p.x * width) / 2, (p.y * height) / 2, 0)
        })
        const area = b.clone().sub(a).cross(c.clone().sub(a)).length() / 2
        const perimeter = a.distanceTo(b) + b.distanceTo(c) + c.distanceTo(a)
        // Each sticker fills STICKER_SIDE of its place.
        return ((4 * area) / perimeter) * STICKER_SIDE
      })
    expect(Math.min(...across('F'))).toBeGreaterThanOrEqual(30)
  })
})

describe('pyraminxAsShown', () => {
  /** The middle of a triangle on the 3D Pyraminx, unturned. */
  const middle = (cell: number) => {
    const { face, n } = faceAndTriangle(cell)
    const [a, b, c] = triangleCorners(face, n)
    return a.clone().add(b).add(c).divideScalar(3)
  }
  /** Every triangle of a face, as shown, and as numbered on the Pyraminx. */
  const face = (cells: readonly number[], name: 'F' | 'L' | 'R' | 'D') =>
    cells.slice(pyraminxCell(name, 0), pyraminxCell(name, 9))

  it('changes nothing held the standard way', () => {
    expect(pyraminxAsShown(NUMBERED_PYRAMINX, new Quaternion())).toEqual(
      NUMBERED_PYRAMINX,
    )
  })

  it('reads the right face as the front after a swipe left, and the left face after a swipe right, triangle for triangle', () => {
    const shownLeft = pyraminxAsShown(NUMBERED_PYRAMINX, swipeAll(['left']))
    expect(face(shownLeft, 'F')).toEqual(face(NUMBERED_PYRAMINX, 'R'))
    const shownRight = pyraminxAsShown(NUMBERED_PYRAMINX, swipeAll(['right']))
    expect(face(shownRight, 'F')).toEqual(face(NUMBERED_PYRAMINX, 'L'))
  })

  it('reads the bottom face as the front after a swipe up, triangle for triangle', () => {
    const shown = pyraminxAsShown(NUMBERED_PYRAMINX, swipeAll(['up']))
    expect(face(shown, 'F')).toEqual(face(NUMBERED_PYRAMINX, 'D'))
  })

  it.each(PYRAMINX_ORIENTATIONS.map((q, i) => [i, q] as const))(
    'puts each triangle where it shows on screen (orientation %i)',
    (_, orientation) => {
      const shown = pyraminxAsShown(NUMBERED_PYRAMINX, orientation)
      for (const [place, cell] of shown.entries()) {
        expect(
          middle(cell).applyQuaternion(orientation).distanceTo(middle(place)),
        ).toBeLessThan(1e-9)
      }
    },
  )

  it.each(PYRAMINX_ORIENTATIONS.map((q, i) => [i, q] as const))(
    'reads a real Pyraminx as a real one, and a solved one as solved (orientation %i)',
    (_, orientation) => {
      expect(
        validatePyraminx(pyraminxAsShown(solvedPyraminx(), orientation)),
      ).toEqual({ valid: true, solved: true })
      expect(
        validatePyraminx(pyraminxAsShown(scrambledPyraminx(9), orientation)),
      ).toEqual({ valid: true, solved: false })
    },
  )
})

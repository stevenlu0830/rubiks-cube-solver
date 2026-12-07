import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import {
  CORE,
  CORNER_POSITIONS,
  faceNormal,
  faceUp,
  latticePoint,
  OCTAHEDRON,
  PIECE_SCALE,
  PYRAMINX_PIECES,
  SMALL_PYRAMID,
  STICKER_LAYOUTS,
  triangleCorners,
} from '../../src/pyraminx/layout.ts'
import { STICKER_SIDE } from '../../src/pyraminx/materials.ts'
import {
  FACE_CORNERS,
  faceAndTriangle,
  OPPOSITE_CORNER,
  PYRAMINX_CORNERS,
  PYRAMINX_FACES,
} from '../../src/pyraminx/pyraminx.ts'
import { seededRandom } from '../helpers/seededRandom.ts'

const middleOf = (points: readonly Vector3[]) =>
  points
    .reduce((sum, point) => sum.add(point), new Vector3())
    .divideScalar(points.length)

const expectClose = (actual: Vector3, expected: Vector3, digits = 6) => {
  expect(actual.distanceTo(expected)).toBeCloseTo(0, digits)
}

/** Where a sticker's three corners are in 3D, its own shape turned and moved into place. */
function stickerCorners(cell: number): Vector3[] {
  const piece = PYRAMINX_PIECES.find(({ stickers }) =>
    stickers.some((sticker) => sticker.cell === cell),
  )!
  const sticker = STICKER_LAYOUTS[cell]
  const reach = STICKER_SIDE / Math.sqrt(3)
  return [90, 210, 330].map((degrees) => {
    const angle = ((sticker.pointsUp ? degrees : degrees + 180) * Math.PI) / 180
    return new Vector3(reach * Math.cos(angle), reach * Math.sin(angle), 0)
      .applyQuaternion(sticker.quaternion)
      .add(new Vector3(...sticker.offset))
      .add(new Vector3(...piece.position))
  })
}

/**
 * True if `point` is inside the convex solid with these corners (not on
 * its surface): on the inner side of every face, a face being any three
 * corners with all the others on one side of them.
 */
function isInside(point: Vector3, corners: readonly Vector3[]): boolean {
  for (const [a, p] of corners.entries()) {
    for (const [b, q] of corners.entries()) {
      for (const [c, r] of corners.entries()) {
        if (!(a < b && b < c)) continue
        const normal = q.clone().sub(p).cross(r.clone().sub(p))
        const others = corners
          .filter((_, i) => i !== a && i !== b && i !== c)
          .map((other) => other.clone().sub(p).dot(normal))
        if (!others.every((side) => Math.sign(side) === Math.sign(others[0])))
          continue
        const side = point.clone().sub(p).dot(normal)
        if (Math.sign(side) !== Math.sign(others[0]) || Math.abs(side) < 1e-9)
          return false
      }
    }
  }
  return true
}

/** A triangle shrunk towards its middle. */
const shrink = (corners: readonly Vector3[], scale: number) => {
  const middle = middleOf(corners)
  return corners.map((corner) => middle.clone().lerp(corner, scale))
}

describe('the 3D Pyraminx', () => {
  it('is a regular pyramid with edges 3 long, sitting on its bottom face, its middle at 0, 0, 0', () => {
    const corners = PYRAMINX_CORNERS.map((corner) => CORNER_POSITIONS[corner])
    for (const [i, a] of corners.entries()) {
      for (const b of corners.slice(i + 1)) {
        expect(a.distanceTo(b)).toBeCloseTo(3)
      }
    }
    expectClose(middleOf(corners), new Vector3())
    // U straight above, the other three level underneath.
    expect(CORNER_POSITIONS.U.x).toBe(0)
    expect(CORNER_POSITIONS.U.z).toBe(0)
    expect(CORNER_POSITIONS.L.y).toBeCloseTo(CORNER_POSITIONS.B.y)
    expect(CORNER_POSITIONS.R.y).toBeCloseTo(CORNER_POSITIONS.B.y)
    // L and R at the front, on the left and right; B at the back.
    expect(CORNER_POSITIONS.L.x).toBeLessThan(0)
    expect(CORNER_POSITIONS.R.x).toBeGreaterThan(0)
    expect(CORNER_POSITIONS.L.z).toBeCloseTo(CORNER_POSITIONS.R.z)
    expect(CORNER_POSITIONS.B.z).toBeLessThan(CORNER_POSITIONS.L.z)
  })

  it('has each face pointing outwards, away from its opposite corner: the front face at the viewer, the bottom face down', () => {
    for (const face of PYRAMINX_FACES) {
      const towardsOpposite = CORNER_POSITIONS[OPPOSITE_CORNER[face]]
        .clone()
        .normalize()
      expectClose(faceNormal(face), towardsOpposite.negate())
    }
    expect(faceNormal('F').z).toBeGreaterThan(0.9)
    expectClose(faceNormal('D'), new Vector3(0, -1, 0))
  })

  it('points each face\'s "up" at its top corner, along the face', () => {
    for (const face of PYRAMINX_FACES) {
      const up = faceUp(face)
      expect(up.dot(faceNormal(face))).toBeCloseTo(0)
      const top = CORNER_POSITIONS[FACE_CORNERS[face][0]]
      const [, left, right] = FACE_CORNERS[face].map(
        (corner) => CORNER_POSITIONS[corner],
      )
      const fromBottom = top.clone().sub(left.clone().lerp(right, 0.5))
      expect(fromBottom.normalize().dot(up)).toBeCloseTo(1)
    }
  })

  it('finds lattice points by shares of the corners', () => {
    expectClose(latticePoint([3, 0, 0, 0]), CORNER_POSITIONS.U)
    expectClose(latticePoint([0, 0, 0, 3]), CORNER_POSITIONS.B)
    expectClose(latticePoint([0, 0, 0, 0]), new Vector3())
    expectClose(
      latticePoint([0, 1, 2, 0]),
      CORNER_POSITIONS.L.clone().lerp(CORNER_POSITIONS.R, 2 / 3),
    )
  })
})

describe('triangleCorners', () => {
  it('cuts every face into 9 triangles with sides 1, covering it exactly', () => {
    for (const face of PYRAMINX_FACES) {
      let area = 0
      for (let n = 0; n < 9; n++) {
        const [a, b, c] = triangleCorners(face, n)
        expect(a.distanceTo(b)).toBeCloseTo(1)
        expect(b.distanceTo(c)).toBeCloseTo(1)
        expect(c.distanceTo(a)).toBeCloseTo(1)
        area += b.clone().sub(a).cross(c.clone().sub(a)).length() / 2
      }
      expect(area).toBeCloseTo((Math.sqrt(3) / 4) * 9)
    }
  })

  it('keeps every triangle on its face, in the face order of the drawing in pyraminx.ts', () => {
    for (const face of PYRAMINX_FACES) {
      const [top, left, right] = FACE_CORNERS[face].map(
        (corner) => CORNER_POSITIONS[corner],
      )
      for (let n = 0; n < 9; n++) {
        for (const corner of triangleCorners(face, n)) {
          expect(corner.clone().sub(top).dot(faceNormal(face))).toBeCloseTo(0)
        }
      }
      // The tips sit at the face's corners: triangle 0 at the top, 4 bottom left, 8 bottom right.
      expectClose(triangleCorners(face, 0)[0], top)
      expectClose(triangleCorners(face, 4)[1], left)
      expectClose(triangleCorners(face, 8)[2], right)
    }
  })
})

describe('PYRAMINX_PIECES', () => {
  it('has 4 tips and 6 edge pieces shaped as small pyramids, and 4 middle pieces as octahedra', () => {
    const shapes = (kind: string) =>
      PYRAMINX_PIECES.filter(({ piece }) => piece.kind === kind).map(
        ({ shape }) => shape,
      )
    expect(shapes('tip')).toEqual(Array(4).fill('pyramid'))
    expect(shapes('edge')).toEqual(Array(6).fill('pyramid'))
    expect(shapes('middle')).toEqual(Array(4).fill('octahedron'))
  })

  it('places each of the 36 cells exactly once', () => {
    const cells = PYRAMINX_PIECES.flatMap(({ stickers }) =>
      stickers.map(({ cell }) => cell),
    ).sort((a, b) => a - b)
    expect(cells).toEqual(Array.from({ length: 36 }, (_, i) => i))
    expect(STICKER_LAYOUTS.map(({ cell }) => cell)).toEqual(
      Array.from({ length: 36 }, (_, i) => i),
    )
  })

  it('fits the pieces and the core together into the whole Pyraminx, without overlapping', () => {
    const random = seededRandom(7)
    const solids = [
      ...PYRAMINX_PIECES.map(({ shape, position }) =>
        (shape === 'pyramid' ? SMALL_PYRAMID : OCTAHEDRON).map((corner) =>
          corner.clone().add(new Vector3(...position)),
        ),
      ),
      CORE,
    ]
    for (let i = 0; i < 2000; i++) {
      // A random point inside the whole Pyraminx.
      const shares = PYRAMINX_CORNERS.map(() => -Math.log(random()))
      const total = shares.reduce((a, b) => a + b)
      const point = PYRAMINX_CORNERS.reduce(
        (sum, corner, k) =>
          sum.addScaledVector(CORNER_POSITIONS[corner], shares[k] / total),
        new Vector3(),
      )
      const inside = solids.filter((corners) => isInside(point, corners))
      expect(inside).toHaveLength(1)
    }
  })

  it('makes the middle pieces octahedra with sides 1, round their middles', () => {
    expect(OCTAHEDRON).toHaveLength(6)
    for (const corner of OCTAHEDRON) {
      expect(corner.length()).toBeCloseTo(Math.SQRT1_2)
    }
    expectClose(middleOf(OCTAHEDRON), new Vector3())
    expectClose(middleOf(SMALL_PYRAMID), new Vector3())
  })

  it('puts each tip at its corner, and each piece where its stickers are', () => {
    for (const { piece, shape, position } of PYRAMINX_PIECES) {
      const middle = new Vector3(...position)
      const corners = (shape === 'pyramid' ? SMALL_PYRAMID : OCTAHEDRON).map(
        (corner) => corner.clone().add(middle),
      )
      if (piece.kind === 'tip') {
        const corner = CORNER_POSITIONS[piece.name as 'U']
        expect(
          Math.min(...corners.map((point) => point.distanceTo(corner))),
        ).toBeCloseTo(0)
      }
      // Every corner of each of its triangles is a corner of the piece.
      for (const cell of piece.cells) {
        const { face, n } = faceAndTriangle(cell)
        for (const point of triangleCorners(face, n)) {
          expect(
            Math.min(...corners.map((corner) => corner.distanceTo(point))),
          ).toBeCloseTo(0)
        }
      }
    }
  })
})

describe('STICKER_LAYOUTS', () => {
  it.each(Array.from({ length: 36 }, (_, cell) => cell))(
    'cell %i: lies on its triangle of its face, facing outwards, with a border of plastic round it',
    (cell) => {
      const { face, n } = faceAndTriangle(cell)
      const { quaternion } = STICKER_LAYOUTS[cell]
      expectClose(
        new Vector3(0, 0, 1).applyQuaternion(quaternion),
        faceNormal(face),
      )
      // Each triangle's place has sides 1, so the sticker is shrunk to STICKER_SIDE.
      const expected = shrink(triangleCorners(face, n), STICKER_SIDE)
      const actual = stickerCorners(cell)
      for (const corner of actual) {
        // Off by no more than the hairline the pieces are shrunk by, and the lift off the plastic.
        const nearest = Math.min(
          ...expected.map((point) => point.distanceTo(corner)),
        )
        expect(nearest).toBeLessThan((1 - PIECE_SCALE) * 1.5 + 0.005)
      }
      // Just outside the face, so it's never hidden by the plastic.
      const top = CORNER_POSITIONS[FACE_CORNERS[face][0]]
      const height = middleOf(actual).sub(top).dot(faceNormal(face))
      expect(Math.abs(height)).toBeLessThan(0.01)
    },
  )

  it('spins each sticker a third of a turn at a time about its own middle, still fitting its place', () => {
    for (const { spun, quaternion } of STICKER_LAYOUTS) {
      expect(spun).toHaveLength(3)
      expect(spun[0]).toBe(quaternion)
      const normal = new Vector3(0, 0, 1).applyQuaternion(quaternion)
      const up = new Vector3(0, 1, 0).applyQuaternion(quaternion)
      spun.forEach((turned, thirds) => {
        expectClose(new Vector3(0, 0, 1).applyQuaternion(turned), normal)
        const turnedUp = new Vector3(0, 1, 0).applyQuaternion(turned)
        expect(turnedUp.dot(up)).toBeCloseTo(
          Math.cos((thirds * 2 * Math.PI) / 3),
        )
      })
    }
  })
})

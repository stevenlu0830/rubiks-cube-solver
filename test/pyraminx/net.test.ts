import { describe, expect, it } from 'vitest'
import { applyMove } from '../../src/cube/moves.ts'
import { PYRAMINX_MOVES } from '../../src/pyraminx/moves.ts'
import {
  cornerOnMap,
  FACE_OUTLINES,
  middleOf,
  NET_HEIGHT,
  NET_WIDTH,
  STICKERS_ON_MAP,
  triangleIn,
  TRIANGLES_ON_MAP,
  turnOutlinesOnMap,
  type Point,
  type Triangle,
} from '../../src/pyraminx/net.ts'
import {
  EDGES,
  FACE_CORNERS,
  MIDDLES,
  pointsUp,
  PYRAMINX_FACES,
  TIPS,
  type PyraminxCorner,
} from '../../src/pyraminx/pyraminx.ts'

/** Twice the area, positive when the corners go round one way and negative the other. */
const turning = ([a, b, c]: Triangle) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

const same = (p: Point, q: Point) =>
  Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9

const hasCorner = (triangle: Triangle, point: Point) =>
  triangle.some((corner) => same(corner, point))

/** How many corners two triangles have in common: 2 when they share a side. */
const shared = (a: Triangle, b: Triangle) =>
  a.filter((corner) => hasCorner(b, corner)).length

const faceOnMap = (face: (typeof PYRAMINX_FACES)[number]): Triangle =>
  FACE_CORNERS[face].map((corner) =>
    cornerOnMap(face, corner),
  ) as unknown as Triangle

describe('triangleIn', () => {
  const face: Triangle = [
    [1, 0],
    [0, 2],
    [3, 2],
  ]

  it('cuts a face into 9 triangles of equal size that fill it', () => {
    const areas = Array.from({ length: 9 }, (_, n) =>
      Math.abs(turning(triangleIn(face, n))),
    )
    for (const area of areas) {
      expect(area).toBeCloseTo(Math.abs(turning(face)) / 9)
    }
    // No two in the same place, so between them they cover the face.
    const middles = Array.from({ length: 9 }, (_, n) =>
      middleOf(triangleIn(face, n)),
    )
    for (const [i, p] of middles.entries()) {
      for (const q of middles.slice(i + 1)) expect(same(p, q)).toBe(false)
    }
  })

  it("points 6 triangles the face's way and 3 the other way", () => {
    for (let n = 0; n < 9; n++) {
      expect(Math.sign(turning(triangleIn(face, n))), `triangle ${n}`).toBe(
        pointsUp(n) ? Math.sign(turning(face)) : -Math.sign(turning(face)),
      )
    }
  })

  it('puts triangles 0, 4 and 8 in the corners: top, bottom left, bottom right', () => {
    expect(hasCorner(triangleIn(face, 0), face[0])).toBe(true)
    expect(hasCorner(triangleIn(face, 4), face[1])).toBe(true)
    expect(hasCorner(triangleIn(face, 8), face[2])).toBe(true)
  })
})

describe('the map', () => {
  it('fits inside one big triangle pointing down', () => {
    for (const triangle of TRIANGLES_ON_MAP) {
      for (const [x, y] of triangle) {
        expect(x).toBeGreaterThanOrEqual(-1e-9)
        expect(x).toBeLessThanOrEqual(NET_WIDTH + 1e-9)
        expect(y).toBeGreaterThanOrEqual(-1e-9)
        expect(y).toBeLessThanOrEqual(NET_HEIGHT + 1e-9)
        // Below the big triangle's sloping sides, which meet at its bottom point (1, NET_HEIGHT).
        expect(y).toBeLessThanOrEqual(NET_HEIGHT * (1 - Math.abs(x - 1)) + 1e-9)
      }
    }
  })

  it('shows every face from outside, so all are read the same way round', () => {
    const ways = PYRAMINX_FACES.map((face) =>
      Math.sign(turning(faceOnMap(face))),
    )
    expect(new Set(ways).size).toBe(1)
  })

  it('unfolds the side faces from the front one, along the sides they share', () => {
    const joined = (
      a: (typeof PYRAMINX_FACES)[number],
      b: (typeof PYRAMINX_FACES)[number],
      along: readonly PyraminxCorner[],
    ) => {
      for (const corner of along) {
        expect(same(cornerOnMap(a, corner), cornerOnMap(b, corner))).toBe(true)
      }
    }
    joined('F', 'L', ['U', 'L'])
    joined('F', 'R', ['U', 'R'])
    joined('F', 'D', ['L', 'R'])
    // The B corner is cut apart, so it shows at all three points of the big triangle.
    const bs = (['L', 'R', 'D'] as const).map((face) => cornerOnMap(face, 'B'))
    expect(bs).toEqual([
      [0, 0],
      [2, 0],
      [1, NET_HEIGHT],
    ])
  })

  it("puts each tip's triangles at its corner", () => {
    for (const tip of TIPS) {
      for (const cell of tip.cells) {
        const face = PYRAMINX_FACES[Math.floor(cell / 9)]
        const corner = cornerOnMap(face, tip.name as PyraminxCorner)
        expect(hasCorner(TRIANGLES_ON_MAP[cell], corner), tip.name).toBe(true)
      }
    }
  })

  it("puts each middle piece's triangles against its tip's", () => {
    for (const [i, middle] of MIDDLES.entries()) {
      middle.cells.forEach((cell, k) => {
        const tipCell = TIPS[i].cells[k]
        expect(
          shared(TRIANGLES_ON_MAP[cell], TRIANGLES_ON_MAP[tipCell]),
          middle.name,
        ).toBe(2)
      })
    }
  })

  it("joins an edge piece's two triangles where its faces meet on the map", () => {
    for (const { name, cells } of EDGES) {
      const [a, b] = cells.map((cell) => TRIANGLES_ON_MAP[cell])
      // The front face meets the left, right and bottom faces; the others are cut apart.
      const meet = ['UL', 'UR', 'LR'].includes(name)
      expect(shared(a, b), name).toBe(meet ? 2 : 0)
    }
  })

  it('draws each sticker inside its place, leaving a gap round it', () => {
    for (const [cell, sticker] of STICKERS_ON_MAP.entries()) {
      const place = TRIANGLES_ON_MAP[cell]
      expect(Math.abs(turning(sticker))).toBeLessThan(Math.abs(turning(place)))
      const [x, y] = middleOf(sticker)
      const [px, py] = middleOf(place)
      expect(Math.hypot(x - px, y - py)).toBeLessThan(0.05)
    }
  })

  it('draws each face a little smaller than its place, so faces stand apart', () => {
    for (const face of PYRAMINX_FACES) {
      expect(Math.abs(turning(FACE_OUTLINES[face]))).toBeLessThan(
        Math.abs(turning(faceOnMap(face))),
      )
    }
  })
})

describe('turnOutlinesOnMap', () => {
  /** True if `point` is inside `triangle` (corners either way round). */
  const inside = (point: Point, [a, b, c]: Triangle) => {
    const sides = [
      turning([a, b, point]),
      turning([b, c, point]),
      turning([c, a, point]),
    ]
    return sides.every((side) => side > 0) || sides.every((side) => side < 0)
  }

  it.each(PYRAMINX_MOVES)(
    'outlines just the triangles %s turns, on each face its corner is on',
    (move) => {
      const outlines = turnOutlinesOnMap(move)
      expect(outlines).toHaveLength(3)
      const turned = applyMove(
        Array.from({ length: 36 }, (_, cell) => cell),
        move,
      )
      TRIANGLES_ON_MAP.forEach((triangle, cell) => {
        const outlined = outlines.some((outline) =>
          inside(middleOf(triangle), outline),
        )
        expect(outlined).toBe(turned[cell] !== cell)
      })
    },
  )

  it('outlines a layer two thirds of the way along the sides, a tip one third, inside its face', () => {
    const faceArea = Math.abs(turning(FACE_OUTLINES.F))
    const [layer] = turnOutlinesOnMap('U')
    const [tip] = turnOutlinesOnMap("u'")
    expect(Math.abs(turning(layer))).toBeCloseTo((faceArea * 4) / 9)
    expect(Math.abs(turning(tip))).toBeCloseTo(faceArea / 9)
    for (const outline of [...turnOutlinesOnMap('B'), layer, tip]) {
      expect(
        PYRAMINX_FACES.some((face) =>
          outline.every((point) =>
            inside(
              middleOf([point, middleOf(FACE_OUTLINES[face]), point]),
              FACE_OUTLINES[face],
            ),
          ),
        ),
      ).toBe(true)
    }
  })

  it("puts the back corner's outlines at the map's three outer corners, apart", () => {
    const outlines = turnOutlinesOnMap('B')
    for (const [i, a] of outlines.entries()) {
      for (const b of outlines.slice(i + 1)) expect(shared(a, b)).toBe(0)
    }
  })
})

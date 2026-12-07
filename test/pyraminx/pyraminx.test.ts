import { describe, expect, it } from 'vitest'
import { PYRAMINX } from '../../src/cube/puzzle.ts'
import {
  EDGES,
  FACE_CORNERS,
  faceAndTriangle,
  MIDDLES,
  OPPOSITE_CORNER,
  PIECES,
  pieceOf,
  pointsUp,
  PYRAMINX_CORNERS,
  PYRAMINX_FACES,
  PYRAMINX_SCHEME,
  pyraminxCell,
  rowOf,
  solvedPyraminx,
  TIPS,
  triangleName,
} from '../../src/pyraminx/pyraminx.ts'

const facesOf = (cells: readonly number[]) =>
  cells.map((cell) => faceAndTriangle(cell).face)

describe('numbering the triangles', () => {
  it('has 4 faces of 9 triangles, 36 in all, F L R D', () => {
    expect(PYRAMINX_FACES).toEqual(['F', 'L', 'R', 'D'])
    expect(pyraminxCell('F', 0)).toBe(0)
    expect(pyraminxCell('L', 0)).toBe(9)
    expect(pyraminxCell('R', 0)).toBe(18)
    expect(pyraminxCell('D', 0)).toBe(27)
    expect(pyraminxCell('D', 8)).toBe(PYRAMINX.cellCount - 1)
  })

  it('tells the face and triangle back from the cell', () => {
    for (const face of PYRAMINX_FACES) {
      for (let n = 0; n < 9; n++) {
        expect(faceAndTriangle(pyraminxCell(face, n))).toEqual({ face, n })
      }
    }
  })

  it('reads each face in rows of 1, 3 and 5, from the left', () => {
    const rows = Array.from({ length: 9 }, (_, n) => rowOf(n))
    expect(rows.map(({ row }) => row)).toEqual([0, 1, 1, 1, 2, 2, 2, 2, 2])
    expect(rows.map(({ along }) => along)).toEqual([0, 0, 1, 2, 0, 1, 2, 3, 4])
  })

  it('has 6 triangles pointing the way of the face and 3 the other way', () => {
    const up = Array.from({ length: 9 }, (_, n) => n).filter(pointsUp)
    expect(up).toEqual([0, 1, 3, 4, 6, 8])
  })
})

describe('triangleName', () => {
  it('names each triangle by its face, row and place along the row', () => {
    expect(triangleName(pyraminxCell('F', 0))).toBe(
      'front face, row 1, triangle 1',
    )
    expect(triangleName(pyraminxCell('L', 3))).toBe(
      'left face, row 2, triangle 3',
    )
    expect(triangleName(pyraminxCell('R', 4))).toBe(
      'right face, row 3, triangle 1',
    )
    expect(triangleName(pyraminxCell('D', 8))).toBe(
      'bottom face, row 3, triangle 5',
    )
  })
})

describe('corners', () => {
  it('gives each face three different corners, all but the one opposite it', () => {
    for (const face of PYRAMINX_FACES) {
      const corners = FACE_CORNERS[face]
      expect(new Set(corners).size, face).toBe(3)
      expect(corners, face).not.toContain(OPPOSITE_CORNER[face])
      expect([...corners, OPPOSITE_CORNER[face]].sort()).toEqual(
        [...PYRAMINX_CORNERS].sort(),
      )
    }
  })

  it('reads the front face as held: U on top, corner L bottom left, corner R bottom right', () => {
    expect(FACE_CORNERS.F).toEqual(['U', 'L', 'R'])
  })

  it('puts each corner on three faces, and each pair of corners on two', () => {
    for (const corner of PYRAMINX_CORNERS) {
      const faces = PYRAMINX_FACES.filter((face) =>
        FACE_CORNERS[face].includes(corner),
      )
      expect(faces, corner).toHaveLength(3)
    }
    for (const a of PYRAMINX_CORNERS) {
      for (const b of PYRAMINX_CORNERS.filter((corner) => corner !== a)) {
        const faces = PYRAMINX_FACES.filter(
          (face) =>
            FACE_CORNERS[face].includes(a) && FACE_CORNERS[face].includes(b),
        )
        expect(faces, `${a}${b}`).toHaveLength(2)
      }
    }
  })
})

describe('pieces', () => {
  it('has 4 tips, 4 middle pieces and 6 edge pieces', () => {
    expect(TIPS.map(({ name }) => name)).toEqual(['U', 'L', 'R', 'B'])
    expect(MIDDLES.map(({ name }) => name)).toEqual(['U', 'L', 'R', 'B'])
    expect(EDGES.map(({ name }) => name)).toEqual([
      'UL',
      'UR',
      'UB',
      'LR',
      'LB',
      'RB',
    ])
    expect(PIECES).toHaveLength(14)
  })

  it('puts every triangle on exactly one piece', () => {
    const cells = PIECES.flatMap(({ cells }) => cells)
    expect(cells).toHaveLength(PYRAMINX.cellCount)
    expect([...cells].sort((a, b) => a - b)).toEqual(
      Array.from({ length: PYRAMINX.cellCount }, (_, cell) => cell),
    )
    for (const piece of PIECES) {
      for (const cell of piece.cells) expect(pieceOf(cell)).toBe(piece)
    }
  })

  it('shows each tip and middle piece on the three faces round its corner', () => {
    for (const piece of [...TIPS, ...MIDDLES]) {
      const faces = facesOf(piece.cells)
      expect(faces, piece.name).toEqual(
        PYRAMINX_FACES.filter((face) =>
          FACE_CORNERS[face].includes(piece.name as never),
        ),
      )
    }
  })

  it('shows each edge piece on the two faces either side of it', () => {
    for (const { name, cells } of EDGES) {
      const [a, b] = name
      expect(facesOf(cells), name).toEqual(
        PYRAMINX_FACES.filter(
          (face) =>
            FACE_CORNERS[face].includes(a as never) &&
            FACE_CORNERS[face].includes(b as never),
        ),
      )
    }
  })

  it('has the same kinds of piece in the same places on every face', () => {
    for (const face of PYRAMINX_FACES) {
      const kinds = Array.from(
        { length: 9 },
        (_, n) => pieceOf(pyraminxCell(face, n)).kind,
      )
      expect(kinds, face).toEqual([
        'tip',
        'edge',
        'middle',
        'edge',
        'tip',
        'middle',
        'edge',
        'middle',
        'tip',
      ])
    }
  })

  it("puts a face's top corner pieces on its top two rows, and its other corners' at their ends of the bottom row", () => {
    for (const face of PYRAMINX_FACES) {
      const [top, left, right] = FACE_CORNERS[face]
      const at = (n: number) => pieceOf(pyraminxCell(face, n)).name
      expect([at(0), at(2)], face).toEqual([top, top])
      expect([at(4), at(5)], face).toEqual([left, left])
      expect([at(7), at(8)], face).toEqual([right, right])
      expect(at(1), face).toBe(EDGES.find(isBetween(top, left))!.name)
      expect(at(3), face).toBe(EDGES.find(isBetween(top, right))!.name)
      expect(at(6), face).toBe(EDGES.find(isBetween(left, right))!.name)
    }
  })
})

/** True for the edge piece between these two corners. */
const isBetween =
  (a: string, b: string) =>
  ({ name }: { name: string }) =>
    name === `${a}${b}` || name === `${b}${a}`

describe('solvedPyraminx', () => {
  const solved = solvedPyraminx()

  it('paints each face all one colour, 9 of each of the 4 colours', () => {
    expect(solved).toHaveLength(36)
    for (const face of PYRAMINX_FACES) {
      for (let n = 0; n < 9; n++) {
        expect(solved[pyraminxCell(face, n)]).toBe(PYRAMINX_SCHEME[face])
      }
    }
    expect(new Set(Object.values(PYRAMINX_SCHEME))).toEqual(
      new Set(PYRAMINX.colors),
    )
  })

  it("gives each corner's pieces every colour but the opposite face's", () => {
    for (const piece of [...TIPS, ...MIDDLES]) {
      const colors = piece.cells.map((cell) => solved[cell])
      expect(new Set(colors).size, piece.name).toBe(3)
      const opposite = PYRAMINX_FACES.find(
        (face) => OPPOSITE_CORNER[face] === piece.name,
      )!
      expect(colors, piece.name).not.toContain(PYRAMINX_SCHEME[opposite])
    }
  })

  it('gives each edge piece two colours, a different pair on each', () => {
    const pairs = EDGES.map(({ cells }) =>
      cells
        .map((cell) => solved[cell])
        .sort()
        .join('+'),
    )
    expect(new Set(pairs).size).toBe(6)
    for (const pair of pairs) expect(new Set(pair.split('+')).size).toBe(2)
  })
})

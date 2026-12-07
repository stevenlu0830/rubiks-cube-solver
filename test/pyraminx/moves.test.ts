import { Quaternion } from 'three'
import { describe, expect, it } from 'vitest'
import {
  applyMove,
  applyMoves,
  invertMove,
  isMove,
  parseMoves,
} from '../../src/cube/moves.ts'
import { PYRAMINX } from '../../src/cube/puzzle.ts'
import { CORNER_POSITIONS, triangleCorners } from '../../src/pyraminx/layout.ts'
import {
  clockwiseAbout,
  PYRAMINX_MOVES,
  type PyraminxMove,
} from '../../src/pyraminx/moves.ts'
import {
  faceAndTriangle,
  pieceOf,
  PYRAMINX_CORNERS,
  solvedPyraminx,
  type PyraminxCorner,
} from '../../src/pyraminx/pyraminx.ts'
import {
  cellNamed,
  NUMBERED_PYRAMINX as NUMBERED,
  scrambledPyraminx,
} from '../helpers/pyraminx.ts'

/**
 * Each clockwise layer turn, worked out by hand from the drawing in
 * pyraminx.ts: in each group of three, the first triangle's sticker goes
 * to the second's place, the second's to the third's, and the third's
 * back to the first's. The first group is the tip, which is all a tip
 * turn (u, l, r, b) moves; then the middle piece, then the edges.
 */
const CLOCKWISE: Record<PyraminxCorner, string[]> = {
  // Like a cube's U: the front's top goes to the left face.
  U: ['F0 L0 R0', 'F2 L2 R2', 'F1 L1 R1', 'F3 L3 R3'],
  L: ['F4 D8 L8', 'F5 D7 L7', 'F1 D6 L6', 'F6 D3 L3'],
  R: ['F8 R4 D4', 'F7 R5 D5', 'F3 R6 D6', 'F6 R1 D1'],
  B: ['L4 D0 R8', 'L5 D2 R7', 'L1 D3 R6', 'L6 D1 R3'],
}

/** The numbered cells after the stickers move round these groups of three. */
function cycled(groups: string[], backwards = false): number[] {
  const after = [...NUMBERED]
  for (const group of groups) {
    const [a, b, c] = group.split(' ').map(cellNamed)
    const [from, to] = backwards
      ? [
          [a, b, c],
          [c, a, b],
        ]
      : [
          [a, b, c],
          [b, c, a],
        ]
    from.forEach((cell, i) => (after[to[i]] = cell))
  }
  return after
}

const LAYER_MOVES = PYRAMINX_MOVES.filter((move) => /^[A-Z]/.test(move))
const TIP_MOVES = PYRAMINX_MOVES.filter((move) => /^[a-z]/.test(move))
const cornerOf = (move: PyraminxMove) => move[0].toUpperCase() as PyraminxCorner

describe('the moves', () => {
  it('has a layer turn and a tip turn at each corner, each either way', () => {
    expect(PYRAMINX_MOVES).toEqual([
      'U',
      "U'",
      'L',
      "L'",
      'R',
      "R'",
      'B',
      "B'",
      'u',
      "u'",
      'l',
      "l'",
      'r',
      "r'",
      'b',
      "b'",
    ])
  })

  it('reads them from text, as for a cube', () => {
    expect(parseMoves("U L' r b'")).toEqual(['U', "L'", 'r', "b'"])
    expect(PYRAMINX_MOVES.every(isMove)).toBe(true)
  })
})

describe('every move, with numbered triangles', () => {
  it.each(PYRAMINX_CORNERS)(
    '%s moves the tip, middle piece and edges at that corner clockwise',
    (corner) => {
      expect(applyMove(NUMBERED, corner)).toEqual(cycled(CLOCKWISE[corner]))
    },
  )

  it.each(PYRAMINX_CORNERS)("%s' moves them the other way", (corner) => {
    expect(applyMove(NUMBERED, `${corner}'`)).toEqual(
      cycled(CLOCKWISE[corner], true),
    )
  })

  it.each(PYRAMINX_CORNERS)(
    'the tip turn at %s moves only the tip',
    (corner) => {
      const tip = corner.toLowerCase() as PyraminxMove
      expect(applyMove(NUMBERED, tip)).toEqual(
        cycled(CLOCKWISE[corner].slice(0, 1)),
      )
      expect(applyMove(NUMBERED, `${tip}'` as PyraminxMove)).toEqual(
        cycled(CLOCKWISE[corner].slice(0, 1), true),
      )
    },
  )

  it.each(LAYER_MOVES)(
    '%s moves 12 triangles: those of the tip, middle piece and three edges at its corner',
    (move) => {
      const corner = cornerOf(move)
      const after = applyMove(NUMBERED, move)
      const moved = NUMBERED.filter((cell) => after[cell] !== cell)
      expect(moved).toHaveLength(12)
      for (const cell of moved) {
        expect(pieceOf(cell).name).toContain(corner)
      }
    },
  )

  it.each(TIP_MOVES)('%s moves only the 3 triangles of its tip', (move) => {
    const after = applyMove(NUMBERED, move)
    const moved = NUMBERED.filter((cell) => after[cell] !== cell)
    expect(moved).toHaveLength(3)
    for (const cell of moved) {
      expect(pieceOf(cell)).toMatchObject({ kind: 'tip', name: cornerOf(move) })
    }
  })

  it.each(PYRAMINX_MOVES)('%s keeps every piece in one piece', (move) => {
    const after = applyMove(NUMBERED, move)
    for (const cell of NUMBERED) {
      // The triangles now on a piece all came from one piece.
      const from = pieceOf(cell).cells.map((place) => pieceOf(after[place]))
      expect(new Set(from).size).toBe(1)
    }
  })
})

describe('turning in 3D', () => {
  /** The middle of a triangle on the 3D Pyraminx. */
  const middle = (cell: number) => {
    const { face, n } = faceAndTriangle(cell)
    const [a, b, c] = triangleCorners(face, n)
    return a.clone().add(b).add(c).divideScalar(3)
  }

  it.each(PYRAMINX_MOVES)(
    '%s takes each triangle where turning it a third of a turn round its corner in 3D does',
    (move) => {
      const axis = CORNER_POSITIONS[cornerOf(move)].clone().normalize()
      // Clockwise, seen from outside the corner, is a negative angle in three.js.
      const angle = ((move.endsWith("'") ? 1 : -1) * 2 * Math.PI) / 3
      const turn = new Quaternion().setFromAxisAngle(axis, angle)
      const after = applyMove(NUMBERED, move)
      for (const cell of NUMBERED) {
        const from = after[cell]
        if (from === cell) continue
        expect(
          middle(from).applyQuaternion(turn).distanceTo(middle(cell)),
        ).toBeLessThan(1e-9)
      }
    },
  )

  it('turns the other three corners round one place, clockwise as seen from the corner', () => {
    for (const corner of PYRAMINX_CORNERS) {
      const to = clockwiseAbout(corner)
      const axis = CORNER_POSITIONS[corner].clone().normalize()
      const turn = new Quaternion().setFromAxisAngle(axis, (-2 * Math.PI) / 3)
      for (const other of PYRAMINX_CORNERS) {
        expect(
          CORNER_POSITIONS[other]
            .clone()
            .applyQuaternion(turn)
            .distanceTo(CORNER_POSITIONS[to[other]]),
        ).toBeLessThan(1e-9)
      }
    }
  })

  it('takes the back corner round to the front right on a U turn, as seen from above', () => {
    expect(clockwiseAbout('U')).toEqual({ U: 'U', B: 'R', R: 'L', L: 'B' })
  })
})

describe('combining moves', () => {
  it.each(PYRAMINX_MOVES)('%s three times changes nothing', (move) => {
    expect(applyMoves(NUMBERED, [move, move, move])).toEqual(NUMBERED)
  })

  it.each(PYRAMINX_MOVES)('%s then its opposite changes nothing', (move) => {
    expect(applyMoves(NUMBERED, [move, invertMove(move)])).toEqual(NUMBERED)
  })

  it.each(PYRAMINX_MOVES)('%s changes something', (move) => {
    expect(applyMove(NUMBERED, move)).not.toEqual(NUMBERED)
  })

  it("U' is U twice", () => {
    expect(applyMove(NUMBERED, "U'")).toEqual(applyMoves(NUMBERED, ['U', 'U']))
  })

  it('turns a tip and the layer it is in in either order to the same place', () => {
    for (const corner of PYRAMINX_CORNERS) {
      const tip = corner.toLowerCase() as PyraminxMove
      expect(applyMoves(NUMBERED, [corner, tip])).toEqual(
        applyMoves(NUMBERED, [tip, corner]),
      )
    }
  })

  it('keeps 9 of each colour, however it is scrambled', () => {
    const scrambled = scrambledPyraminx(1)
    expect(scrambled).not.toEqual(solvedPyraminx())
    for (const color of PYRAMINX.colors) {
      expect(scrambled.filter((cell) => cell === color)).toHaveLength(9)
    }
  })

  it("turns no Pyraminx with a cube's moves, nor a cube with a half turn of a corner", () => {
    expect(() => applyMove(NUMBERED, 'F')).toThrow("A Pyraminx can't do F")
    expect(() => applyMove(NUMBERED, 'U2')).toThrow("A Pyraminx can't do U2")
    expect(() => applyMove(NUMBERED, 'x')).toThrow("A Pyraminx can't do x")
  })

  it('still turns a cube the way a cube turns', () => {
    const cube = Array.from({ length: 54 }, (_, cell) => cell)
    // A 3x3's U turns 20 stickers, not a Pyraminx's 12.
    const after = applyMove(cube, 'U')
    expect(cube.filter((cell) => after[cell] !== cell)).toHaveLength(20)
  })
})

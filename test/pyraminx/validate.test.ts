import { describe, expect, it } from 'vitest'
import { applyMoves } from '../../src/cube/moves.ts'
import type { Color, CubeState } from '../../src/cube/state.ts'
import type { Problem } from '../../src/cube/validate.ts'
import {
  EDGES,
  MIDDLES,
  solvedPyraminx,
  TIPS,
  type Piece,
} from '../../src/pyraminx/pyraminx.ts'
import { validatePyraminx } from '../../src/pyraminx/validate.ts'
import { pyraminxScramble, scrambledPyraminx } from '../helpers/pyraminx.ts'

/** Checks the Pyraminx fails with `problem`, and returns the failure for further checks. */
function expectProblem(state: CubeState, problem: Problem) {
  const result = validatePyraminx(state)
  if (result.valid) {
    throw new Error(`expected "${problem}", but the Pyraminx passed`)
  }
  expect(result.problem).toBe(problem)
  return { ...result, cells: sorted(result.cells) }
}

const sorted = (cells: readonly number[]) => cells.toSorted((a, b) => a - b)

/** A copy of `state` with the colours of cells a and b exchanged. */
const swapCells = (state: CubeState, a: number, b: number) => {
  const next = [...state]
  next[a] = state[b]
  next[b] = state[a]
  return next
}

/** A copy of `state` with these cells painted these colours. */
const painted = (state: CubeState, paints: [number, Color | null][]) => {
  const next = [...state]
  for (const [cell, color] of paints) next[cell] = color
  return next
}

const SEEDS = [1, 2, 3, 4, 5]

describe('real Pyraminxes pass every check', () => {
  it('reports a solved one as already solved', () => {
    expect(validatePyraminx(solvedPyraminx())).toEqual({
      valid: true,
      solved: true,
    })
  })

  it.each(SEEDS)('passes a scrambled one, not yet solved (seed %i)', (seed) => {
    expect(validatePyraminx(scrambledPyraminx(seed))).toEqual({
      valid: true,
      solved: false,
    })
  })

  it('passes one with only a tip twisted, which still needs solving', () => {
    expect(validatePyraminx(applyMoves(solvedPyraminx(), ['u']))).toEqual({
      valid: true,
      solved: false,
    })
  })

  it('passes things turning can do: two edges flipped at once, three edges moved round, a middle piece twisted on its own', () => {
    const start = scrambledPyraminx(8)
    const [a, b, c] = EDGES.map((edge) => edge.cells)
    const twoFlipped = painted(start, [
      [a[0], start[a[1]]],
      [a[1], start[a[0]]],
      [b[0], start[b[1]]],
      [b[1], start[b[0]]],
    ])
    const threeRound = painted(start, [
      [b[0], start[a[0]]],
      [b[1], start[a[1]]],
      [c[0], start[b[0]]],
      [c[1], start[b[1]]],
      [a[0], start[c[0]]],
      [a[1], start[c[1]]],
    ])
    const [x, y, z] = MIDDLES[3].cells
    const twisted = painted(start, [
      [x, start[y]],
      [y, start[z]],
      [z, start[x]],
    ])
    for (const state of [twoFlipped, threeRound, twisted]) {
      expect(validatePyraminx(state)).toEqual({ valid: true, solved: false })
    }
  })

  it('passes one in the mirror-image colours, solved or scrambled: the middle pieces say which colour each face is', () => {
    const mirrorColors = solvedPyraminx({
      F: 'green',
      L: 'blue',
      R: 'red',
      D: 'yellow',
    })
    expect(validatePyraminx(mirrorColors)).toEqual({
      valid: true,
      solved: true,
    })
    expect(
      validatePyraminx(applyMoves(mirrorColors, pyraminxScramble(6))),
    ).toEqual({ valid: true, solved: false })
  })
})

describe('each mistake, on a scrambled Pyraminx', () => {
  const start = scrambledPyraminx(7)
  /** A cell of this colour outside these cells. */
  const cellOf = (state: CubeState, color: Color, notIn: readonly number[]) =>
    state.findIndex((cell, i) => cell === color && !notIn.includes(i))

  it('points at blank triangles', () => {
    const result = expectProblem(
      painted(start, [
        [3, null],
        [30, null],
      ]),
      'unpainted',
    )
    expect(result.message).toBe(
      '2 triangles are still blank. Paint all 36 to match your Pyraminx.',
    )
    expect(result.cells).toEqual([3, 30])
    expect(
      expectProblem(painted(start, [[3, null]]), 'unpainted').message,
    ).toBe('1 triangle is still blank. Paint all 36 to match your Pyraminx.')
  })

  it('points at the colour there is too much of', () => {
    const recolored = painted(start, [[0, start[0] === 'red' ? 'blue' : 'red']])
    const result = expectProblem(recolored, 'color-count')
    expect(result.message).toMatch(
      /^Each colour needs exactly 9 triangles, but /,
    )
    const tooMany = recolored[0]
    expect(result.cells).toEqual(
      sorted(recolored.flatMap((cell, i) => (cell === tooMany ? [i] : []))),
    )
  })

  it('points at a tip with a colour twice', () => {
    const tip = TIPS[0].cells
    const twice = start[tip[1]]!
    const result = expectProblem(
      swapCells(start, tip[0], cellOf(start, twice, tip)),
      'corners',
    )
    expect(result.message).toMatch(
      new RegExp(`^A tip has ${twice} twice, so it can't exist`),
    )
    expect(result.cells).toEqual(expect.arrayContaining([...tip]))
  })

  it('points at a middle piece with one colour all round', () => {
    const middle = MIDDLES[2].cells
    const color = start[middle[0]]!
    // Two edge triangles of that colour take the middle piece's other two
    // colours, so there are still 9 of each.
    const [x, y] = EDGES.flatMap((edge) => edge.cells).filter(
      (cell) => start[cell] === color,
    )
    const state = painted(start, [
      [middle[1], color],
      [middle[2], color],
      [x, start[middle[1]]],
      [y, start[middle[2]]],
    ])
    const result = expectProblem(state, 'corners')
    expect(result.message).toBe(
      `A middle piece has ${color} on all three sides, so it can't exist.`,
    )
    expect(result.cells).toEqual(sorted(middle))
  })

  it('points at a tip and middle piece with different colours', () => {
    // The tips at two corners swapped over.
    const [u, l] = [TIPS[0].cells, TIPS[1].cells]
    const swapped = painted(
      start,
      u
        .map((cell, i) => [cell, start[l[i]]] as [number, Color | null])
        .concat(l.map((cell, i) => [cell, start[u[i]]])),
    )
    const result = expectProblem(swapped, 'corners')
    expect(result.message).toMatch(
      /^A tip has \w+, \w+ and \w+, but the middle piece next to it has \w+, \w+ and \w+\. They always have the same three colours\. \(2 corners have problems/,
    )
    expect(result.cells).toEqual(
      sorted([...u, ...l, ...MIDDLES[0].cells, ...MIDDLES[1].cells]),
    )
  })

  it('points at two corners with the same three colours', () => {
    // Corner L painted like corner U.
    const [lostColor] = ['yellow', 'green', 'blue', 'red'].filter(
      (color) => !TIPS[0].cells.some((cell) => start[cell] === color),
    ) as Color[]
    const [gained] = ['yellow', 'green', 'blue', 'red'].filter(
      (color) => !TIPS[1].cells.some((cell) => start[cell] === color),
    ) as Color[]
    const copied: [number, Color | null][] = [
      ...TIPS[1].cells.map((cell, i): [number, Color | null] => [
        cell,
        start[TIPS[0].cells[i]],
      ]),
      ...MIDDLES[1].cells.map((cell, i): [number, Color | null] => [
        cell,
        start[MIDDLES[0].cells[i]],
      ]),
    ]
    // Corner L has gained two of the colour it used to lack, and lost two
    // of the colour U lacks: two edge triangles change back.
    const edgeCells = EDGES.flatMap((edge) => edge.cells)
    const toFix = edgeCells.filter((cell) => start[cell] === gained).slice(0, 2)
    const state = painted(start, [
      ...copied,
      ...toFix.map((cell): [number, Color | null] => [cell, lostColor]),
    ])
    const result = expectProblem(state, 'corners')
    expect(result.message).toMatch(
      /^The \w+–\w+–\w+ corner appears more than once, so another corner is missing\./,
    )
    expect(result.cells).toEqual(
      sorted([
        ...TIPS[0].cells,
        ...MIDDLES[0].cells,
        ...TIPS[1].cells,
        ...MIDDLES[1].cells,
      ]),
    )
  })

  it.each([
    ['middle piece', MIDDLES],
    ['tip', TIPS],
  ] as const)(
    'points at a %s in mirror-image order',
    (name, pieces: readonly Piece[]) => {
      for (const piece of pieces) {
        const [a, b] = piece.cells
        const result = expectProblem(swapCells(start, a, b), 'corners')
        expect(result.message).toMatch(
          new RegExp(
            `^A ${name}'s colours \\(\\w+, \\w+ and \\w+\\) are in mirror-image order\\. Two of its triangles are probably swapped\\.$`,
          ),
        )
        expect(result.cells).toEqual(sorted(piece.cells))
      }
    },
  )

  it('points at an edge the same colour on both sides', () => {
    const [a, b] = EDGES[0].cells
    // A triangle of `a`'s colour on another edge, swapped with `b`.
    const other = EDGES.slice(1)
      .flatMap((edge) => edge.cells)
      .find((cell) => start[cell] === start[a])!
    const result = expectProblem(swapCells(start, b, other), 'edges')
    expect(result.message).toMatch(
      new RegExp(`^An edge is ${start[a]} on both sides, so it can't exist`),
    )
    expect(result.cells).toEqual(expect.arrayContaining([a, b]))
  })

  it('points at an edge that appears twice', () => {
    // Two edges with no colour in common, swapping a triangle each: each
    // becomes an edge already elsewhere.
    const [first] = EDGES
    const apart = EDGES.find((edge) =>
      edge.cells.every((cell) =>
        first.cells.every((mine) => start[mine] !== start[cell]),
      ),
    )!
    const result = expectProblem(
      swapCells(start, first.cells[1], apart.cells[1]),
      'edges',
    )
    expect(result.message).toMatch(
      /^The \w+–\w+ edge appears more than once, so another edge is missing\. Check the highlighted edges\.$/,
    )
    expect(result.cells).toEqual(expect.arrayContaining([...first.cells]))
  })

  it.each(EDGES.map((edge) => [edge.name, edge] as const))(
    'points at the %s edge flipped, outlining every edge',
    (_, edge) => {
      const result = expectProblem(
        swapCells(start, edge.cells[0], edge.cells[1]),
        'flip',
      )
      expect(result.message).toBe(
        'An edge is flipped: its two colours are the wrong way round. Check each edge against your Pyraminx.',
      )
      expect(result.cells).toEqual(sorted(EDGES.flatMap((e) => e.cells)))
    },
  )

  it('points at any two edges swapped, either way round, outlining every edge', () => {
    for (const [i, first] of EDGES.entries()) {
      for (const second of EDGES.slice(i + 1)) {
        const [a, b] = [first.cells, second.cells]
        // Turned round as well, both edges are flipped: still an even number.
        for (const crossed of [false, true]) {
          const swapped = painted(start, [
            [a[0], start[b[crossed ? 1 : 0]]],
            [a[1], start[b[crossed ? 0 : 1]]],
            [b[0], start[a[crossed ? 1 : 0]]],
            [b[1], start[a[crossed ? 0 : 1]]],
          ])
          const result = expectProblem(swapped, 'swap')
          expect(result.message).toBe(
            'Two edges seem to have swapped places. Check each edge against your Pyraminx.',
          )
          expect(result.cells).toEqual(sorted(EDGES.flatMap((e) => e.cells)))
        }
      }
    }
  })

  it.each(SEEDS)(
    'catches every swap of two triangles of different colours (seed %i)',
    (seed) => {
      const state = scrambledPyraminx(seed)
      for (let a = 0; a < state.length; a++) {
        for (let b = a + 1; b < state.length; b++) {
          if (state[a] === state[b]) continue
          expect(validatePyraminx(swapCells(state, a, b)).valid).toBe(false)
        }
      }
    },
  )
})

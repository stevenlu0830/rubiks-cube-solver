import { describe, expect, it } from 'vitest'
import type { Color } from '../../src/cube/puzzle.ts'
import type { CubeState } from '../../src/cube/state.ts'
import { EDGES, MIDDLES, TIPS } from '../../src/pyraminx/pyraminx.ts'
import { validatePyraminx } from '../../src/pyraminx/validate.ts'
import type { Classified } from '../../src/scan/classify.ts'
import { settlePyraminxCloseCalls } from '../../src/scan/pyraminxCloseCalls.ts'
import { scrambledPyraminx } from '../helpers/pyraminx.ts'

const SCRAMBLED = scrambledPyraminx(11)

/**
 * The colours a scan named for `pyraminx`, by cell: right, except for the
 * triangles in `wrong`, each named another colour. `choices` gives the
 * second choice (and how much worse it fits) of any triangle; the others'
 * second choice is some other colour, fitting far worse.
 */
function named(
  pyraminx: CubeState,
  wrong: Record<number, Color> = {},
  choices: Record<number, { color: Color; cost: number }> = {},
): Map<number, Classified> {
  return new Map(
    pyraminx.map((color, cell) => [
      cell,
      {
        color: wrong[cell] ?? color!,
        unsure: cell in choices,
        secondChoice: choices[cell] ?? {
          color: color === 'red' ? 'yellow' : 'red',
          cost: 50,
        },
      },
    ]),
  )
}

const colorsOf = (pyraminx: ReadonlyMap<number, Classified>) =>
  Array.from({ length: pyraminx.size }, (_, cell) => pyraminx.get(cell)!.color)

/** Two triangles of these pieces' first triangles, of different colours, named the other way round. */
function mixedUp(a: number, b: number, cost = 2) {
  const [colorA, colorB] = [SCRAMBLED[a]!, SCRAMBLED[b]!]
  const wrong: Record<number, Color> = { [a]: colorB, [b]: colorA }
  const choices = {
    [a]: { color: colorA, cost },
    [b]: { color: colorB, cost },
  }
  return { wrong, choices }
}

/** A triangle of a piece and one of another piece, in different colours. */
function twoTriangles(first: readonly number[], second: readonly number[]) {
  for (const a of first) {
    for (const b of second) {
      if (SCRAMBLED[a] !== SCRAMBLED[b]) return [a, b] as const
    }
  }
  throw new Error('No two colours to mix up')
}

describe('settlePyraminxCloseCalls', () => {
  it.each([
    ['a tip and an edge', TIPS[0].cells, EDGES[3].cells],
    ['two middle pieces', MIDDLES[1].cells, MIDDLES[2].cells],
    ['two edges', EDGES[0].cells, EDGES[5].cells],
  ])(
    'switches two triangles mixed up on %s, to the Pyraminx that passes the checks',
    (_, first, second) => {
      const [a, b] = twoTriangles(first, second)
      const { wrong, choices } = mixedUp(a, b)
      const scanned = named(SCRAMBLED, wrong, choices)
      expect(validatePyraminx(colorsOf(scanned)).valid).toBe(false)

      const settled = settlePyraminxCloseCalls(scanned)
      expect(colorsOf(settled)).toEqual(SCRAMBLED)
      // Still outlined for the user to check, with the other way as its second choice.
      expect(settled.get(a)).toEqual({
        color: SCRAMBLED[a],
        unsure: true,
        secondChoice: { color: wrong[a], cost: -2 },
      })
      expect(settled.get(b)?.unsure).toBe(true)
    },
  )

  it('leaves a Pyraminx that already passes the checks as it is', () => {
    const scanned = named(SCRAMBLED)
    expect(settlePyraminxCloseCalls(scanned)).toBe(scanned)
  })

  it('waits until every triangle is named', () => {
    const [a, b] = twoTriangles(TIPS[0].cells, EDGES[3].cells)
    const scanned = named(SCRAMBLED, mixedUp(a, b).wrong, mixedUp(a, b).choices)
    scanned.delete(0)
    expect(settlePyraminxCloseCalls(scanned)).toBe(scanned)
  })

  it("doesn't change triangles picked by hand", () => {
    const [a, b] = twoTriangles(TIPS[0].cells, EDGES[3].cells)
    const { wrong, choices } = mixedUp(a, b)
    const scanned = named(SCRAMBLED, wrong, choices)
    // Picked by hand: no second choice.
    for (const cell of [a, b]) {
      scanned.set(cell, { color: wrong[cell], unsure: false })
    }
    expect(settlePyraminxCloseCalls(scanned)).toBe(scanned)
  })

  it('leaves a far-fetched fix to the user: the photos must still fit', () => {
    const [a, b] = twoTriangles(TIPS[0].cells, EDGES[3].cells)
    const { wrong, choices } = mixedUp(a, b, 40) // 80 in all
    const scanned = named(SCRAMBLED, wrong, choices)
    expect(settlePyraminxCloseCalls(scanned)).toBe(scanned)
  })

  it('leaves it to the user when two different fixes fit just as well', () => {
    // An edge named flipped, its two colours the wrong way round. Flipping
    // it back passes the checks, but so does flipping another edge whose
    // colours were just as close a call: two edges flipped can be.
    const [a, b] = EDGES[0].cells
    const [c, d] = EDGES[5].cells
    const flip = (x: number, y: number) => ({
      [x]: { color: SCRAMBLED[y]!, cost: 2 },
      [y]: { color: SCRAMBLED[x]!, cost: 2 },
    })
    const wrong = { [a]: SCRAMBLED[b]!, [b]: SCRAMBLED[a]! }
    const choices = {
      [a]: { color: SCRAMBLED[a]!, cost: 2 },
      [b]: { color: SCRAMBLED[b]!, cost: 2 },
      ...flip(c, d),
    }
    const scanned = named(SCRAMBLED, wrong, choices)
    expect(validatePyraminx(colorsOf(scanned))).toMatchObject({
      problem: 'flip',
    })
    expect(settlePyraminxCloseCalls(scanned)).toBe(scanned)

    // With the other edge a less close call, flipping back the first wins.
    const clearer = named(SCRAMBLED, wrong, {
      ...choices,
      [c]: { color: SCRAMBLED[d]!, cost: 9 },
    })
    expect(colorsOf(settlePyraminxCloseCalls(clearer))).toEqual(SCRAMBLED)
  })

  it('is quick enough to run after every photo', () => {
    const [a, b] = twoTriangles(MIDDLES[1].cells, MIDDLES[2].cells)
    const scanned = named(SCRAMBLED, mixedUp(a, b).wrong, mixedUp(a, b).choices)
    // Every triangle a close call, so all 4,096 ways are tried.
    for (const [cell, square] of scanned) {
      scanned.set(cell, {
        ...square,
        secondChoice: { color: square.secondChoice!.color, cost: 5 },
      })
    }
    const started = performance.now()
    settlePyraminxCloseCalls(scanned)
    expect(performance.now() - started).toBeLessThan(100)
  })
})

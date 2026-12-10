/**
 * Settling a Pyraminx's close calls with its checks, as closeCalls.ts does
 * for a 2x2, 4x4 or 5x5.
 *
 * Once all four sides are in, the Pyraminx must pass the same checks as
 * before solving (validatePyraminx). If it doesn't, two colours mixed up
 * is the likeliest reason, and the triangles the app was least sure of
 * say where to look. So every combination of switching the closest calls
 * to their second-choice colours is put through the checks: the 12 closest
 * (2¹² = 4,096 ways), the triangles on pieces that can't exist, and those
 * the checks point at, first. Of the ways that pass, the one that fits the
 * photos best is kept, unless another fits just as well, or it would mean
 * recolouring so much it's a guess. The switched triangles stay outlined
 * for the user to check.
 */

import { PYRAMINX, type Color } from '../cube/puzzle.ts'
import type { Cell } from '../cube/state.ts'
import { EDGES, MIDDLES, TIPS } from '../pyraminx/pyraminx.ts'
import { validatePyraminx } from '../pyraminx/validate.ts'
import type { Classified } from './classify.ts'

/** The most triangles tried: 2 colours each, so 2¹² = 4,096 ways. */
const MOST_TRIED = 12

/**
 * The most a fix may cost in all: how much further its triangles' photos
 * are from their new colours than their old ones, added up (see
 * MOST_COST in closeCalls.ts, which is the same).
 */
const MOST_COST = 60

/** Fits closer together than this count as equally good. */
const TIE = 1e-9

/**
 * The Pyraminx's colours by cell, with close calls switched to their
 * second choice where that's the one clear way to a Pyraminx that passes
 * the checks. Unchanged until every triangle is named, if it already
 * passes, or if there's no single best way.
 */
export function settlePyraminxCloseCalls(
  named: ReadonlyMap<number, Classified>,
): ReadonlyMap<number, Classified> {
  const pyraminx: Cell[] = Array.from(
    { length: PYRAMINX.cellCount },
    (_, cell) => named.get(cell)?.color ?? null,
  )
  const check = validatePyraminx(pyraminx)
  // Switching a close call keeps the counts as they are, so it can't fix them.
  if (
    check.valid ||
    check.problem === 'unpainted' ||
    check.problem === 'color-count'
  ) {
    return named
  }

  const badPieces = badPiecesOf(pyraminx)
  const suspect = new Set([...badPieces.flat(), ...check.cells])
  const choices = [...named]
    .flatMap(([cell, { color, secondChoice }]) =>
      // A triangle that alone costs more than a fix may can't be part of one.
      secondChoice && secondChoice.cost <= MOST_COST
        ? [
            {
              cell,
              from: color,
              to: secondChoice.color,
              cost: secondChoice.cost,
              suspect: suspect.has(cell),
            },
          ]
        : [],
    )
    .sort((x, y) => Number(y.suspect) - Number(x.suspect) || x.cost - y.cost)
    .slice(0, MOST_TRIED)
  // A fix must switch a triangle of every piece that can't exist.
  const mustSwitch = badPieces.map((cells) =>
    choices.reduce(
      (bits, { cell }, k) => (cells.includes(cell) ? bits | (1 << k) : bits),
      0,
    ),
  )
  if (mustSwitch.includes(0)) return named // one can't be fixed

  let best: { switched: number; cost: number } | null = null
  /** How well the next best way that passes fits. */
  let nextBest = Infinity
  for (let switched = 1; switched < 2 ** choices.length; switched++) {
    if (mustSwitch.some((bits) => (switched & bits) === 0)) continue
    let cost = 0
    const change = new Map<Color, number>()
    choices.forEach(({ from, to, cost: switchCost }, k) => {
      if (!((switched >> k) & 1)) return
      cost += switchCost
      change.set(from, (change.get(from) ?? 0) - 1)
      change.set(to, (change.get(to) ?? 0) + 1)
    })
    // Quick to rule out first: there must still be 9 of each colour.
    if (cost > MOST_COST || [...change.values()].some((n) => n !== 0)) {
      continue
    }
    const tried = [...pyraminx]
    choices.forEach(({ cell, to }, k) => {
      if ((switched >> k) & 1) tried[cell] = to
    })
    if (!validatePyraminx(tried).valid) continue
    if (!best || cost < best.cost) {
      nextBest = best?.cost ?? Infinity
      best = { switched, cost }
    } else {
      nextBest = Math.min(nextBest, cost)
    }
  }
  if (!best || nextBest <= best.cost + TIE) return named

  const { switched } = best
  const settled = new Map(named)
  choices.forEach(({ cell, from, to, cost }, k) => {
    if (!((switched >> k) & 1)) return
    // Still a close call, so still outlined for the user to check.
    settled.set(cell, {
      color: to,
      unsure: true,
      secondChoice: { color: from, cost: -cost },
    })
  })
  return settled
}

/**
 * The pieces that can't exist as they're named, each as its cells: a tip
 * or middle piece with a colour twice, an edge the same colour both sides,
 * and a tip with different colours from the middle piece it turns with
 * (both, as either could be wrong).
 */
function badPiecesOf(pyraminx: readonly Cell[]): number[][] {
  const colorsOf = (cells: readonly number[]) =>
    new Set(cells.map((cell) => pyraminx[cell]))
  const bad: number[][] = []
  for (const { cells } of [...TIPS, ...MIDDLES, ...EDGES]) {
    if (colorsOf(cells).size < cells.length) bad.push([...cells])
  }
  TIPS.forEach((tip, i) => {
    const middle = MIDDLES[i]
    const tipColors = colorsOf(tip.cells)
    const middleColors = colorsOf(middle.cells)
    if ([...tipColors].some((color) => !middleColors.has(color))) {
      bad.push([...tip.cells, ...middle.cells])
    }
  })
  return bad
}

/**
 * Spotting a picture that will read badly, before the photo is taken: too
 * dark, glare on the stickers, or a phone that's moving.
 */

import type { Color } from '../cube/state.ts'
import type { Lab } from './colorSpace.ts'
import type { Square } from './sample.ts'

export type PictureProblem = 'dark' | 'glare' | 'moving'

/** What to tell the person about a problem, with `noun` the puzzle: "cube" or "Pyraminx". */
export function problemMessage(problem: PictureProblem, noun: string): string {
  switch (problem) {
    case 'dark':
      return 'Too dark: move somewhere brighter.'
    case 'glare':
      return `Shine on the stickers: tilt the ${noun} a little.`
    case 'moving':
      return 'Hold still…'
  }
}

/**
 * Too dark when even the brightest square is this dark (lightness, 0 to
 * 100). Phones brighten dim pictures themselves, so this only happens in
 * real gloom: in ordinary light, even blue stickers read about 30.
 */
const DARK = 20

/** Glare when this much of a coloured square is shine. */
const GLARE = 0.1

/**
 * Moving when the squares change by more than this between two looks, on
 * average (Lab distance). Camera noise is about 1 to 3.
 */
const MOVING = 10

/**
 * What's wrong with the picture, if anything, worst first. `named` is the
 * colour each square reads as; `before` is the previous look at the same
 * side, a moment earlier, if any.
 */
export function pictureProblem(
  squares: readonly Square[],
  readings: readonly Lab[],
  named: readonly Color[],
  before: readonly Lab[] | null,
): PictureProblem | null {
  if (Math.max(...readings.map(({ l }) => l)) < DARK) return 'dark'
  // A white sticker brightly lit can look like glare all over; that's fine.
  if (squares.some(({ glare }, n) => glare >= GLARE && named[n] !== 'white')) {
    return 'glare'
  }
  if (before && averageChange(before, readings) > MOVING) return 'moving'
  return null
}

/**
 * A square looks like a sticker when its edge is at least this much darker
 * than its middle (see Square.edge): black plastic round a sticker reads
 * 0.7 or more, even round a dark one in dim light; a wall or a table, about 0.
 */
const FRAMED = 0.35

/**
 * At least this share of the squares must look like stickers: 7 of a 3x3's
 * 9, 3 of a 2x2's 4, 12 of a 4x4's 16, 19 of a 5x5's 25. A cube not quite
 * lined up can miss a few.
 */
const FRAMED_SHARE = 0.75

/**
 * Whether the picture in the guide looks like a side of a cube, rather
 * than a wall or a table: before taking a photo by itself, the app should
 * be sure there's a cube to photograph.
 */
export function looksLikeSide(squares: readonly Square[]): boolean {
  const framed = squares.filter(({ edge }) => edge >= FRAMED).length
  return framed >= Math.ceil(FRAMED_SHARE * squares.length)
}

function averageChange(before: readonly Lab[], now: readonly Lab[]): number {
  const total = now.reduce(
    (sum, { l, a, b }, n) =>
      sum + Math.hypot(l - before[n].l, a - before[n].a, b - before[n].b),
    0,
  )
  return total / now.length
}

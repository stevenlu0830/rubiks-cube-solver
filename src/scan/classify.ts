/**
 * Naming the colour of each square the camera read.
 *
 * Each reading is compared with a reference for every colour (what that
 * colour looks like in a photo), and takes the name of the nearest one. The
 * references start as typical photo colours, then are learned from the
 * photos: each side's centre square on a 3x3, the squares themselves on a
 * 2x2, 4x4 or 5x5, and the triangles on a Pyraminx. Your own cube, in your
 * own light, is the best guide to what its colours look like.
 */

import { cubeOfSide, type CubePuzzle, type Puzzle } from '../cube/puzzle.ts'
import { centerOf, COLORS, type Color } from '../cube/state.ts'
import { cheapestAssignment } from './assign.ts'
import { chroma, rgbToLab, type Lab } from './colorSpace.ts'

/** What each colour looks like: the readings to compare with. */
export type References = Readonly<Record<Color, Lab>>

/**
 * Where to start: about what each sticker colour looks like in a phone
 * photo. That's duller and darker than the brand colours (in
 * src/view/colors.ts): a photo of white is light grey, for example. A
 * Pyraminx's four colours look like a cube's.
 */
export const PHOTO_COLORS: References = {
  white: rgbToLab([200, 200, 200]),
  yellow: rgbToLab([215, 205, 45]),
  green: rgbToLab([20, 150, 80]),
  blue: rgbToLab([20, 70, 165]),
  red: rgbToLab([175, 25, 40]),
  orange: rgbToLab([235, 100, 25]),
}

// How much each kind of difference counts. Hue (red, green, blue…) counts
// most. How vivid and how bright a colour is count for less, because a
// shadow or dim light changes both without changing the sticker's colour.
const HUE = 1
const VIVIDNESS = 0.5
const BRIGHTNESS = 0.5

/** How different two colours are, mostly by hue. 0 means the same. */
export function colorDistance(x: Lab, y: Lab): number {
  const brightness = x.l - y.l
  const vividness = chroma(x) - chroma(y)
  // Whatever difference across the colour wheel (a, b) isn't explained by
  // vividness is a difference in hue.
  const hueSquared = Math.max(
    0,
    (x.a - y.a) ** 2 + (x.b - y.b) ** 2 - vividness ** 2,
  )
  return Math.sqrt(
    (BRIGHTNESS * brightness) ** 2 +
      (VIVIDNESS * vividness) ** 2 +
      HUE ** 2 * hueSquared,
  )
}

/** The colour, of `colors`, whose reference is nearest to this reading. */
export function nearestColor(
  reading: Lab,
  references: References = PHOTO_COLORS,
  colors: readonly Color[] = COLORS,
): Color {
  return byDistance(reading, references, colors)[0]
}

/**
 * Names the centres of the sides scanned so far. Every side of a cube has a
 * different centre colour, so rather than naming each centre on its own,
 * this tries every way of giving them different colours, and keeps the one
 * that fits best overall. With six sides that's 720 ways: quick to try.
 *
 * That gets past centres that are hard to read on their own, like the white
 * one with a logo printed on it: once the other five colours are taken,
 * white is the only one left.
 *
 * `pinned` gives the colour of any centre the user has picked by hand: it
 * keeps that colour, and no other centre gets it.
 */
export function matchCenters(
  centers: readonly Lab[],
  references: References = PHOTO_COLORS,
  pinned: readonly (Color | null)[] = [],
): Color[] {
  if (centers.length > COLORS.length) {
    throw new RangeError('A cube only has six sides')
  }
  const taken = new Set(pinned.filter((color) => color !== null))
  let best: Color[] = []
  let bestTotal = Infinity
  const tryAll = (chosen: Color[], total: number) => {
    if (total >= bestTotal) return // already worse than the best: stop here
    if (chosen.length === centers.length) {
      best = chosen
      bestTotal = total
      return
    }
    const center = centers[chosen.length]
    const pin = pinned[chosen.length]
    if (pin) {
      tryAll([...chosen, pin], total)
      return
    }
    for (const color of COLORS) {
      if (chosen.includes(color) || taken.has(color)) continue
      tryAll(
        [...chosen, color],
        total + colorDistance(center, references[color]),
      )
    }
  }
  tryAll([], 0)
  return best
}

/** A square's colour as read, and whether the reading was a close call. */
export interface Classified {
  color: Color
  /**
   * True when it might well be another colour: another one was nearly as
   * close, or the "9 of each" rule (4 on a 2x2, 16 on a 4x4, 25 on a 5x5)
   * moved it off the colour it looked most like. The app outlines these for
   * the user to check.
   */
  unsure: boolean
  /**
   * For a square named from its photo: the next likeliest colour, and how
   * much worse the photo fits it than `color` (below 0 when the photo looks
   * more like it, and only "9 of each" moved it off). Not given for squares
   * picked by hand, or centres. See closeCalls.ts.
   */
  secondChoice?: { color: Color; cost: number }
}

/**
 * A square is a close call when the next nearest colour is less than this
 * much further away than the nearest (0.7: within about 40%).
 */
const SURE_RATIO = 0.7

/**
 * Names the colours of every side scanned so far. Each side is the readings
 * from one photo, row by row from the top left: 9 for a 3x3 (the centre is
 * reading 4), 4 for a 2x2, 16 for a 4x4, 25 for a 5x5 (the centre is
 * reading 12), or a Pyraminx's 9 triangles. `fixed` gives the colours the
 * user picked by hand for some squares (null for the rest); those always
 * stay as picked. `puzzle` says which puzzle it is: a cube can be told by
 * how many squares a side has, but a Pyraminx's side has 9, as a 3x3's does.
 *
 * Every square is shared out among the colours so that no colour gets more
 * squares than a real cube has (9 on a 3x3, 4 on a 2x2, 16 on a 4x4, 25 on
 * a 5x5, 9 of each of a Pyraminx's four), while each square stays as close
 * to its colour as possible overall. Squares that look like nothing else
 * keep their nearest colour; when, say, 11 squares look red on a 3x3, the
 * 2 least red of them go to the colour that's short, often orange. With
 * every side in, every colour ends up with exactly its share.
 *
 * What each colour looks like (the references squares are compared with)
 * starts as typical photo colours, `start`, and is then learned from the
 * photos: on a 3x3 from the centres (see classifyByCenters), on a 2x2,
 * 4x4, 5x5 or Pyraminx from the squares themselves (see classifyBySquares).
 */
export function classifySides(
  sides: readonly (readonly Lab[])[],
  {
    fixed = [],
    start = PHOTO_COLORS,
    puzzle,
  }: {
    fixed?: readonly (readonly (Color | null)[])[]
    start?: References
    puzzle?: Puzzle
  } = {},
): Classified[][] {
  if (sides.length === 0) return []
  const picked = sides.map((side, i) =>
    side.map((_, n) => fixed[i]?.[n] ?? null),
  )
  const which = puzzle ?? cubeOfSide(sides[0])
  if (which.shape === 'cube' && which.name === '3x3') {
    return classifyByCenters(sides, picked, start, which)
  }
  return classifyBySquares(sides, picked, start, {
    colors: which.colors,
    cellsPerColor: which.cellsPerColor,
    middle: which.shape === 'cube' && which.hasCenters ? centerOf(which) : null,
  })
}

/**
 * The colour of each side's centre, on a cube with centres that stay put
 * (see matchCenters): `picked` by hand, or else the best fit.
 */
function centerColorsOf(
  sides: readonly (readonly Lab[])[],
  picked: readonly (readonly (Color | null)[])[],
  start: References,
  middle: number,
): Color[] {
  return matchCenters(
    sides.map((side) => side[middle]),
    start,
    picked.map((side) => side[middle]),
  )
}

/**
 * A 3x3's sides:
 * 1. The centres are named by matchCenters.
 * 2. Each centre becomes the reference for its colour (unless it looks
 *    nothing like it, see below).
 * 3. The other squares are shared out (see shareOut).
 */
function classifyByCenters(
  sides: readonly (readonly Lab[])[],
  picked: readonly (readonly (Color | null)[])[],
  start: References,
  puzzle: CubePuzzle,
): Classified[][] {
  const middle = centerOf(puzzle)
  const centerColors = centerColorsOf(sides, picked, start, middle)
  const references: Record<Color, Lab> = { ...start }
  sides.forEach((side, i) => {
    const color = centerColors[i]
    // Light can make a colour look like its neighbour (warm light makes
    // white look yellow, say), so a centre still counts if its colour is the
    // nearest or the next nearest. But a logo can look like anything, and
    // mustn't become what white looks like.
    if (byDistance(side[middle], start).indexOf(color) < 2) {
      references[color] = side[middle]
    }
  })
  const given = sides.map((side, i) =>
    side.map((square, n) => {
      const color = n === middle ? centerColors[i] : picked[i][n]
      if (color === null) return null // shared out
      const unsure =
        picked[i][n] === null && nearestColor(square, references) !== color
      return { color, unsure }
    }),
  )
  return shareOut(sides, given, references, puzzle.cellsPerColor, COLORS)
}

/**
 * From this many squares on, a 2x2's, 4x4's or 5x5's colours are learned
 * from its photos: with fewer, most colours have only a square or two to
 * learn from. That's 3 sides of a 2x2, but the first side of a 4x4 or 5x5:
 * its 16 or 25 squares give 2 to 4 of each colour. Tried on made-up photos
 * of 4x4s in warm, dim and cool light, learning from the first side names
 * the squares of the first few sides as well as waiting for a third, or
 * better, and makes no difference once all six are in.
 */
const LEARN_FROM_SQUARES = 12

/** How many times to learn the colours and share the squares out again. */
const LEARNING_ROUNDS = 2

/**
 * A 2x2's, 4x4's or 5x5's sides. With no squares that stay put to learn
 * from (a 5x5 has six, but see below), the squares are first shared out by
 * typical photo colours. Once enough are in, each colour's reference
 * becomes the middle of the squares it got, and the squares are shared
 * out again by those: a better guide to your own cube in your own light.
 * Two rounds of that settle it.
 *
 * A 5x5's centres are named as a 3x3's are (see matchCenters), so each
 * side gets a different one: by typical photo colours to start with, then
 * again by what it learns each round. Warm light can make a white centre
 * in full light and a yellow one in shadow look like each other's typical
 * colours; its 24 other white squares and 24 yellow ones put that right.
 *
 * A 5x5 could learn from its six centres as a 3x3 does, but one square of
 * each colour, perhaps in shadow, is a poor guide next to 25. Tried on 200
 * made-up scans each in warm, dim and cool light, learning from every
 * square named the first side's squares better in dim light (7% wrong,
 * rather than 17%), and every square of every cube right in warm light
 * once all six sides were in (rather than 1 in 35 wrong). Both named every
 * square right in cool light.
 *
 * A Pyraminx is named the same way, from its 9 triangles a side, with only
 * its four colours to choose from.
 */
function classifyBySquares(
  sides: readonly (readonly Lab[])[],
  picked: readonly (readonly (Color | null)[])[],
  start: References,
  {
    colors,
    cellsPerColor,
    middle,
  }: {
    /** The colours the puzzle comes in. */
    colors: readonly Color[]
    cellsPerColor: number
    /** A 5x5's centre square, which stays put; null without one. */
    middle: number | null
  },
): Classified[][] {
  const given: (Classified | null)[][] = picked.map((side) =>
    side.map((color) => color && { color, unsure: false }),
  )
  /** Names a 5x5's centres by these references. */
  const nameCenters = (references: References) => {
    if (middle === null) return
    const centerColors = centerColorsOf(sides, picked, references, middle)
    centerColors.forEach((color, i) => {
      given[i][middle] = { color, unsure: false }
    })
  }
  let references = start
  nameCenters(references)
  let named = shareOut(sides, given, references, cellsPerColor, colors)
  if (sides.length * sides[0].length >= LEARN_FROM_SQUARES) {
    for (let round = 0; round < LEARNING_ROUNDS; round++) {
      references = learnedFrom(sides, named, start, colors)
      nameCenters(references)
      named = shareOut(sides, given, references, cellsPerColor, colors)
    }
  }
  if (middle !== null) {
    // A centre is a close call if it doesn't look most like its colour.
    named.forEach((side, i) => {
      if (picked[i][middle] !== null) return
      const unsure =
        nearestColor(sides[i][middle], references) !== side[middle].color
      side[middle] = { color: side[middle].color, unsure }
    })
  }
  return named
}

/**
 * Each colour's reference: the middle of the readings named that colour,
 * where at least two are, and it still looks like that colour (its nearest
 * or next nearest of `colors`, as for a 3x3's centres). Otherwise the
 * starting one.
 */
function learnedFrom(
  sides: readonly (readonly Lab[])[],
  named: readonly (readonly Classified[])[],
  start: References,
  colors: readonly Color[],
): References {
  const references: Record<Color, Lab> = { ...start }
  for (const color of colors) {
    const readings = sides.flatMap((side, i) =>
      side.filter((_, n) => named[i][n].color === color),
    )
    if (readings.length < 2) continue
    const middle = medianLab(readings)
    if (byDistance(middle, start, colors).indexOf(color) < 2) {
      references[color] = middle
    }
  }
  return references
}

/**
 * Names the squares not `given` a colour already: they're shared out among
 * `colors` so that no colour gets more than `perColor` squares, at the
 * lowest total distance from their colours' references.
 */
function shareOut(
  sides: readonly (readonly Lab[])[],
  given: readonly (readonly (Classified | null)[])[],
  references: References,
  perColor: number,
  colors: readonly Color[],
): Classified[][] {
  // How many of each colour's squares are already accounted for.
  const used = Object.fromEntries(COLORS.map((color) => [color, 0])) as Record<
    Color,
    number
  >
  for (const square of given.flat()) if (square) used[square.color]++
  const result = given.map((side) => [...side])

  // The rest: a row for each square, a column for each colour's spare slots.
  const squares = sides.flatMap((side, i) =>
    side.flatMap((reading, n) => (given[i][n] ? [] : [{ i, n, reading }])),
  )
  const slots = colors.flatMap((color) =>
    Array<Color>(Math.max(0, perColor - used[color])).fill(color),
  )
  const assignment = cheapestAssignment(
    squares.map(({ reading }) =>
      slots.map((color) => colorDistance(reading, references[color])),
    ),
  )
  squares.forEach(({ i, n, reading }, row) => {
    const color = slots[assignment[row]]
    const distance = (other: Color) => colorDistance(reading, references[other])
    const [nearest, next] = byDistance(reading, references, colors)
    const closeCall = distance(nearest) > SURE_RATIO * distance(next)
    const second = color === nearest ? next : nearest
    result[i][n] = {
      color,
      unsure: color !== nearest || closeCall,
      secondChoice: { color: second, cost: distance(second) - distance(color) },
    }
  })
  return result as Classified[][] // every square has its colour now
}

/** The middle value of each of l, a and b. */
function medianLab(readings: readonly Lab[]): Lab {
  const middle = (values: number[]) => {
    const sorted = values.sort((x, y) => x - y)
    const half = sorted.length / 2
    return Number.isInteger(half)
      ? (sorted[half - 1] + sorted[half]) / 2
      : sorted[Math.floor(half)]
  }
  return {
    l: middle(readings.map(({ l }) => l)),
    a: middle(readings.map(({ a }) => a)),
    b: middle(readings.map(({ b }) => b)),
  }
}

/** The colours (all six, unless given), nearest first. */
function byDistance(
  reading: Lab,
  references: References,
  colors: readonly Color[] = COLORS,
): Color[] {
  const distance = (color: Color) => colorDistance(reading, references[color])
  return [...colors].sort((x, y) => distance(x) - distance(y))
}

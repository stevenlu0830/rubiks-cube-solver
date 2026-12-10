import { Quaternion } from 'three'
import { describe, expect, it } from 'vitest'
import { PYRAMINX, PYRAMINX_COLORS, type Color } from '../../src/cube/puzzle.ts'
import type { CubeState, Face } from '../../src/cube/state.ts'
import {
  frontFace,
  PYRAMINX_ORIENTATIONS,
  pyraminxAsShown,
} from '../../src/pyraminx/orientation.ts'
import {
  pyraminxCell,
  PYRAMINX_FACES,
  solvedPyraminx,
} from '../../src/pyraminx/pyraminx.ts'
import { validatePyraminx } from '../../src/pyraminx/validate.ts'
import { classifySides } from '../../src/scan/classify.ts'
import { rgbToLab, type Rgb } from '../../src/scan/colorSpace.ts'
import {
  findTurnedPyraminxSides,
  nextPyraminxSideTurns,
  pyraminxFrontCells,
  pyraminxScreenSideOf,
  pyraminxTurnInstruction,
  readScannedPyraminx,
  repeatedPyraminxSide,
  turnPyraminxBySwipe,
  turnPyraminxSides,
  turnTriangles,
} from '../../src/scan/pyraminxSides.ts'
import type { ScannedSides } from '../../src/scan/sides.ts'
import { STICKER_COLORS } from '../../src/view/colors.ts'
import type { SwipeDirection } from '../../src/view/gestures.ts'
import { scrambledPyraminx } from '../helpers/pyraminx.ts'
import { seededRandom } from '../helpers/seededRandom.ts'

const START = new Quaternion()
const turn = (orientation: Quaternion, swipes: readonly SwipeDirection[]) =>
  swipes.reduce(turnPyraminxBySwipe, orientation)
const face = (name: Face) =>
  Array.from({ length: 9 }, (_, n) => pyraminxCell(name as never, n))

const BRAND = Object.fromEntries(
  PYRAMINX_COLORS.map((color) => {
    const hex = STICKER_COLORS[color]
    return [color, [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))]
  }),
) as unknown as Record<Color, Rgb>

/** Darker (a shadow) or brighter, by a factor. */
const shade = (rgb: Rgb, factor: number): Rgb =>
  rgb.map((c) => Math.min(255, Math.round(c * factor))) as unknown as Rgb

const LIGHTS: [string, (rgb: Rgb) => Rgb][] = [
  ['ordinary', (rgb) => rgb],
  // A warm bulb: more red, much less blue.
  [
    'warm',
    ([r, g, b]) => [
      Math.min(255, Math.round(r * 1.15)),
      Math.round(g * 0.95),
      Math.round(b * 0.5),
    ],
  ],
  // Dim: everything much darker, blue a little less so.
  [
    'dim',
    ([r, g, b]) => [
      Math.round(r * 0.45),
      Math.round(g * 0.45),
      Math.round(b * 0.5),
    ],
  ],
  // Daylight from a window: less red, more blue.
  [
    'cool',
    ([r, g, b]) => [
      Math.round(r * 0.8),
      Math.round(g * 0.95),
      Math.min(255, Math.round(b * 1.2)),
    ],
  ],
]

/**
 * Scans `pyraminx` the way the app says: a photo of the side in front,
 * then left, left again, and over. Each triangle is photographed in `light`,
 * anywhere from in shadow to brightly lit. `turned` holds one side's real
 * Pyraminx a third of a turn round from the 3D one, by mistake.
 */
function scan(
  pyraminx: CubeState,
  {
    light = (rgb: Rgb) => rgb,
    random = seededRandom(1),
    turned = {} as Partial<Record<Face, number>>,
  } = {},
): ScannedSides {
  const sides: ScannedSides = {}
  let orientation = START
  for (let side = 0; side < 4; side++) {
    const front = frontFace(orientation)
    const cells = pyraminxFrontCells(orientation)
    const shown = turnTriangles(cells, turned[front] ?? 0)
    const rgb = shown.map((cell) =>
      shade(light(BRAND[pyraminx[cell]!]), 0.7 + 0.45 * random()),
    )
    sides[front] = { cells, rgb, readings: rgb.map(rgbToLab) }
    const swipes = nextPyraminxSideTurns(
      orientation,
      new Set(Object.keys(sides) as Face[]),
    )
    if (swipes) orientation = turn(orientation, swipes)
  }
  return sides
}

const colorsOf = (named: ReadonlyMap<number, { color: Color }>) =>
  Array.from(
    { length: PYRAMINX.cellCount },
    (_, cell) => named.get(cell)?.color ?? null,
  )

describe('pyraminxFrontCells', () => {
  it('reads the face in front with the corner on top first, as the 3D Pyraminx shows it', () => {
    expect(pyraminxFrontCells(START)).toEqual(face('F'))
    // Turned left: the right face, still with U on top.
    expect(pyraminxFrontCells(turn(START, ['left']))).toEqual(face('R'))
    expect(pyraminxFrontCells(turn(START, ['left', 'left']))).toEqual(face('L'))
    // Turned over: the bottom face, with B on top.
    expect(pyraminxFrontCells(turn(START, ['up']))).toEqual(face('D'))
  })

  it('is always the face in front, triangle 0 on top, however it is turned', () => {
    for (const orientation of PYRAMINX_ORIENTATIONS) {
      const cells = pyraminxFrontCells(orientation)
      expect(cells).toEqual(
        pyraminxAsShown(
          Array.from({ length: 36 }, (_, cell) => cell),
          orientation,
        ).slice(0, 9),
      )
      expect(new Set(cells.map((cell) => Math.floor(cell / 9)))).toEqual(
        new Set([PYRAMINX_FACES.indexOf(frontFace(orientation) as never)]),
      )
    }
  })
})

describe('pyraminxScreenSideOf', () => {
  it('names each side by where it is on screen now', () => {
    expect(
      PYRAMINX_FACES.map((name) => pyraminxScreenSideOf(START, name)),
    ).toEqual(['front', 'left', 'right', 'bottom'])
    const left = turn(START, ['left'])
    expect(
      PYRAMINX_FACES.map((name) => pyraminxScreenSideOf(left, name)),
    ).toEqual(['left', 'right', 'front', 'bottom'])
  })
})

describe('turnTriangles', () => {
  it('turns a photo a third of a turn clockwise: the bottom left corner goes to the top', () => {
    const photo = [0, 1, 2, 3, 4, 5, 6, 7, 8]
    expect(turnTriangles(photo, 1)).toEqual([4, 6, 5, 1, 8, 7, 3, 2, 0])
    expect(turnTriangles(photo, 2)).toEqual(
      turnTriangles(turnTriangles(photo, 1), 1),
    )
    expect(turnTriangles(photo, 3)).toEqual(photo)
  })
})

describe('nextPyraminxSideTurns', () => {
  it('turns left, left again, then over: every side in three turns', () => {
    let orientation = START
    const scanned = new Set<Face>()
    const turns: SwipeDirection[][] = []
    expect(nextPyraminxSideTurns(orientation, scanned)).toEqual([])
    for (let side = 0; side < 4; side++) {
      scanned.add(frontFace(orientation))
      const swipes = nextPyraminxSideTurns(orientation, scanned)
      if (!swipes) break
      turns.push(swipes)
      orientation = turn(orientation, swipes)
    }
    expect(turns).toEqual([['left'], ['left'], ['up']])
    expect(scanned).toEqual(new Set(PYRAMINX_FACES))
    expect(nextPyraminxSideTurns(orientation, scanned)).toBeNull()
  })

  it('brings a side not scanned yet to the front in one turn, however it is held', () => {
    for (const orientation of PYRAMINX_ORIENTATIONS) {
      for (let mask = 1; mask < 15; mask++) {
        const scanned = new Set(
          PYRAMINX_FACES.filter((_, i) => (mask >> i) & 1),
        ) as Set<Face>
        const swipes = nextPyraminxSideTurns(orientation, scanned)!
        if (!scanned.has(frontFace(orientation))) {
          expect(swipes).toEqual([])
          continue
        }
        expect(swipes).toHaveLength(1)
        expect(scanned.has(frontFace(turn(orientation, swipes)))).toBe(false)
      }
    }
  })
})

describe('pyraminxTurnInstruction', () => {
  it('says how to turn a real Pyraminx, for a phone', () => {
    expect(pyraminxTurnInstruction(['left'])).toBe(
      'Turn your Pyraminx to the left, so its right side faces you',
    )
    expect(pyraminxTurnInstruction(['right'])).toBe(
      'Turn your Pyraminx to the right, so its left side faces you',
    )
    expect(pyraminxTurnInstruction(['up'])).toBe(
      'Turn your Pyraminx over, so its bottom side faces you, with the corner that was at the back on top',
    )
  })

  it('says it for a camera facing you, like a laptop', () => {
    expect(pyraminxTurnInstruction(['left'], { facingYou: true })).toBe(
      'Turn your Pyraminx to the left, so the side on your left faces the camera',
    )
    expect(pyraminxTurnInstruction(['up'], { facingYou: true })).toBe(
      'Turn your Pyraminx over, so its bottom side faces the camera, with the corner that was nearest you on top',
    )
  })

  it('says the corner that was at the back ends up on top when it is turned over', () => {
    // The back corner of the side in front is the one it doesn't have: B.
    // Turned over, the side in front is D, read with its top corner first: B.
    const over = turn(START, ['up'])
    expect(frontFace(over)).toBe('D')
    expect(pyraminxAsShown(solvedPyraminx(), over).slice(0, 9)).toEqual(
      Array(9).fill('yellow'),
    )
  })
})

describe('readScannedPyraminx', () => {
  it.each(LIGHTS)(
    'names every triangle of scrambled Pyraminxes in %s light',
    (_, light) => {
      const random = seededRandom(7)
      for (let seed = 1; seed <= 30; seed++) {
        const pyraminx = scrambledPyraminx(seed)
        const named = readScannedPyraminx(scan(pyraminx, { light, random }))
        expect(colorsOf(named), `seed ${seed}`).toEqual(pyraminx)
      }
    },
  )

  it('gives each of the four colours exactly 9 triangles, and no others', () => {
    // Every triangle the same red: 9 stay red, the rest are shared out.
    const red = rgbToLab(BRAND.red)
    const sides: ScannedSides = {}
    for (const name of PYRAMINX_FACES) {
      sides[name] = {
        cells: face(name),
        rgb: Array(9).fill(BRAND.red),
        readings: Array(9).fill(red),
      }
    }
    const colors = colorsOf(readScannedPyraminx(sides))
    for (const color of PYRAMINX_COLORS) {
      expect(colors.filter((c) => c === color)).toHaveLength(9)
    }
  })

  it('names the first side, before the others are in', () => {
    const pyraminx = scrambledPyraminx(3)
    const { F } = scan(pyraminx)
    const named = readScannedPyraminx({ F })
    expect(named.size).toBe(9)
    expect(face('F').map((cell) => named.get(cell)!.color)).toEqual(
      face('F').map((cell) => pyraminx[cell]),
    )
  })

  it('keeps colours picked by hand', () => {
    const pyraminx = scrambledPyraminx(4)
    const sides = scan(pyraminx)
    const cell = face('R')[3]
    const other = PYRAMINX_COLORS.find((color) => color !== pyraminx[cell])!
    expect(readScannedPyraminx(sides, { [cell]: other }).get(cell)).toEqual({
      color: other,
      unsure: false,
    })
  })

  it('learns a Pyraminx is a Pyraminx, though its sides have 9 like a 3x3', () => {
    const sides = scan(scrambledPyraminx(5))
    const named = classifySides([sides.F!.readings], { puzzle: PYRAMINX })
    for (const { color } of named[0]) {
      expect(PYRAMINX_COLORS).toContain(color)
    }
  })
})

describe('repeatedPyraminxSide', () => {
  it('spots a second photo of a side already scanned, held any way round', () => {
    const pyraminx = scrambledPyraminx(6)
    const sides = scan(pyraminx)
    for (const thirds of [0, 1, 2]) {
      const again = {
        F: sides.F,
        R: { ...sides.R!, readings: turnTriangles(sides.F!.readings, thirds) },
      }
      expect(repeatedPyraminxSide(again, 'R')).toBe('F')
    }
    expect(repeatedPyraminxSide({ F: sides.F, R: sides.R }, 'R')).toBeNull()
  })
})

describe('findTurnedPyraminxSides', () => {
  it('finds nothing to fix in a Pyraminx scanned right', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const sides = scan(scrambledPyraminx(seed))
      expect(
        findTurnedPyraminxSides(sides, readScannedPyraminx(sides)),
      ).toBeNull()
    }
  })

  it.each([
    ['F', 1],
    ['R', 2],
    ['L', 1],
    ['D', 2],
  ] as const)(
    'finds the %s side held turned (%i thirds), and turns it back',
    (name, thirds) => {
      let found = 0
      for (let seed = 1; seed <= 20; seed++) {
        const pyraminx = scrambledPyraminx(seed)
        const sides = scan(pyraminx, { turned: { [name]: thirds } })
        const named = readScannedPyraminx(sides)
        expect(validatePyraminx(colorsOf(named)).valid).toBe(false)
        const turns = findTurnedPyraminxSides(sides, named)
        if (!turns) continue // now and then, there's no telling
        found++
        expect(Object.keys(turns)).toEqual([name])
        const fixed = turnPyraminxSides(sides, {}, turns)
        expect(colorsOf(readScannedPyraminx(fixed.sides))).toEqual(pyraminx)
      }
      expect(found).toBeGreaterThanOrEqual(18)
    },
  )

  it('waits for all four sides', () => {
    const sides = scan(scrambledPyraminx(1), { turned: { F: 1 } })
    delete sides.D
    expect(
      findTurnedPyraminxSides(sides, readScannedPyraminx(sides)),
    ).toBeNull()
  })

  it('moves colours picked by hand with their triangles', () => {
    const sides = scan(scrambledPyraminx(2))
    const top = sides.F!.cells[0]
    const { fixes } = turnPyraminxSides(sides, { [top]: 'red' }, { F: 1 })
    // The photo's top triangle now goes where the turn takes it.
    expect(fixes).toEqual({ [turnTriangles(sides.F!.cells, 1)[0]]: 'red' })
  })

  it('is quick enough to run after every photo', () => {
    const sides = scan(scrambledPyraminx(9), { turned: { R: 1 } })
    const named = readScannedPyraminx(sides)
    const started = performance.now()
    for (let i = 0; i < 10; i++) findTurnedPyraminxSides(sides, named)
    expect((performance.now() - started) / 10).toBeLessThan(20)
  })
})

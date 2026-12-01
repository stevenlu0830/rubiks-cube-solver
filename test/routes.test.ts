import { describe, expect, it } from 'vitest'
import {
  PUZZLE_2X2,
  PUZZLE_3X3,
  PUZZLE_5X5,
  PYRAMINX,
} from '../src/cube/puzzle.ts'
import {
  hashFor,
  pageHeading,
  pageTitle,
  routeFromHash,
} from '../src/routes.ts'

describe('routeFromHash', () => {
  it('opens each puzzle at its own address: #/3x3, #/2x2, #/4x4, #/5x5 and #/pyraminx', () => {
    expect(routeFromHash('#/3x3')).toBe('3x3')
    expect(routeFromHash('#3x3')).toBe('3x3')
    expect(routeFromHash('#/2x2')).toBe('2x2')
    expect(routeFromHash('#/4x4')).toBe('4x4')
    expect(routeFromHash('#/5x5')).toBe('5x5')
    expect(routeFromHash('#/pyraminx')).toBe('pyraminx')
  })

  it('shows the picker with no address, or one it does not know', () => {
    for (const hash of [
      '',
      '#',
      '#/',
      '#/6x6',
      '#/3x3/extra',
      '#/3X3',
      '#/Pyraminx',
    ]) {
      expect(routeFromHash(hash), hash).toBe('picker')
    }
  })

  it('reads back every address it makes', () => {
    for (const route of [
      'picker',
      '2x2',
      '3x3',
      '4x4',
      '5x5',
      'pyraminx',
    ] as const) {
      expect(routeFromHash(hashFor(route))).toBe(route)
    }
  })
})

describe('pageTitle', () => {
  it('names the cube on its own page', () => {
    expect(pageTitle('picker')).toBe("Rubik's Cube Solver")
    expect(pageTitle('3x3')).toBe("3x3 · Rubik's Cube Solver")
    expect(pageTitle('2x2')).toBe("2x2 · Rubik's Cube Solver")
    expect(pageTitle('4x4')).toBe("4x4 · Rubik's Cube Solver")
    expect(pageTitle('5x5')).toBe("5x5 · Rubik's Cube Solver")
    expect(pageTitle('pyraminx')).toBe("Pyraminx · Rubik's Cube Solver")
  })
})

describe('pageHeading', () => {
  it("calls a cube's page a Cube Solver, and the Pyraminx's a Pyraminx Solver", () => {
    expect(pageHeading(PUZZLE_3X3)).toBe('3x3 Cube Solver')
    expect(pageHeading(PUZZLE_2X2)).toBe('2x2 Cube Solver')
    expect(pageHeading(PUZZLE_5X5)).toBe('5x5 Cube Solver')
    expect(pageHeading(PYRAMINX)).toBe('Pyraminx Solver')
  })
})

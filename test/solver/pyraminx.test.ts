import { Quaternion } from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { applyMove, applyMoves, invertMoves } from '../../src/cube/moves.ts'
import { isSolved, type CubeState } from '../../src/cube/state.ts'
import { PYRAMINX_MOVES } from '../../src/pyraminx/moves.ts'
import {
  PYRAMINX_ORIENTATIONS,
  pyraminxAsShown,
} from '../../src/pyraminx/orientation.ts'
import { EDGES, MIDDLES, solvedPyraminx } from '../../src/pyraminx/pyraminx.ts'
import { validatePyraminx } from '../../src/pyraminx/validate.ts'
import { toPyraminxFacelets } from '../../src/solver/facelets.ts'
import {
  initPyraminxSolver,
  LAYER_MOVES,
  MAX_LAYER_MOVES,
  nextPosition,
  piecesFromFacelets,
  positionNumber,
  POSITIONS,
  SOLVED_LETTERS,
  solvePyraminx,
  solverTables,
} from '../../src/solver/pyraminx.ts'
import { pyraminxScramble, scrambledPyraminx } from '../helpers/pyraminx.ts'
import { seededRandom } from '../helpers/seededRandom.ts'

/** Solves a painted Pyraminx the way the app does: letters, then the solver. */
const solve = (pyraminx: CubeState) =>
  solvePyraminx(toPyraminxFacelets(pyraminx))

const isTip = (move: string) => /^[a-z]/.test(move)

/** A copy of the letters with the triangles at a and b swapped. */
const swapped = (letters: string, a: number, b: number) => {
  const next = [...letters]
  ;[next[a], next[b]] = [letters[b], letters[a]]
  return next.join('')
}

beforeAll(() => initPyraminxSolver())

describe('the distance table', () => {
  it('holds one number for each of the 933,120 positions without the tips: about 1 MB', () => {
    expect(POSITIONS).toBe(933_120)
    expect(solverTables().distance.byteLength).toBe(933_120)
  })

  it('reaches every position, none more than 11 layer turns from solved, as is known for the Pyraminx', () => {
    const counts = Array<number>(MAX_LAYER_MOVES + 1).fill(0)
    for (const distance of solverTables().distance) {
      expect(distance).toBeGreaterThanOrEqual(0)
      counts[distance]++
    }
    expect(counts).toEqual([
      1, 8, 48, 288, 1728, 9896, 51808, 220111, 480467, 166276, 2457, 32,
    ])
  })

  it("moves between positions just as the app's own moves do", () => {
    const tables = solverTables()
    const random = seededRandom(41)
    for (let run = 0; run < 200; run++) {
      const letters = applyMoves(
        [...SOLVED_LETTERS],
        pyraminxScramble(run, 20),
      ).join('')
      const position = positionNumber(piecesFromFacelets(letters))
      const m = Math.floor(random() * LAYER_MOVES.length)
      const turned = applyMove([...letters], LAYER_MOVES[m]).join('')
      expect(nextPosition(tables, position, m)).toBe(
        positionNumber(piecesFromFacelets(turned)),
      )
    }
  })

  it('numbers solved 0, and gives different positions different numbers', () => {
    expect(positionNumber(piecesFromFacelets(SOLVED_LETTERS))).toBe(0)
    const numbers = new Set(
      [...LAYER_MOVES].map((move) =>
        positionNumber(
          piecesFromFacelets(applyMove([...SOLVED_LETTERS], move).join('')),
        ),
      ),
    )
    expect(numbers.size).toBe(LAYER_MOVES.length)
    expect(numbers.has(0)).toBe(false)
  })
})

describe('solvePyraminx', () => {
  it('needs no moves for a solved Pyraminx', () => {
    expect(solvePyraminx(SOLVED_LETTERS)).toEqual([])
  })

  it.each(PYRAMINX_MOVES)('undoes a single %s in one move', (move) => {
    expect(solve(applyMoves(solvedPyraminx(), [move]))).toEqual(
      invertMoves([move]),
    )
  })

  it('twists only the tips when nothing else is out of place', () => {
    const moves = solve(applyMoves(solvedPyraminx(), ['u', "l'", 'b']))
    expect(moves.toSorted()).toEqual(["b'", 'l', "u'"].toSorted())
  })

  it.each([1, 2, 3, 4, 5, 6, 7, 8])(
    'solves a scrambled Pyraminx in at most 11 layer turns, then at most 4 tip twists (seed %i)',
    (seed) => {
      const pyraminx = scrambledPyraminx(seed)
      const moves = solve(pyraminx)
      const layers = moves.filter((move) => !isTip(move))
      expect(moves.slice(0, layers.length)).toEqual(layers) // tips last
      expect(layers.length).toBeLessThanOrEqual(MAX_LAYER_MOVES)
      expect(moves.length - layers.length).toBeLessThanOrEqual(4)
      expect(isSolved(applyMoves(pyraminx, moves))).toBe(true)
    },
  )

  it('takes the fewest layer turns the table says are needed', () => {
    const pyraminx = scrambledPyraminx(9)
    const letters = toPyraminxFacelets(pyraminx)
    const fewest =
      solverTables().distance[positionNumber(piecesFromFacelets(letters))]
    expect(solvePyraminx(letters).filter((move) => !isTip(move))).toHaveLength(
      fewest,
    )
  })

  it.each(PYRAMINX_ORIENTATIONS.map((q, i) => [i, q] as const))(
    'solves it however it is held, read as shown (orientation %i)',
    (_, orientation: Quaternion) => {
      const shown = pyraminxAsShown(scrambledPyraminx(10), orientation)
      expect(validatePyraminx(shown).valid).toBe(true)
      expect(isSolved(applyMoves(shown, solve(shown)))).toBe(true)
    },
  )

  it('solves one in the mirror-image colours, as the middle pieces say which colour goes where', () => {
    const mirrorColors = solvedPyraminx({
      F: 'green',
      L: 'blue',
      R: 'red',
      D: 'yellow',
    })
    const pyraminx = applyMoves(mirrorColors, pyraminxScramble(11))
    expect(isSolved(applyMoves(pyraminx, solve(pyraminx)))).toBe(true)
  })

  it('refuses a Pyraminx that cannot exist, as the page would have caught', () => {
    const letters = toPyraminxFacelets(scrambledPyraminx(12))
    const [a, b] = EDGES[0].cells
    expect(() => solvePyraminx(swapped(letters, a, b))).toThrow(
      'An edge is flipped',
    )
    const [x, y] = MIDDLES[1].cells
    expect(() => solvePyraminx(swapped(letters, x, y))).toThrow(
      'Not a real middle piece',
    )
    const [first, second] = [EDGES[1].cells, EDGES[4].cells]
    const twoSwapped = swapped(
      swapped(letters, first[0], second[0]),
      first[1],
      second[1],
    )
    expect(() => solvePyraminx(twoSwapped)).toThrow('Two edges are swapped')
    expect(() => solvePyraminx('F'.repeat(35))).toThrow('Not a Pyraminx')
    expect(() => solvePyraminx(SOLVED_LETTERS.replace('F', 'U'))).toThrow(
      'Not a Pyraminx',
    )
  })
})

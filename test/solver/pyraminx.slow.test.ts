import { Quaternion } from 'three'
import { beforeAll, expect, it } from 'vitest'
import { applyMoves } from '../../src/cube/moves.ts'
import { isSolved } from '../../src/cube/state.ts'
import { PYRAMINX_MOVES } from '../../src/pyraminx/moves.ts'
import { solvedPyraminx } from '../../src/pyraminx/pyraminx.ts'
import {
  PYRAMINX_SWIPES,
  pyraminxAsShown,
} from '../../src/pyraminx/orientation.ts'
import { validatePyraminx } from '../../src/pyraminx/validate.ts'
import { toPyraminxFacelets } from '../../src/solver/facelets.ts'
import {
  initPyraminxSolver,
  MAX_LAYER_MOVES,
  piecesFromFacelets,
  positionNumber,
  solvePyraminx,
  solverTables,
} from '../../src/solver/pyraminx.ts'
import type { SwipeDirection } from '../../src/view/gestures.ts'
import { turnBy } from '../../src/view/swipeTurns.ts'
import { seededRandom } from '../helpers/seededRandom.ts'

/**
 * The long check of the Pyraminx solver (`npm run test:slow`): the full
 * journey a Pyraminx takes in the app, 1,000 times. Scramble it, turn the
 * view a random way, read it as shown, check it, solve it, and check it's
 * solved: in at most 15 moves, with the fewest layer turns possible (the
 * distance table says how many), and no tip twisted that didn't need it.
 */

const SWIPES: SwipeDirection[] = ['left', 'right', 'up', 'down']
const isTip = (move: string) => /^[a-z]/.test(move)

beforeAll(() => initPyraminxSolver())

it('solves 1,000 random Pyraminxes, whichever way they are held, in at most 15 moves', () => {
  const random = seededRandom(2028)
  const { distance } = solverTables()
  let longest = 0
  for (let run = 0; run < 1000; run++) {
    const scramble = Array.from(
      { length: 30 },
      () => PYRAMINX_MOVES[Math.floor(random() * PYRAMINX_MOVES.length)],
    )
    const pyraminx = applyMoves(solvedPyraminx(), scramble)
    const orientation = Array.from(
      { length: Math.floor(random() * 6) },
      () => SWIPES[Math.floor(random() * SWIPES.length)],
    ).reduce(
      (turned, swipe) => turnBy(PYRAMINX_SWIPES, turned, swipe),
      new Quaternion(),
    )
    const shown = pyraminxAsShown(pyraminx, orientation)
    expect(validatePyraminx(shown).valid).toBe(true)

    const facelets = toPyraminxFacelets(shown)
    const moves = solvePyraminx(facelets)
    const layers = moves.filter((move) => !isTip(move))
    const tips = moves.slice(layers.length)

    expect(moves.slice(0, layers.length)).toEqual(layers)
    expect(layers).toHaveLength(
      distance[positionNumber(piecesFromFacelets(facelets))],
    )
    expect(layers.length).toBeLessThanOrEqual(MAX_LAYER_MOVES)
    // Each tip twisted once at most, and only if it's out of place.
    expect(new Set(tips.map((move) => move[0])).size).toBe(tips.length)
    for (const tip of tips) {
      expect(
        isSolved(
          applyMoves(
            shown,
            moves.filter((move) => move !== tip),
          ),
        ),
      ).toBe(false)
    }
    expect(moves.length).toBeLessThanOrEqual(15)
    expect(isSolved(applyMoves(shown, moves))).toBe(true)
    longest = Math.max(longest, moves.length)
  }
  // Random Pyraminxes do come close to the most moves any can need.
  expect(longest).toBeGreaterThanOrEqual(13)
})

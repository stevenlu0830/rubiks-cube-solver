import { applyMoves } from '../../src/cube/moves.ts'
import type { CubeState } from '../../src/cube/state.ts'
import { PYRAMINX_MOVES, type PyraminxMove } from '../../src/pyraminx/moves.ts'
import {
  pyraminxCell,
  solvedPyraminx,
  type PyraminxFace,
} from '../../src/pyraminx/pyraminx.ts'
import { seededRandom } from './seededRandom.ts'

/** Each cell holding its own number, so any that ends up in the wrong place shows. */
export const NUMBERED_PYRAMINX = Array.from({ length: 36 }, (_, cell) => cell)

/** A cell by name: 'L4' is triangle 4 of the left face. */
export const cellNamed = (name: string) =>
  pyraminxCell(name[0] as PyraminxFace, Number(name.slice(1)))

/** Random moves, the same ones for the same seed. */
export function pyraminxScramble(seed: number, length = 30): PyraminxMove[] {
  const random = seededRandom(seed)
  return Array.from(
    { length },
    () => PYRAMINX_MOVES[Math.floor(random() * PYRAMINX_MOVES.length)],
  )
}

/** A solved Pyraminx turned by random moves: one a real Pyraminx can be in. */
export const scrambledPyraminx = (seed: number): CubeState =>
  applyMoves(solvedPyraminx(), pyraminxScramble(seed))

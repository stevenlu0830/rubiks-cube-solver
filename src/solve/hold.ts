import { cornerCellsOf, CORNERS } from '../cube/cubies.ts'
import { puzzleOf } from '../cube/puzzle.ts'
import { centerCell, type Color, type CubeState } from '../cube/state.ts'
import { pyraminxFaceColors } from '../pyraminx/pyraminx.ts'

/**
 * How to hold the cube for every step of its solution, so each move turns
 * the face it should. It's read from the cube as shown on screen when
 * Solve was pressed, which is how the user is asked to hold theirs.
 *
 * - A 3x3 by its centres: they never move, so the colours facing you and
 *   on top say which way round it is.
 * - A 2x2 has no centres. Its solutions only turn the top, right and front
 *   faces, so the corner at the back, bottom left never moves: it's held by
 *   that corner, and which colour of it goes where.
 * - A 4x4 has nothing that stays put: its centres move, and its solutions
 *   turn every face. So it's held by how it looks, its top, front and right
 *   just like the screen, and kept that way round. Once its centres are
 *   solved they stay put, and say which way round it is (see Checkpoint in
 *   SolveCard.tsx).
 * - A Pyraminx by its corners: each corner's middle piece only ever twists
 *   in place, and its tip with it, and between them they show every colour
 *   but the one of the face opposite (see pyraminxFaceColors). So the
 *   corner without the bottom face's colour goes on top, and the one
 *   without the front face's colour at the back.
 */
export type Hold =
  | { by: 'centres'; front: Color; top: Color }
  | { by: 'corner'; down: Color; left: Color; back: Color }
  | { by: 'view' }
  | { by: 'corners'; down: Color; front: Color }

/** How to hold this puzzle (fully painted, as shown on screen) while solving it. */
export function holdFor(cube: CubeState): Hold {
  const puzzle = puzzleOf(cube)
  if (puzzle.shape === 'pyraminx') {
    const colors = pyraminxFaceColors(cube)
    return { by: 'corners', down: colors.D, front: colors.F }
  }
  if (puzzle.hasCenters) {
    return {
      by: 'centres',
      front: cube[centerCell('F', puzzle)]!,
      top: cube[centerCell('U', puzzle)]!,
    }
  }
  if (puzzle.size > 2) return { by: 'view' }
  const [down, back, left] = cornerCellsOf(puzzle)[CORNERS.indexOf('DBL')].map(
    (cell) => cube[cell]!,
  )
  return { by: 'corner', down, left, back }
}

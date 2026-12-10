import { Quaternion } from 'three'
import { describe, expect, it } from 'vitest'
import {
  applyMove,
  applyMoves,
  movesOf,
  parseMoves,
  randomScramble,
} from '../../src/cube/moves.ts'
import { PUZZLE_2X2, PUZZLE_4X4, PUZZLE_5X5 } from '../../src/cube/puzzle.ts'
import {
  cellIndex,
  FACES,
  solvedState,
  STANDARD_SCHEME,
  type CubeState,
  type Face,
} from '../../src/cube/state.ts'
import { PYRAMINX_MOVES } from '../../src/pyraminx/moves.ts'
import {
  MIDDLES,
  PYRAMINX_CORNERS,
  pyraminxFaceColors,
  solvedPyraminx,
  TIPS,
} from '../../src/pyraminx/pyraminx.ts'
import { holdFor } from '../../src/solve/hold.ts'
import { toFaceletString } from '../../src/solver/facelets.ts'
import { solveTwoByTwo, SOLVER_MOVES } from '../../src/solver/twoByTwo.ts'
import { cubeAsShown, turnBySwipe } from '../../src/view/orientation.ts'
import { allOrientations } from '../helpers/orientations.ts'
import { scrambledPyraminx } from '../helpers/pyraminx.ts'
import { seededRandom } from '../helpers/seededRandom.ts'

/** Turned so the right side faces you (red, on a cube held the usual way). */
const RIGHT_IN_FRONT = turnBySwipe(new Quaternion(), 'left')

describe('holdFor', () => {
  describe('a 3x3', () => {
    const scrambled = applyMoves(solvedState(), parseMoves("R U2 F' L D B2"))

    it('is held by the centres facing you and on top', () => {
      expect(holdFor(scrambled)).toEqual({
        by: 'centres',
        front: 'green',
        top: 'white',
      })
    })

    it('is held the way it is shown on screen', () => {
      expect(holdFor(cubeAsShown(scrambled, RIGHT_IN_FRONT))).toEqual({
        by: 'centres',
        front: 'red',
        top: 'white',
      })
    })

    it('stays the same through every face turn: centres never move', () => {
      for (const face of FACES) {
        expect(holdFor(applyMove(scrambled, face))).toEqual(holdFor(scrambled))
      }
    })
  })

  describe('a 2x2', () => {
    const SOLVED_2X2 = solvedState(STANDARD_SCHEME, PUZZLE_2X2)
    const scrambled = applyMoves(SOLVED_2X2, parseMoves("R U2 F' L D B2"))

    it('is held by the corner at the back, bottom left, and which colour goes where', () => {
      expect(holdFor(SOLVED_2X2)).toEqual({
        by: 'corner',
        down: 'yellow',
        left: 'orange',
        back: 'blue',
      })
    })

    it('is held the way it is shown on screen', () => {
      // Right side in front: green is on the left, orange at the back.
      expect(holdFor(cubeAsShown(SOLVED_2X2, RIGHT_IN_FRONT))).toEqual({
        by: 'corner',
        down: 'yellow',
        left: 'green',
        back: 'orange',
      })
    })

    it('stays the same through any U, R or F turn: none moves that corner', () => {
      for (const move of SOLVER_MOVES) {
        expect(holdFor(applyMove(scrambled, move))).toEqual(holdFor(scrambled))
      }
    })

    it("is the corner the 2x2 solver keeps still: solved, each face is that corner's colour", () => {
      const random = seededRandom(4)
      const orientations = allOrientations()
      const faceColor = (cube: CubeState, face: Face) =>
        new Set(
          Array.from(
            { length: 4 },
            (_, n) => cube[cellIndex(face, n, PUZZLE_2X2)],
          ),
        )
      for (let run = 0; run < 24; run++) {
        const cube = applyMoves(SOLVED_2X2, randomScramble(20, random))
        const shown = cubeAsShown(cube, orientations[run])
        const hold = holdFor(shown)
        if (hold.by !== 'corner') throw new Error('Held by the wrong thing')

        const solved = applyMoves(shown, solveTwoByTwo(toFaceletString(shown)))
        expect(faceColor(solved, 'D')).toEqual(new Set([hold.down]))
        expect(faceColor(solved, 'L')).toEqual(new Set([hold.left]))
        expect(faceColor(solved, 'B')).toEqual(new Set([hold.back]))
      }
    })
  })

  describe('a 4x4', () => {
    it('is held by how it looks: nothing on it stays put to say which way round it is', () => {
      const cube = applyMoves(
        solvedState(STANDARD_SCHEME, PUZZLE_4X4),
        parseMoves("Rw U2 f' L"),
      )
      expect(holdFor(cube)).toEqual({ by: 'view' })
      expect(holdFor(cubeAsShown(cube, RIGHT_IN_FRONT))).toEqual({ by: 'view' })
    })
  })

  describe('a 5x5', () => {
    const scrambled = applyMoves(
      solvedState(STANDARD_SCHEME, PUZZLE_5X5),
      parseMoves("Rw U2 f' L r2 D"),
    )

    it('is held by its centres, like a 3x3: they never move', () => {
      expect(holdFor(scrambled)).toEqual({
        by: 'centres',
        front: 'green',
        top: 'white',
      })
      expect(holdFor(cubeAsShown(scrambled, RIGHT_IN_FRONT))).toEqual({
        by: 'centres',
        front: 'red',
        top: 'white',
      })
    })

    it('stays the same through every face, wide and inner-layer turn: none turns the middle layers', () => {
      const turns = movesOf(PUZZLE_5X5).filter((move) => !/^[xyz]/.test(move))
      for (const move of turns) {
        expect(holdFor(applyMove(scrambled, move))).toEqual(holdFor(scrambled))
      }
    })
  })

  describe('a Pyraminx', () => {
    it('is held by its corners: with its bottom face’s colour down and its front face’s towards you', () => {
      expect(holdFor(solvedPyraminx())).toEqual({
        by: 'corners',
        down: 'yellow',
        front: 'green',
      })
    })

    it('reads them from the corners, whatever its colours, however it was scrambled', () => {
      const pyraminx = scrambledPyraminx(6)
      const hold = holdFor(pyraminx)
      expect(hold).toEqual({ by: 'corners', ...holdColours(pyraminx) })
      if (hold.by !== 'corners') throw new Error('not a Pyraminx hold')
      // The top corner (its tip and middle piece) has none of the bottom
      // colour; the back one none of the front colour.
      const cornerColours = (i: number) =>
        [...TIPS[i].cells, ...MIDDLES[i].cells].map((cell) => pyraminx[cell])
      expect(cornerColours(PYRAMINX_CORNERS.indexOf('U'))).not.toContain(
        hold.down,
      )
      expect(cornerColours(PYRAMINX_CORNERS.indexOf('B'))).not.toContain(
        hold.front,
      )
      expect(
        holdFor(
          solvedPyraminx({ F: 'red', L: 'blue', R: 'green', D: 'yellow' }),
        ),
      ).toEqual({ by: 'corners', down: 'yellow', front: 'red' })
    })

    it('stays the same through every move of the solution: the corners never move', () => {
      const pyraminx = scrambledPyraminx(7)
      for (const move of PYRAMINX_MOVES) {
        expect(holdFor(applyMove(pyraminx, move))).toEqual(holdFor(pyraminx))
      }
    })
  })
})

/** The colours the middle pieces give the bottom and front faces. */
function holdColours(pyraminx: CubeState) {
  const colors = pyraminxFaceColors(pyraminx)
  return { down: colors.D, front: colors.F }
}

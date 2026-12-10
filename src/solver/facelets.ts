import { cornerCellsOf, CORNERS, faceColorsOf } from '../cube/cubies.ts'
import { cubeOf } from '../cube/puzzle.ts'
import { pyraminxFaceColors, PYRAMINX_FACES } from '../pyraminx/pyraminx.ts'
import {
  FACES,
  OPPOSITE_COLOR,
  type ColorScheme,
  type CubeState,
} from '../cube/state.ts'

/**
 * The cube in the solver's format: for each cell (in the usual U R F D L B
 * order), the letter of the face that cell's colour belongs on. A solved
 * 3x3 is "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB"; a solved
 * 2x2 is "UUUURRRRFFFFDDDDLLLLBBBB"; a solved 5x5 is 25 U's, 25 R's and so
 * on, 150 letters in all. The cube must be fully painted and pass
 * validateCube.
 *
 * On a 3x3 or 5x5 the fixed centres say which face each colour belongs on,
 * whichever way the cube is held. A 2x2 has no
 * centres, so it's worked out from the back-bottom-left corner, which the
 * 2x2 solver never moves (see colorsKeepingCorner).
 */
export function toFaceletString(cube: CubeState): string {
  const scheme = cubeOf(cube).hasCenters
    ? faceColorsOf(cube)!
    : colorsKeepingCorner(cube)
  const faceOfColor = new Map(FACES.map((face) => [scheme[face], face]))
  return cube.map((cell) => faceOfColor.get(cell!)).join('')
}

/**
 * A Pyraminx in its solver's format (see solver/pyraminx.ts): for each of
 * its 36 triangles (see pyraminx/pyraminx.ts), the letter of the face its
 * colour belongs on, F, L, R or D. A solved one is 9 F's, 9 L's, 9 R's and
 * 9 D's. Its middle pieces say which colour goes on which face (see
 * pyraminxFaceColors), whichever way it's held. It must be fully painted
 * and pass validatePyraminx.
 */
export function toPyraminxFacelets(pyraminx: CubeState): string {
  const colors = pyraminxFaceColors(pyraminx)
  const faceOfColor = new Map(
    PYRAMINX_FACES.map((face) => [colors[face], face]),
  )
  return pyraminx.map((cell) => faceOfColor.get(cell!)).join('')
}

/**
 * Which colour each face of a 2x2 ends up when it's solved by turning only
 * the top, right and front faces: then the back-bottom-left corner never
 * moves, so its three stickers give the bottom, back and left colours, and
 * the faces opposite them get the opposite colours (see OPPOSITE_COLOR).
 */
export function colorsKeepingCorner(cube: CubeState): ColorScheme {
  const puzzle = cubeOf(cube)
  const [down, back, left] = cornerCellsOf(puzzle)[CORNERS.indexOf('DBL')].map(
    (cell) => cube[cell]!,
  )
  return {
    U: OPPOSITE_COLOR[down],
    R: OPPOSITE_COLOR[left],
    F: OPPOSITE_COLOR[back],
    D: down,
    L: left,
    B: back,
  }
}

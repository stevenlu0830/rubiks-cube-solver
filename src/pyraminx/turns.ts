import { Vector3 } from 'three'
import type { LayerRotation } from '../view/layerTurn.ts'
import { CORNER_POSITIONS } from './layout.ts'
import { cornerOf, isTipTurn, type PyraminxMove } from './moves.ts'
import type { Piece } from './pyraminx.ts'

/**
 * How to animate a Pyraminx move (see moves.ts) in 3D, as view/turns.ts
 * does for the cubes. The rotation must end exactly where the move engine
 * puts every triangle, so swapping in the new colours when the animation
 * ends can't be seen; the tests check this for all 16 moves.
 */

/**
 * True for the pieces a move turns: for a layer turn, the corner's tip and
 * middle piece and the three edge pieces round them (5 pieces); for a tip
 * turn, just the tip.
 */
export function isInPyraminxTurn(piece: Piece, move: PyraminxMove): boolean {
  const corner = cornerOf(move)
  if (isTipTurn(move)) return piece.kind === 'tip' && piece.name === corner
  return piece.name.includes(corner)
}

/**
 * The axis (from the Pyraminx's middle out through the corner) and angle
 * (radians) of a move: a third of a turn. Clockwise, as seen looking at
 * the corner, is a negative angle in three.js.
 */
export function pyraminxTurnRotation(move: PyraminxMove): LayerRotation {
  return {
    axis: new Vector3().copy(CORNER_POSITIONS[cornerOf(move)]).normalize(),
    angle: ((move.endsWith("'") ? 1 : -1) * 2 * Math.PI) / 3,
  }
}

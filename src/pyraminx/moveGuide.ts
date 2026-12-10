import { cornerOf, isTipTurn, type PyraminxMove } from './moves.ts'
import { pyraminxCell, type PyraminxCorner } from './pyraminx.ts'

/**
 * How to explain each Pyraminx turn to someone holding one, as
 * solve/moveGuide.ts does for the cubes. It's held with a corner on top,
 * one face towards them and one underneath (see solve/hold.ts), so its
 * corners are the top, the left and right ones at the bottom of the front
 * face, and the back one.
 *
 * Every turn is described by stickers that stay in view and which way they
 * move. Three corners are on the front face, so their turns move front
 * stickers. The back corner isn't: its turns are shown on the right face,
 * the only other one in view, on the part of it next to that corner.
 *
 * The same guide places the arrows drawn on the 3D Pyraminx (arrows.ts).
 */

export type Direction = 'left' | 'right' | 'up' | 'down'

export interface PyraminxTurnGuide {
  /** The face, in view, that the stickers described are on. */
  face: 'F' | 'R'
  /**
   * The layer's triangles on that face, apart from its tip, in the order
   * they move during a clockwise turn: the arrow runs from the first one
   * to the last. They're the triangles next to the tip, in a band round
   * the corner.
   */
  cells: readonly [number, number, number]
  /** The corner's tip on that face: a tip turn's arrow goes on it. */
  tip: number
  /** Which way they move during a clockwise turn, as seen from the front. */
  direction: Direction
}

/**
 * Each corner's guide. On a face, triangles 0, 4 and 8 are the tips at its
 * top, left and right corners (see pyraminx.ts). A clockwise turn of the
 * top corner takes the front stickers by it from the right to the left; of
 * the left corner, down from the top corner's side to the bottom edge; and
 * of the right corner, up from the bottom edge to the top corner's side.
 * The back corner is the right face's right-hand corner: like the right
 * corner on the front, it moves stickers up.
 */
export const PYRAMINX_TURN_GUIDES: Readonly<
  Record<PyraminxCorner, PyraminxTurnGuide>
> = {
  U: { face: 'F', cells: cellsOn('F', 3, 2, 1), tip: 0, direction: 'left' },
  L: { face: 'F', cells: cellsOn('F', 1, 5, 6), tip: 4, direction: 'down' },
  R: { face: 'F', cells: cellsOn('F', 6, 7, 3), tip: 8, direction: 'up' },
  B: {
    face: 'R',
    cells: cellsOn('R', 6, 7, 3),
    tip: pyraminxCell('R', 8),
    direction: 'up',
  },
}

function cellsOn(
  face: 'F' | 'R',
  ...triangles: [number, number, number]
): readonly [number, number, number] {
  return triangles.map((n) => pyraminxCell(face, n)) as unknown as [
    number,
    number,
    number,
  ]
}

/** Each corner in words, as seen holding the Pyraminx. */
export const CORNER_NAMES: Readonly<Record<PyraminxCorner, string>> = {
  U: 'top',
  L: 'left',
  R: 'right',
  B: 'back',
}

const OPPOSITE: Readonly<Record<Direction, Direction>> = {
  left: 'right',
  right: 'left',
  up: 'down',
  down: 'up',
}

/**
 * Plain English for a turn, e.g. "Turn the top corner clockwise (front
 * stickers move left)", or for a tip alone "Turn just the top tip
 * clockwise (its front sticker moves left)".
 */
export function describePyraminxMove(move: PyraminxMove): string {
  const corner = cornerOf(move)
  const guide = PYRAMINX_TURN_GUIDES[corner]
  const anticlockwise = move.endsWith("'")
  const turn = anticlockwise ? 'anticlockwise' : 'clockwise'
  const direction = anticlockwise ? OPPOSITE[guide.direction] : guide.direction
  const name = CORNER_NAMES[corner]
  if (isTipTurn(move)) {
    const sticker =
      guide.face === 'F' ? 'its front sticker' : 'its sticker on the right face'
    return `Turn just the ${name} tip ${turn} (${sticker} moves ${direction})`
  }
  const stickers =
    guide.face === 'F' ? 'front stickers' : 'stickers on the right face'
  return `Turn the ${name} corner ${turn} (${stickers} move ${direction})`
}

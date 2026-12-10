import { Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { applyMove, applyMoves } from '../../src/cube/moves.ts'
import { PYRAMINX_PIECES } from '../../src/pyraminx/layout.ts'
import { PYRAMINX_MOVES, type PyraminxMove } from '../../src/pyraminx/moves.ts'
import {
  isInPyraminxTurn,
  pyraminxTurnRotation,
} from '../../src/pyraminx/turns.ts'
import { NUMBERED_PYRAMINX } from '../helpers/pyraminx.ts'

/** Where each triangle's sticker is drawn, by cell: its piece's place plus its own. */
const STICKER_POSITIONS: Vector3[] = []
const STICKER_NORMALS: Vector3[] = []
for (const { position, stickers } of PYRAMINX_PIECES) {
  for (const { cell, offset, quaternion } of stickers) {
    STICKER_POSITIONS[cell] = new Vector3(...position).add(
      new Vector3(...offset),
    )
    STICKER_NORMALS[cell] = new Vector3(0, 0, 1).applyQuaternion(quaternion)
  }
}

/** The cell whose sticker is drawn nearest `point`. */
function stickerAt(point: Vector3): number {
  const distances = STICKER_POSITIONS.map((p) => p.distanceTo(point))
  return distances.indexOf(Math.min(...distances))
}

const turned = (move: PyraminxMove) =>
  PYRAMINX_PIECES.filter(({ piece }) => isInPyraminxTurn(piece, move))

describe('Pyraminx turn animation', () => {
  it.each(PYRAMINX_MOVES.filter((move) => /^[A-Z]/.test(move)))(
    '%s turns the layer at its corner: the tip, the middle piece and three edge pieces',
    (move) => {
      const pieces = turned(move)
      expect(pieces.map(({ piece }) => piece.kind).toSorted()).toEqual([
        'edge',
        'edge',
        'edge',
        'middle',
        'tip',
      ])
      for (const { piece } of pieces) expect(piece.name).toContain(move[0])
    },
  )

  it.each(PYRAMINX_MOVES.filter((move) => /^[a-z]/.test(move)))(
    '%s turns the tip alone',
    (move) => {
      expect(turned(move).map(({ piece }) => piece)).toEqual([
        expect.objectContaining({ kind: 'tip', name: move[0].toUpperCase() }),
      ])
    },
  )

  it.each(PYRAMINX_MOVES)(
    '%s rotates every sticker to exactly where the move engine puts it, facing the right way',
    (move) => {
      const after = applyMove(NUMBERED_PYRAMINX, move)
      const { axis, angle } = pyraminxTurnRotation(move)
      const rotation = new Quaternion().setFromAxisAngle(axis, angle)
      const moving = new Set(turned(move).flatMap(({ piece }) => piece.cells))
      STICKER_POSITIONS.forEach((position, cell) => {
        if (!moving.has(cell)) {
          expect(after[cell]).toBe(cell) // pieces outside the turn stay put
          return
        }
        const moved = position.clone().applyQuaternion(rotation)
        const landsAt = stickerAt(moved)
        expect(STICKER_POSITIONS[landsAt].distanceTo(moved)).toBeLessThan(1e-9)
        expect(
          STICKER_NORMALS[cell]
            .clone()
            .applyQuaternion(rotation)
            .distanceTo(STICKER_NORMALS[landsAt]),
        ).toBeLessThan(1e-9)
        expect(after[landsAt]).toBe(cell)
      })
    },
  )

  it('turns a third of a turn about the corner, clockwise as seen looking at it: three turns go all the way round', () => {
    for (const move of PYRAMINX_MOVES) {
      const { axis, angle } = pyraminxTurnRotation(move)
      expect(Math.abs(angle)).toBeCloseTo((2 * Math.PI) / 3)
      expect(axis.length()).toBeCloseTo(1)
      expect(applyMoves(NUMBERED_PYRAMINX, [move, move, move])).toEqual(
        NUMBERED_PYRAMINX,
      )
    }
    // Clockwise seen from outside, looking back at the middle, is a negative angle in three.js.
    expect(pyraminxTurnRotation('U').angle).toBeLessThan(0)
    expect(pyraminxTurnRotation("U'").angle).toBeGreaterThan(0)
    expect(pyraminxTurnRotation('U').axis.y).toBeCloseTo(1)
  })
})

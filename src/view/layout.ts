import { Matrix4, Quaternion, Vector3 } from 'three'
import { stickersOf } from '../cube/geometry.ts'
import { perCube, PUZZLE_3X3, type CubePuzzle } from '../cube/puzzle.ts'

/**
 * Where every part of the 3D cube goes, kept apart from the React components
 * so it can be unit-tested without a browser.
 *
 * Units and axes match cube/geometry.ts (which also happen to be three.js's
 * defaults): neighbouring cubie centres are 1 apart, so a 3x3 spans -1.5
 * to 1.5 on each axis (a 2x2, -1 to 1; a 4x4, -2 to 2; a 5x5, -2.5 to
 * 2.5), with x right, y up and z towards the viewer.
 */

type Tuple3 = [number, number, number]

/** Edge length of a cubie. Just under 1, leaving a hairline gap between cubies. */
export const CUBIE_SIZE = 0.98
/** Edge length of a sticker, leaving a black plastic border around it. */
export const STICKER_SIZE = 0.84
export const STICKER_CORNER_RADIUS = 0.1
/** Stickers float this far off the plastic, so the two never flicker through each other. */
const STICKER_LIFT = 0.002

export interface StickerLayout {
  /** Index into CubeState: the cell this sticker shows, and what a tap on it refers to. */
  cell: number
  /** Position relative to the centre of its cubie. */
  offset: Tuple3
  /**
   * Turns a flat sticker lying in the x-y plane (facing +z, top towards +y)
   * so it faces outwards, with its top pointing "up" as drawn in the net.
   */
  quaternion: Quaternion
  /**
   * The same, spun 0–3 quarter turns anticlockwise about the sticker's own
   * centre (spun[0] is `quaternion`). Stickers are square, so spinning only
   * shows on a letter drawn on one: see letters.ts.
   */
  spun: readonly Quaternion[]
}

export interface CubieLayout {
  position: Tuple3
  stickers: StickerLayout[]
}

/** A flat sticker's own centre line, before it's turned into place. */
const SPIN_AXIS = new Vector3(0, 0, 1)

function stickerLayout(cell: number, puzzle: CubePuzzle): StickerLayout {
  const { normal, up } = stickersOf(puzzle)[cell]
  const n = new Vector3(...normal)
  const u = new Vector3(...up)
  const right = new Vector3().crossVectors(u, n)
  const quaternion = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(right, u, n),
  )
  return {
    cell,
    offset: n
      .clone()
      .multiplyScalar(CUBIE_SIZE / 2 + STICKER_LIFT)
      .toArray(),
    quaternion,
    spun: [
      quaternion,
      ...[1, 2, 3].map((quarters) =>
        quaternion
          .clone()
          .multiply(
            new Quaternion().setFromAxisAngle(
              SPIN_AXIS,
              (quarters * Math.PI) / 2,
            ),
          ),
      ),
    ],
  }
}

/**
 * The cubies that show, each with its stickers: 26 on a 3x3 (the hidden one
 * in the middle is skipped), 8 on a 2x2, 56 on a 4x4 (the 8 hidden in the
 * middle are skipped), 98 on a 5x5 (the 27 hidden in the middle are
 * skipped).
 */
export const cubiesOf = perCube((puzzle): readonly CubieLayout[] => {
  const byPosition = new Map<string, CubieLayout>()
  stickersOf(puzzle).forEach(({ position }, cell) => {
    const key = position.join()
    if (!byPosition.has(key))
      byPosition.set(key, { position: [...position], stickers: [] })
    byPosition.get(key)!.stickers.push(stickerLayout(cell, puzzle))
  })
  return [...byPosition.values()]
})

/** A 3x3's 26 cubies. */
export const CUBIES: readonly CubieLayout[] = cubiesOf(PUZZLE_3X3)

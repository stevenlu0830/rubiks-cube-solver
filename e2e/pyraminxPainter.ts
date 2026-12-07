import type { Page } from '@playwright/test'
import { Vector3 } from 'three'
import { PYRAMINX } from '../src/cube/puzzle.ts'
import {
  faceNormal,
  PYRAMINX_PIECES,
  STICKER_LAYOUTS,
} from '../src/pyraminx/layout.ts'
import {
  PYRAMINX_CAMERA,
  PYRAMINX_SWIPES,
} from '../src/pyraminx/orientation.ts'
import { faceAndTriangle } from '../src/pyraminx/pyraminx.ts'
import { PuzzlePainter } from './cubePainter.ts'

/** Where each triangle's sticker is, unturned: its piece's middle, plus its own offset. */
const STICKERS = STICKER_LAYOUTS.map(({ cell, offset }) => {
  const piece = PYRAMINX_PIECES.find(({ stickers }) =>
    stickers.some((sticker) => sticker.cell === cell),
  )!
  return {
    centre: new Vector3(...piece.position).add(new Vector3(...offset)),
    normal: faceNormal(faceAndTriangle(cell).face),
  }
})

/**
 * Paints the 3D Pyraminx the way a person would, tapping triangles and
 * swiping round to the other faces (see PuzzlePainter).
 */
export class PyraminxPainter extends PuzzlePainter {
  constructor(page: Page) {
    super(page, {
      camera: PYRAMINX_CAMERA,
      swipes: PYRAMINX_SWIPES,
      stickers: STICKERS,
      colors: PYRAMINX.colors,
      // Front; right; left; then tipped up to show the bottom.
      tour: [null, 'left', 'left', 'up'],
      settleMs: 900,
      // Only the face in front: the strip of the right face is too narrow to tap.
      minFacing: 0.5,
    })
  }
}

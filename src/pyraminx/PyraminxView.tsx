import { memo, useMemo } from 'react'
import type { Quaternion } from 'three'
import type { CubeState } from '../cube/state.ts'
import {
  BODY_MATERIAL,
  HIGHLIGHT_MATERIAL,
  stickerMaterial,
} from '../view/materials.ts'
import {
  PuzzleCanvas,
  TurnablePuzzle,
  type TurnablePuzzleProps,
} from '../view/PuzzleCanvas.tsx'
import { PYRAMINX_PIECES, type PyraminxPieceLayout } from './layout.ts'
import {
  BODY_GEOMETRIES,
  CORE_GEOMETRY,
  HIGHLIGHT_GEOMETRIES,
  STICKER_GEOMETRIES,
} from './materials.ts'
import {
  PYRAMINX_CAMERA,
  PYRAMINX_SWIPES,
  pyraminxLetterSpins,
} from './orientation.ts'

interface PyraminxViewProps extends TurnablePuzzleProps {
  state: CubeState
  /** Cells to point out (e.g. ones painted wrong); the rest are dimmed. */
  highlight?: readonly number[]
  /** Write each triangle's colour letter on it (Y, G, B, R), for colour-blind users. */
  letters?: boolean
}

/**
 * Draws the Pyraminx in 3D. As with the cubes (see CubeView.tsx, which
 * shares its canvas, camera, taps and swipes), it reports swipes, to turn
 * it to any of the 12 ways it can be held, and taps on triangles, to paint
 * them; it never changes `state` or `orientation` itself.
 */
export function PyraminxView({
  state,
  highlight,
  letters = false,
  ...turnable
}: PyraminxViewProps) {
  const highlighted = useMemo(() => new Set(highlight), [highlight])
  return (
    <PuzzleCanvas camera={PYRAMINX_CAMERA} name="Pyraminx">
      <TurnablePuzzle {...turnable} swipes={PYRAMINX_SWIPES}>
        {(resting) => (
          <Pieces
            state={state}
            highlighted={highlighted}
            resting={letters ? resting : null}
          />
        )}
      </TurnablePuzzle>
    </PuzzleCanvas>
  )
}

/** The 14 pieces, round the hidden core. */
function Pieces({
  state,
  highlighted,
  resting,
}: {
  state: CubeState
  highlighted: ReadonlySet<number>
  /** With letters on: the orientation to turn each triangle's letter upright for. */
  resting: Quaternion | null
}) {
  const spins = useMemo(
    () => (resting ? pyraminxLetterSpins(resting) : null),
    [resting],
  )
  return (
    <>
      <mesh geometry={CORE_GEOMETRY} material={BODY_MATERIAL} />
      {PYRAMINX_PIECES.map((layout) => (
        <PieceView
          key={layout.piece.name + layout.piece.kind}
          layout={layout}
          state={state}
          highlighted={highlighted}
          spins={spins}
        />
      ))}
    </>
  )
}

interface PieceViewProps {
  layout: PyraminxPieceLayout
  state: CubeState
  highlighted: ReadonlySet<number>
  spins: readonly number[] | null
}

/**
 * One piece and its stickers. Painting a triangle redraws only the piece
 * it's on (see samePiece).
 */
const PieceView = memo(function PieceView({
  layout,
  state,
  highlighted,
  spins,
}: PieceViewProps) {
  return (
    <group position={layout.position}>
      <mesh geometry={BODY_GEOMETRIES[layout.shape]} material={BODY_MATERIAL} />
      {layout.stickers.map(({ cell, pointsUp, offset, spun }) => {
        const shape = pointsUp ? 'up' : 'down'
        return (
          <mesh
            key={cell}
            geometry={STICKER_GEOMETRIES[shape]}
            material={stickerMaterial(
              state[cell],
              highlighted.size > 0 && !highlighted.has(cell),
              spins !== null,
            )}
            position={offset}
            quaternion={spun[spins?.[cell] ?? 0]}
            // Tag each sticker with its cell, so a tap can tell which cell was hit.
            userData={{ cell }}
          >
            {highlighted.has(cell) && (
              // Just behind the sticker, so only its rim shows as a border.
              <mesh
                geometry={HIGHLIGHT_GEOMETRIES[shape]}
                material={HIGHLIGHT_MATERIAL}
                position={[0, 0, -0.001]}
                userData={{ cell }}
              />
            )}
          </mesh>
        )
      })}
    </group>
  )
}, samePiece)

/** True when nothing this piece shows has changed: its stickers' colours, outlines and letters. */
function samePiece(before: PieceViewProps, after: PieceViewProps): boolean {
  return (
    before.layout === after.layout &&
    before.highlighted === after.highlighted &&
    before.spins === after.spins &&
    before.layout.stickers.every(
      ({ cell }) => before.state[cell] === after.state[cell],
    )
  )
}

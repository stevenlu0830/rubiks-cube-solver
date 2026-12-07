import { useFrame, useThree } from '@react-three/fiber'
import { memo, useLayoutEffect, useMemo, useRef } from 'react'
import type { Group, Quaternion } from 'three'
import type { Move } from '../cube/moves.ts'
import type { CubePuzzle } from '../cube/puzzle.ts'
import type { CubeState } from '../cube/state.ts'
import { useCubePuzzle } from '../puzzleContext.ts'
import { arrowPlacements } from './arrows.ts'
import { cubeCamera } from './camera.ts'
import { cubiesOf, type CubieLayout } from './layout.ts'
import { letterSpins } from './letters.ts'
import {
  ARROW_MATERIAL,
  ARROW_OUTLINE_MATERIAL,
  arrowGeometriesOf,
  BODY_GEOMETRY,
  BODY_MATERIAL,
  HIGHLIGHT_GEOMETRY,
  HIGHLIGHT_MATERIAL,
  STICKER_GEOMETRY,
  stickerMaterial,
} from './materials.ts'
import { CUBE_SWIPES } from './orientation.ts'
import {
  PuzzleCanvas,
  TurnablePuzzle,
  type TurnablePuzzleProps,
} from './PuzzleCanvas.tsx'
import { isInTurningLayer, turnRotation } from './turns.ts'

interface CubeViewProps extends TurnablePuzzleProps {
  /**
   * The cube's colours. While solving (`held`), they're already in the
   * holding position, as returned by cubeAsShown.
   */
  state: CubeState
  /** Cells to point out (e.g. ones painted wrong); the rest are dimmed. */
  highlight?: readonly number[]
  /** A turn to animate on `state`: a face turn, or on a 4x4 or 5x5 a wide or inner-layer turn. */
  turn?: Move | null
  turnDurationMs?: number
  /** Called once `turn` has finished animating. */
  onTurnDone?: () => void
  /** A turn to point out with an arrow (two side by side for a wide turn). */
  hint?: Move | null
  /** Write each sticker's colour letter on it (W, Y, G…), for colour-blind users. */
  letters?: boolean
}

/**
 * Draws the cube in 3D: a 2x2, 3x3, 4x4 or 5x5, whichever the page is for (see
 * puzzleContext.ts). While painting, it reports swipes (to turn it) and
 * taps on stickers; while solving, it animates face and layer turns. It never changes
 * `state` or `orientation` itself: that's up to the parent. The canvas,
 * camera, taps, swipes and turning the whole cube are shared with the
 * Pyraminx (see PuzzleCanvas.tsx).
 */
export function CubeView({
  state,
  highlight,
  turn = null,
  turnDurationMs = 500,
  onTurnDone,
  hint = null,
  letters = false,
  ...turnable
}: CubeViewProps) {
  // Read here and handed down, rather than read inside the 3D scene: the
  // scene is drawn by a separate React renderer (React Three Fiber).
  const puzzle = useCubePuzzle()
  const highlighted = useMemo(() => new Set(highlight), [highlight])
  return (
    <PuzzleCanvas camera={cubeCamera(puzzle)} name="cube">
      <TurnablePuzzle {...turnable} swipes={CUBE_SWIPES}>
        {(resting) => (
          <>
            <Cubies
              puzzle={puzzle}
              state={state}
              highlighted={highlighted}
              resting={letters ? resting : null}
              turn={turn}
              turnDurationMs={turnDurationMs}
              onTurnDone={onTurnDone}
            />
            {hint && !turn && <TurnArrow move={hint} puzzle={puzzle} />}
          </>
        )}
      </TurnablePuzzle>
    </PuzzleCanvas>
  )
}

interface CubiesProps {
  puzzle: CubePuzzle
  state: CubeState
  highlighted: ReadonlySet<number>
  /** With letters on: the orientation to turn each sticker's letter upright for. */
  resting: Quaternion | null
  turn: Move | null
  turnDurationMs: number
  onTurnDone?: () => void
}

/**
 * The cubies: 26 on a 3x3, 8 on a 2x2, 56 on a 4x4, 98 on a 5x5. During a turn, the ones
 * in the turning layers (see isInTurningLayer) sit in a "pivot" group that
 * rotates about the cube's centre. When it finishes, the parent swaps in
 * the new cube state and the pivot empties: the stickers end up exactly
 * where the rotation left them, so the swap can't be seen.
 */
function Cubies({
  puzzle,
  state,
  highlighted,
  resting,
  turn,
  turnDurationMs,
  onTurnDone,
}: CubiesProps) {
  const pivot = useRef<Group>(null!)
  const spins = useMemo(
    () => (resting ? letterSpins(resting, puzzle) : null),
    [resting, puzzle],
  )
  const invalidate = useThree((s) => s.invalidate)
  const animation = useRef<{ startedAt: number; finished: boolean } | null>(
    null,
  )

  const rotation = useMemo(() => turn && turnRotation(turn), [turn])

  useLayoutEffect(() => {
    pivot.current.quaternion.identity()
    animation.current = turn
      ? { startedAt: performance.now(), finished: false }
      : null
    invalidate()
  }, [turn, invalidate])

  useFrame(() => {
    const current = animation.current
    if (!rotation || !current || current.finished) return
    const progress = Math.min(
      1,
      (performance.now() - current.startedAt) / turnDurationMs,
    )
    // Gentle start and stop, like turning a real cube.
    const eased =
      progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2
    pivot.current.quaternion.setFromAxisAngle(
      rotation.axis,
      rotation.angle * eased,
    )
    if (progress < 1) {
      invalidate()
    } else {
      current.finished = true
      onTurnDone?.()
    }
  })

  const cubies = cubiesOf(puzzle)
  const inLayer = (cubie: CubieLayout) =>
    turn !== null && isInTurningLayer(cubie.position, turn, puzzle)
  const draw = (cubie: CubieLayout) => (
    <Cubie
      key={cubie.position.join()}
      cubie={cubie}
      state={state}
      highlighted={highlighted}
      spins={spins}
    />
  )
  return (
    <>
      {cubies.filter((cubie) => !inLayer(cubie)).map(draw)}
      <group ref={pivot}>{cubies.filter(inLayer).map(draw)}</group>
    </>
  )
}

interface CubieProps {
  cubie: CubieLayout
  state: CubeState
  highlighted: ReadonlySet<number>
  spins: readonly number[] | null
}

/**
 * One cubie and its stickers. Painting a square redraws only the cubie it's
 * on (see sameCubie): on a 5x5, the other 97 are left as they are.
 */
const Cubie = memo(function Cubie({
  cubie,
  state,
  highlighted,
  spins,
}: CubieProps) {
  return (
    <group position={cubie.position}>
      <mesh geometry={BODY_GEOMETRY} material={BODY_MATERIAL} />
      {cubie.stickers.map(({ cell, offset, spun }) => (
        <mesh
          key={cell}
          geometry={STICKER_GEOMETRY}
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
              geometry={HIGHLIGHT_GEOMETRY}
              material={HIGHLIGHT_MATERIAL}
              position={[0, 0, -0.001]}
              userData={{ cell }}
            />
          )}
        </mesh>
      ))}
    </group>
  )
}, sameCubie)

/** True when nothing this cubie shows has changed: its stickers' colours, outlines and letters. */
function sameCubie(before: CubieProps, after: CubieProps): boolean {
  return (
    before.cubie === after.cubie &&
    before.highlighted === after.highlighted &&
    before.spins === after.spins &&
    before.cubie.stickers.every(
      ({ cell }) => before.state[cell] === after.state[cell],
    )
  )
}

/** Arrows lying on the cube, showing which way the next turn goes. */
function TurnArrow({ move, puzzle }: { move: Move; puzzle: CubePuzzle }) {
  const placements = useMemo(
    () => arrowPlacements(move, puzzle),
    [move, puzzle],
  )
  const arrows = arrowGeometriesOf(puzzle)
  return placements.map(({ position, quaternion, doubleHeaded }, i) => (
    <group key={i} position={position} quaternion={quaternion}>
      <mesh
        geometry={doubleHeaded ? arrows.doubleOutline : arrows.singleOutline}
        material={ARROW_OUTLINE_MATERIAL}
        position={[0, 0, -0.005]}
      />
      <mesh
        geometry={doubleHeaded ? arrows.double : arrows.single}
        material={ARROW_MATERIAL}
      />
    </group>
  ))
}

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Quaternion, Vector2, type Group, type PerspectiveCamera } from 'three'
import { canDraw3D } from '../device/webgl.ts'
import { CAMERA_FOV, placeCamera, type CameraSetup } from './camera.ts'
import { createGestureTracker, type SwipeDirection } from './gestures.ts'
import {
  partWayThrough,
  turnBy,
  type SwipeTurns,
  type TurnStep,
} from './swipeTurns.ts'

/**
 * The parts of the 3D view every puzzle shares, whatever its shape: the
 * canvas and its lights, the camera framing the puzzle, telling taps from
 * swipes, finding which sticker a tap hit, and turning the whole puzzle.
 * CubeView.tsx and pyraminx/PyraminxView.tsx draw the puzzles themselves
 * inside these.
 */

/** How long the app's own quarter turn of the whole puzzle takes to animate (a swipe's turn says how long it takes). */
const QUARTER_TURN_MS = 250

const UNTURNED = new Quaternion()

/**
 * The 3D canvas, lit and with its camera framing the puzzle. Shows a
 * message instead where the browser can't draw 3D. `name` says what the
 * puzzle is in that message ("cube", "Pyraminx").
 */
export function PuzzleCanvas({
  camera,
  name,
  children,
}: {
  camera: CameraSetup
  name: string
  children: ReactNode
}) {
  if (!canDraw3D()) {
    return (
      <p className="no-3d" role="alert">
        This browser can't draw the 3D {name} (it needs WebGL 2, which is off or
        not supported here). Try updating the browser, or another one.
      </p>
    )
  }
  return (
    <Canvas
      // Render at the screen's full pixel density (up to 3× on recent phones) so edges stay sharp.
      dpr={[1, 3]}
      // Only redraw when something changes, instead of 60 times a second: saves battery.
      frameloop="demand"
      // No tone mapping: stickers show their exact colours.
      flat
      camera={{ fov: CAMERA_FOV, near: 0.1, far: 100 }}
    >
      <CameraFit setup={camera} />
      <ambientLight intensity={2.2} />
      <directionalLight position={[2, 4, 6]} intensity={1.6} />
      {children}
    </Canvas>
  )
}

export interface TurnablePuzzleProps {
  /** Called with the cell index when the user taps a sticker. */
  onCellTap?: (cell: number) => void
  /**
   * Which way round to show the puzzle. When it changes, the puzzle turns
   * there with the same animation as a swipe, so the app can turn it too.
   */
  orientation?: Quaternion
  /**
   * Called when a swipe asks to turn the puzzle, with where it would end
   * up. It turns once the app passes that back in as `orientation`.
   */
  onOrientationChange?: (orientation: Quaternion) => void
  /** Ignore swipes and taps, e.g. while the solver is working. */
  disabled?: boolean
  /**
   * While solving: the puzzle drawn is already in the holding position, so
   * it's shown unturned, and swipes and taps are ignored.
   */
  held?: boolean
}

/**
 * The whole puzzle, turned to `orientation`, with the touch handling that
 * turns it and paints it. `swipes` says how a swipe turns this shape.
 *
 * `children` draws the puzzle, given the orientation it last stood still
 * in (unturned while held): letters on stickers are turned upright for
 * that. Each sticker's mesh carries its cell in `userData.cell`, so a tap
 * can tell which cell it hit.
 */
export function TurnablePuzzle({
  onCellTap,
  orientation = UNTURNED,
  onOrientationChange,
  disabled = false,
  held = false,
  swipes,
  children,
}: TurnablePuzzleProps & {
  swipes: SwipeTurns
  children: (resting: Quaternion) => ReactNode
}) {
  const puzzle = useRef<Group>(null!)
  const canvas = useThree((s) => s.gl.domElement)
  const camera = useThree((s) => s.camera)
  const raycaster = useThree((s) => s.raycaster)
  const invalidate = useThree((s) => s.invalidate)

  /** Where it was when it last stood still: letters are turned upright for this. */
  const [restingOrientation, setRestingOrientation] = useState(orientation)
  /** The whole puzzle turning, by a swipe or by the app; null when still. */
  const wholeTurn = useRef<{
    from: Quaternion
    to: Quaternion
    /** A swipe's turn, step by step; without it, the shortest way round. */
    steps: readonly TurnStep[] | null
    startedAt: number
    durationMs: number
  } | null>(null)
  /** The turn the last swipe asked for, until the app passes its orientation back. */
  const swiped = useRef<{
    to: Quaternion
    steps: readonly TurnStep[]
    durationMs: number
  } | null>(null)
  /** What was last shown, to tell a turn from entering or leaving the holding position. */
  const shown = useRef<{ orientation: Quaternion; held: boolean } | null>(null)
  const ignoreTouches = held || disabled

  useLayoutEffect(() => {
    const before = shown.current
    shown.current = { orientation, held }
    const swipe = swiped.current?.to === orientation ? swiped.current : null
    swiped.current = null
    if (before?.held === held) {
      // A new orientation: turn there from wherever the puzzle is now, even
      // part way through another turn. A half turn takes twice as long as
      // a quarter turn.
      if (held || before.orientation.equals(orientation)) return
      const from = puzzle.current.quaternion.clone()
      wholeTurn.current = {
        from,
        to: orientation,
        steps: swipe?.steps ?? null,
        startedAt: performance.now(),
        durationMs:
          swipe?.durationMs ??
          QUARTER_TURN_MS *
            Math.max(1, from.angleTo(orientation) / (Math.PI / 2)),
      }
    } else {
      // First shown, or entering or leaving the holding position: jump
      // straight there. Held puzzles are already turned the way the user
      // sees them, so they're shown unturned; on leaving, the painting view
      // comes back exactly as it was.
      wholeTurn.current = null
      puzzle.current.quaternion.copy(held ? UNTURNED : orientation)
    }
    invalidate()
  }, [orientation, held, invalidate])

  const handleSwipe = useEffectEvent((direction: SwipeDirection) => {
    if (ignoreTouches || wholeTurn.current) return // e.g. still turning
    const to = turnBy(swipes, orientation, direction)
    swiped.current = { to, ...swipes.turns[direction] }
    onOrientationChange?.(to)
  })

  const handleTap = useEffectEvent((clientX: number, clientY: number) => {
    // While the puzzle turns, stickers are moving; a tap could hit the wrong one.
    if (ignoreTouches || wholeTurn.current) return
    // Find what's under the finger. Hits are sorted nearest first; if that's
    // the black plastic between stickers, there's no cell to paint.
    const rect = canvas.getBoundingClientRect()
    const pointer = new Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    )
    raycaster.setFromCamera(pointer, camera)
    puzzle.current.updateMatrixWorld()
    const [nearest] = raycaster.intersectObject(puzzle.current, true)
    const cell: unknown = nearest?.object.userData.cell
    if (typeof cell === 'number') onCellTap?.(cell)
  })

  useEffect(() => {
    const tracker = createGestureTracker({
      onTap: handleTap,
      onSwipe: handleSwipe,
    })
    const down = (event: PointerEvent) => {
      // Keep receiving this finger's events even if it slides off the canvas.
      canvas.setPointerCapture(event.pointerId)
      tracker.down(event)
    }
    const up = (event: PointerEvent) => tracker.up(event)
    const cancel = (event: PointerEvent) => tracker.cancel(event)
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', cancel)
    return () => {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', cancel)
    }
  }, [canvas])

  // Runs before each redraw while the whole puzzle is turning.
  useFrame(() => {
    if (!wholeTurn.current) return
    const { from, to, steps, startedAt, durationMs } = wholeTurn.current
    // Progress comes from the clock, not a frame count, so a slow phone finishes on time.
    const progress = Math.min(1, (performance.now() - startedAt) / durationMs)
    const eased =
      steps && steps.length > 1
        ? // Gentle start and stop, so each step of a turn has time to be seen.
          progress < 0.5
          ? 4 * progress ** 3
          : 1 - (-2 * progress + 2) ** 3 / 2
        : 1 - (1 - progress) ** 3 // fast start, gentle stop
    if (steps) {
      puzzle.current.quaternion.copy(partWayThrough(steps, from, eased))
    } else {
      puzzle.current.quaternion.slerpQuaternions(from, to, eased)
    }
    if (progress < 1) {
      invalidate() // ask for the next frame
    } else {
      puzzle.current.quaternion.copy(to)
      wholeTurn.current = null
      setRestingOrientation(to)
    }
  })

  return (
    <group ref={puzzle}>{children(held ? UNTURNED : restingOrientation)}</group>
  )
}

/** Moves the camera back just far enough for the puzzle to fill the canvas, whatever its shape. */
function CameraFit({ setup }: { setup: CameraSetup }) {
  const camera = useThree((s) => s.camera as PerspectiveCamera)
  const { width, height } = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)

  // useEffect, not useLayoutEffect: layout effects run before the Canvas has
  // finished starting up, and it ignores redraw requests (invalidate) until then.
  useEffect(() => {
    if (width === 0 || height === 0) return
    placeCamera(camera, setup, width / height)
    invalidate()
  }, [camera, width, height, invalidate, setup])

  return null
}

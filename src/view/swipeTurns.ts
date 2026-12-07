import { Quaternion, type Vector3 } from 'three'
import type { SwipeDirection } from './gestures.ts'

/**
 * How a swipe turns a whole puzzle, for any shape: a cube turns a quarter
 * turn (see orientation.ts), a Pyraminx a third of a turn or over onto
 * another face (see pyraminx/orientation.ts). Turns are about fixed axes
 * on screen, not the puzzle's own, so a swipe left always moves the front
 * to the left however the puzzle is turned already.
 */

/** Part of a turn: `angle` radians anticlockwise about `axis`, seen from where it points. */
export interface TurnStep {
  axis: Vector3
  angle: number
}

/** The turn a swipe makes: one step, or several one after the other. */
export interface SwipeTurn {
  steps: readonly TurnStep[]
  /** How long it takes to animate. */
  durationMs: number
}

/** Everything a puzzle's 3D view needs to know to turn it by swipes. */
export interface SwipeTurns {
  turns: Readonly<Record<SwipeDirection, SwipeTurn>>
  /**
   * Rounds an orientation to exactly the nearest of the ways the puzzle
   * can sit, so tiny rounding errors from turn after turn never pile up
   * and leave it crooked.
   */
  snap: (orientation: Quaternion) => Quaternion
}

/** The rotation a step makes, all of it (share 1) or part of it. */
export function stepRotation(step: TurnStep, share = 1): Quaternion {
  return new Quaternion().setFromAxisAngle(step.axis, step.angle * share)
}

/** The orientation after a swipe, snapped exactly to one of the puzzle's. */
export function turnBy(
  swipes: SwipeTurns,
  current: Quaternion,
  direction: SwipeDirection,
): Quaternion {
  // Multiplying on the left turns about the screen's axes, not the puzzle's own.
  const turned = swipes.turns[direction].steps.reduce(
    (orientation, step) => stepRotation(step).multiply(orientation),
    current.clone(),
  )
  return swipes.snap(turned)
}

/**
 * Where a turn has got to, `progress` of the way through (0 to 1): each
 * step gets a share of the time in proportion to how far it turns.
 */
export function partWayThrough(
  steps: readonly TurnStep[],
  from: Quaternion,
  progress: number,
): Quaternion {
  const total = steps.reduce((sum, step) => sum + Math.abs(step.angle), 0)
  let left = progress * total
  const orientation = from.clone()
  for (const step of steps) {
    const size = Math.abs(step.angle)
    const share = size === 0 ? 1 : Math.min(1, left / size)
    orientation.premultiply(stepRotation(step, share))
    left -= size
    if (left <= 0) break
  }
  return orientation
}

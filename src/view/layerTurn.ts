import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { Group, Vector3 } from 'three'

/** A turn of some of a puzzle's pieces: about `axis`, through the puzzle's middle, by `angle` radians. */
export interface LayerRotation {
  axis: Vector3
  angle: number
}

/**
 * Animates a turn of some of a puzzle's pieces (a cube's face, a
 * Pyraminx's corner or tip). The pieces that turn go in the group this
 * returns, the "pivot", which rotates by `rotation` over `durationMs`, then
 * calls `onTurnDone`. The parent then swaps in the puzzle's new colours and
 * the pivot empties: the stickers end up exactly where the rotation left
 * them, so the swap can't be seen. A new `rotation` (a new object, even
 * for the same turn) starts again from unturned; null is still.
 */
export function useLayerTurn(
  rotation: LayerRotation | null,
  durationMs: number,
  onTurnDone?: () => void,
): RefObject<Group> {
  const pivot = useRef<Group>(null!)
  const invalidate = useThree((s) => s.invalidate)
  const animation = useRef<{ startedAt: number; finished: boolean } | null>(
    null,
  )

  useLayoutEffect(() => {
    pivot.current.quaternion.identity()
    animation.current = rotation
      ? { startedAt: performance.now(), finished: false }
      : null
    invalidate()
  }, [rotation, invalidate])

  useFrame(() => {
    const current = animation.current
    if (!rotation || !current || current.finished) return
    const progress = Math.min(
      1,
      (performance.now() - current.startedAt) / durationMs,
    )
    // Gentle start and stop, like turning a real puzzle.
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

  return pivot
}

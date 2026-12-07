import { Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import {
  partWayThrough,
  stepRotation,
  turnBy,
  type SwipeTurns,
} from '../../src/view/swipeTurns.ts'

const UP = new Vector3(0, 1, 0)
const RIGHT = new Vector3(1, 0, 0)
const quarter = { axis: UP, angle: Math.PI / 2 }
const tip = { axis: RIGHT, angle: -Math.PI / 2 }

const sameRotation = (a: Quaternion, b: Quaternion) =>
  Math.abs(a.dot(b)) > 1 - 1e-9

describe('partWayThrough', () => {
  it('starts where it was, and ends with every step made in turn', () => {
    const from = stepRotation({ axis: RIGHT, angle: 0.3 })
    const steps = [quarter, tip]
    expect(sameRotation(partWayThrough(steps, from, 0), from)).toBe(true)
    const end = stepRotation(tip).multiply(stepRotation(quarter)).multiply(from)
    expect(sameRotation(partWayThrough(steps, from, 1), end)).toBe(true)
  })

  it('shares the time between steps by how far each turns', () => {
    const steps = [quarter, { axis: RIGHT, angle: Math.PI }]
    // A third of the way through, the quarter turn is done and the half turn not started.
    const third = partWayThrough(steps, new Quaternion(), 1 / 3)
    expect(sameRotation(third, stepRotation(quarter))).toBe(true)
    // Halfway, a quarter of the half turn is made too.
    const half = partWayThrough(steps, new Quaternion(), 1 / 2)
    expect(
      sameRotation(
        half,
        stepRotation(steps[1], 1 / 4).multiply(stepRotation(quarter)),
      ),
    ).toBe(true)
  })

  it('leaves the orientation it was given alone', () => {
    const from = new Quaternion()
    partWayThrough([quarter], from, 0.5)
    expect(from.equals(new Quaternion())).toBe(true)
  })
})

describe('turnBy', () => {
  it('turns about the screen axes by the swipe steps, then snaps', () => {
    const snapped = new Quaternion(0, 0, 0, 1)
    const seen: Quaternion[] = []
    const swipes: SwipeTurns = {
      turns: {
        left: { steps: [quarter], durationMs: 1 },
        right: { steps: [quarter, tip], durationMs: 1 },
        up: { steps: [], durationMs: 1 },
        down: { steps: [], durationMs: 1 },
      },
      snap: (q) => {
        seen.push(q)
        return snapped
      },
    }
    const from = stepRotation({ axis: RIGHT, angle: 0.3 })
    expect(turnBy(swipes, from, 'right')).toBe(snapped)
    expect(
      sameRotation(
        seen[0],
        stepRotation(tip).multiply(stepRotation(quarter)).multiply(from),
      ),
    ).toBe(true)
  })
})

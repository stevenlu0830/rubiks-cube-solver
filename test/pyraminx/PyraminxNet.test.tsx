import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PYRAMINX } from '../../src/cube/puzzle.ts'
import { emptyState } from '../../src/cube/state.ts'
import { PyraminxNet } from '../../src/pyraminx/PyraminxNet.tsx'
import { solvedPyraminx } from '../../src/pyraminx/pyraminx.ts'

const blank = emptyState(PYRAMINX)

describe('PyraminxNet', () => {
  it('is a picture of all four faces, with nothing to tap', () => {
    const { container } = render(<PyraminxNet state={blank} />)
    expect(
      screen.getByRole('img', { name: 'Map of all four faces' }),
    ).toBeInTheDocument()
    expect(container.querySelectorAll('[data-cell]')).toHaveLength(36)
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(container.querySelector('[tabindex]')).toBeNull()
  })

  it('marks unpainted triangles with a "?", and painted ones only with letters on', () => {
    const state = [...blank]
    state[0] = 'yellow'
    const { container, rerender } = render(<PyraminxNet state={state} />)
    const marks = () =>
      [...container.querySelectorAll('text')].map((text) => text.textContent)
    expect(marks()).toEqual(Array(35).fill('?'))

    rerender(<PyraminxNet state={solvedPyraminx()} letters />)
    expect(marks().slice(0, 9)).toEqual(Array(9).fill('G'))
    expect(marks().slice(27)).toEqual(Array(9).fill('Y'))
  })

  it('shows each triangle in its colour', () => {
    const { container } = render(<PyraminxNet state={solvedPyraminx()} />)
    const front = container.querySelector('[data-cell="0"]') as SVGElement
    const bottom = container.querySelector('[data-cell="35"]') as SVGElement
    // The browser reads the colours back as rgb(…): #009b48 and #ffd500.
    expect(front.style.fill).toBe('rgb(0, 155, 72)')
    expect(bottom.style.fill).toBe('rgb(255, 213, 0)')
  })

  it('outlines the triangles a check points at, and dims the rest, as in 3D', () => {
    const { container, rerender } = render(
      <PyraminxNet state={solvedPyraminx()} />,
    )
    expect(container.querySelector('.pyraminx-net-outlined')).toBeNull()
    expect(container.querySelector('.pyraminx-net-dimmed')).toBeNull()

    rerender(<PyraminxNet state={solvedPyraminx()} highlight={[4, 30]} />)
    const outlined = [
      ...container.querySelectorAll('.pyraminx-net-outlined'),
    ].map((triangle) => triangle.getAttribute('data-cell'))
    expect(outlined).toEqual(['4', '30'])
    expect(container.querySelectorAll('.pyraminx-net-dimmed')).toHaveLength(34)
  })

  it('outlines the corner a turn turns while solving, and nothing else', () => {
    const { container, rerender } = render(
      <PyraminxNet state={solvedPyraminx()} />,
    )
    const turning = () => container.querySelectorAll('.pyraminx-net-turning')
    expect(turning()).toHaveLength(0)
    rerender(<PyraminxNet state={solvedPyraminx()} turn="L'" />)
    expect(turning()).toHaveLength(3) // on the front, left and bottom faces
    // Nothing is dimmed or outlined in pink, as for a check.
    expect(container.querySelectorAll('.pyraminx-net-dimmed')).toHaveLength(0)
    expect(container.querySelectorAll('.pyraminx-net-outlined')).toHaveLength(0)
  })
})

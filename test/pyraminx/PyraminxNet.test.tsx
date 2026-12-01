import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PYRAMINX } from '../../src/cube/puzzle.ts'
import { emptyState } from '../../src/cube/state.ts'
import { PyraminxNet } from '../../src/pyraminx/PyraminxNet.tsx'
import {
  pyraminxCell,
  solvedPyraminx,
  triangleName,
} from '../../src/pyraminx/pyraminx.ts'

const blank = emptyState(PYRAMINX)

describe('PyraminxNet', () => {
  it('names each triangle by its face, row and place along the row', () => {
    expect(triangleName(pyraminxCell('F', 0))).toBe(
      'front face, row 1, triangle 1',
    )
    expect(triangleName(pyraminxCell('L', 3))).toBe(
      'left face, row 2, triangle 3',
    )
    expect(triangleName(pyraminxCell('R', 4))).toBe(
      'right face, row 3, triangle 1',
    )
    expect(triangleName(pyraminxCell('D', 8))).toBe(
      'bottom face, row 3, triangle 5',
    )
  })

  it('offers all 36 triangles to tap, saying which are painted', () => {
    const state = [...blank]
    state[pyraminxCell('F', 2)] = 'green'
    render(<PyraminxNet state={state} onCellTap={vi.fn()} />)
    expect(
      screen.getByRole('group', { name: 'Map of all four faces' }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole('button')).toHaveLength(36)
    expect(
      screen.getByRole('button', {
        name: 'front face, row 2, triangle 2, green',
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {
        name: 'bottom face, row 1, triangle 1, not painted',
      }),
    ).toBeInTheDocument()
  })

  it('reports a tapped triangle', () => {
    const onCellTap = vi.fn()
    render(<PyraminxNet state={blank} onCellTap={onCellTap} />)
    fireEvent.click(
      screen.getByRole('button', { name: /^right face, row 3, triangle 4,/ }),
    )
    expect(onCellTap).toHaveBeenCalledWith(pyraminxCell('R', 7))
  })

  it('paints with Enter or Space too, for the keyboard', () => {
    const onCellTap = vi.fn()
    render(<PyraminxNet state={blank} onCellTap={onCellTap} />)
    const triangle = screen.getByRole('button', {
      name: /^left face, row 1, triangle 1,/,
    })
    fireEvent.keyDown(triangle, { key: 'Enter' })
    fireEvent.keyDown(triangle, { key: ' ' })
    fireEvent.keyDown(triangle, { key: 'a' })
    expect(onCellTap.mock.calls).toEqual([
      [pyraminxCell('L', 0)],
      [pyraminxCell('L', 0)],
    ])
  })

  it('marks unpainted triangles with a "?", and painted ones only with letters on', () => {
    const state = [...blank]
    state[0] = 'yellow'
    const { container, rerender } = render(
      <PyraminxNet state={state} onCellTap={vi.fn()} />,
    )
    const marks = () =>
      [...container.querySelectorAll('text')].map((text) => text.textContent)
    expect(marks()).toEqual(Array(35).fill('?'))

    rerender(
      <PyraminxNet state={solvedPyraminx()} onCellTap={vi.fn()} letters />,
    )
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

  it('is only a picture when there is nothing to do on a tap', () => {
    render(<PyraminxNet state={blank} />)
    expect(
      screen.getByRole('img', { name: 'Map of all four faces' }),
    ).toBeInTheDocument()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })
})

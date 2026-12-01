import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  PUZZLE_2X2,
  PUZZLE_4X4,
  PUZZLE_5X5,
  PYRAMINX,
} from '../../src/cube/puzzle.ts'
import { COLORS, type Color } from '../../src/cube/state.ts'
import { Palette } from '../../src/editor/Palette.tsx'
import { PuzzleContext } from '../../src/puzzleContext.ts'

const counts: Record<Color, number> = {
  white: 3,
  yellow: 0,
  green: 9,
  blue: 1,
  red: 10,
  orange: 4,
}

const renderPalette = (onSelect = vi.fn()) =>
  render(<Palette selected="green" counts={counts} onSelect={onSelect} />)

describe('Palette', () => {
  it('shows all six colours with their counts', () => {
    renderPalette()
    for (const color of COLORS) {
      expect(
        screen.getByRole('button', { name: `${color}, ${counts[color]}/9` }),
      ).toBeInTheDocument()
    }
    expect(screen.getByText('3/9')).toBeInTheDocument()
  })

  it('marks only the selected colour as pressed', () => {
    renderPalette()
    const pressed = screen
      .getAllByRole('button')
      .filter((button) => button.getAttribute('aria-pressed') === 'true')
    expect(pressed).toHaveLength(1)
    expect(pressed[0]).toHaveAccessibleName('green, 9/9')
  })

  it('reports which colour was picked', () => {
    const onSelect = vi.fn()
    renderPalette(onSelect)
    fireEvent.click(screen.getByRole('button', { name: /^blue,/ }))
    expect(onSelect).toHaveBeenCalledWith('blue')
  })

  it("shows each colour's letter only when letters are turned on", () => {
    const { rerender } = renderPalette()
    expect(screen.queryByText('G')).not.toBeInTheDocument()
    rerender(
      <Palette selected="green" counts={counts} onSelect={vi.fn()} letters />,
    )
    expect(screen.getByRole('button', { name: /^green,/ })).toHaveTextContent(
      /^Ggreen, 9\/9$/,
    )
    expect(screen.getByRole('button', { name: /^blue,/ })).toHaveTextContent(
      /^Bblue, 1\/9$/,
    )
    // The letter is only for seeing: screen readers already say the colour.
    expect(screen.getByRole('button', { name: /^blue,/ })).toHaveAccessibleName(
      'blue, 1/9',
    )
  })

  it('flags colours that are complete or over the limit', () => {
    renderPalette()
    expect(screen.getByText('9/9')).toHaveAttribute('data-status', 'full')
    expect(screen.getByText('10/9')).toHaveAttribute('data-status', 'over')
    expect(screen.getByText('4/9')).not.toHaveAttribute('data-status')
  })
})

describe('Palette on a 2x2', () => {
  it('counts each colour out of the 4 a 2x2 has, marking full and too many', () => {
    render(
      <PuzzleContext value={PUZZLE_2X2}>
        <Palette
          selected="white"
          counts={{ white: 4, yellow: 5, green: 0, blue: 1, red: 2, orange: 3 }}
          onSelect={vi.fn()}
        />
      </PuzzleContext>,
    )
    expect(
      screen.getByRole('button', { name: 'white, 4/4' }),
    ).toBeInTheDocument()
    expect(screen.getByText('4/4')).toHaveAttribute('data-status', 'full')
    expect(screen.getByText('5/4')).toHaveAttribute('data-status', 'over')
    expect(screen.getByText('3/4')).not.toHaveAttribute('data-status')
  })
})

describe('Palette on a 4x4', () => {
  it('counts each colour out of the 16 a 4x4 has, marking full and too many', () => {
    render(
      <PuzzleContext value={PUZZLE_4X4}>
        <Palette
          selected="white"
          counts={{
            white: 16,
            yellow: 17,
            green: 0,
            blue: 1,
            red: 9,
            orange: 3,
          }}
          onSelect={vi.fn()}
        />
      </PuzzleContext>,
    )
    expect(
      screen.getByRole('button', { name: 'white, 16/16' }),
    ).toBeInTheDocument()
    expect(screen.getByText('16/16')).toHaveAttribute('data-status', 'full')
    expect(screen.getByText('17/16')).toHaveAttribute('data-status', 'over')
    expect(screen.getByText('9/16')).not.toHaveAttribute('data-status')
  })
})

describe('Palette on a 5x5', () => {
  it('counts each colour out of the 25 a 5x5 has, marking full and too many', () => {
    render(
      <PuzzleContext value={PUZZLE_5X5}>
        <Palette
          selected="white"
          counts={{
            white: 25,
            yellow: 26,
            green: 0,
            blue: 1,
            red: 16,
            orange: 3,
          }}
          onSelect={vi.fn()}
        />
      </PuzzleContext>,
    )
    expect(
      screen.getByRole('button', { name: 'white, 25/25' }),
    ).toBeInTheDocument()
    expect(screen.getByText('25/25')).toHaveAttribute('data-status', 'full')
    expect(screen.getByText('26/25')).toHaveAttribute('data-status', 'over')
    expect(screen.getByText('16/25')).not.toHaveAttribute('data-status')
  })
})

describe('Palette on a Pyraminx', () => {
  it("offers only a Pyraminx's four colours, counting each out of 9", () => {
    render(
      <PuzzleContext value={PYRAMINX}>
        <Palette
          selected="yellow"
          counts={{
            white: 0,
            yellow: 9,
            green: 10,
            blue: 1,
            red: 0,
            orange: 0,
          }}
          onSelect={vi.fn()}
        />
      </PuzzleContext>,
    )
    expect(
      screen.getAllByRole('button').map((button) => button.textContent),
    ).toEqual(['yellow, 9/9', 'green, 10/9', 'blue, 1/9', 'red, 0/9'])
    expect(screen.queryByRole('button', { name: /^white,/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^orange,/ })).toBeNull()
    expect(screen.getByText('9/9')).toHaveAttribute('data-status', 'full')
    expect(screen.getByText('10/9')).toHaveAttribute('data-status', 'over')
  })
})

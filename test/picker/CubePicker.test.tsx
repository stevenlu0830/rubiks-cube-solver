import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  PUZZLE_2X2,
  PUZZLE_4X4,
  PUZZLE_5X5,
  PYRAMINX,
} from '../../src/cube/puzzle.ts'
import {
  emptyState,
  solvedState,
  STANDARD_SCHEME,
} from '../../src/cube/state.ts'
import { loadCube, saveCube } from '../../src/editor/storage.ts'
import { CubePicker } from '../../src/picker/CubePicker.tsx'
import { solvedPyraminx } from '../../src/pyraminx/pyraminx.ts'

const card = (name: string) =>
  screen
    .getAllByRole('listitem')
    .find((item) => item.textContent?.startsWith(name))!

describe('CubePicker', () => {
  beforeEach(() => localStorage.clear())

  it('asks which puzzle, and offers the 2x2, 3x3, 4x4, 5x5 and Pyraminx', () => {
    render(<CubePicker />)
    expect(
      screen.getByRole('heading', { name: "Rubik's Cube Solver" }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Which puzzle are you solving?' }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('listitem').map((item) => item.textContent),
    ).toEqual([
      '2x2The pocket cube›',
      "3x3The classic Rubik's cube›",
      '4x4Four layers, no fixed centres›',
      '5x5Five layers, fixed centres›',
      'PyraminxThe triangular pyramidComing soon›',
    ])
  })

  it('links each cube to its solver', () => {
    render(<CubePicker />)
    const threeByThree = within(card('3x3')).getByRole('link')
    expect(threeByThree).toHaveAttribute('href', '#/3x3')
    expect(threeByThree).toHaveTextContent("3x3The classic Rubik's cube")
    const twoByTwo = within(card('2x2')).getByRole('link')
    expect(twoByTwo).toHaveAttribute('href', '#/2x2')
    expect(twoByTwo).toHaveTextContent('2x2The pocket cube')
    const fourByFour = within(card('4x4')).getByRole('link')
    expect(fourByFour).toHaveAttribute('href', '#/4x4')
    expect(fourByFour).toHaveTextContent('4x4Four layers, no fixed centres')
    const fiveByFive = within(card('5x5')).getByRole('link')
    expect(fiveByFive).toHaveAttribute('href', '#/5x5')
    expect(fiveByFive).toHaveTextContent('5x5Five layers, fixed centres')
  })

  it('links the Pyraminx to its page, marked Coming soon, as its solution is only listed so far', () => {
    render(<CubePicker />)
    const pyraminx = within(card('Pyraminx')).getByRole('link')
    expect(pyraminx).toHaveAttribute('href', '#/pyraminx')
    expect(pyraminx).toHaveTextContent(
      'PyraminxThe triangular pyramidComing soon',
    )
    expect(screen.getAllByText('Coming soon')).toHaveLength(1)
  })

  it('keeps saying Coming soon for a part-painted Pyraminx', () => {
    saveCube(solvedPyraminx())
    render(<CubePicker />)
    expect(card('Pyraminx')).toHaveTextContent('Coming soon')
    expect(card('Pyraminx')).not.toHaveTextContent('In progress')
    expect(loadCube(localStorage, PYRAMINX)).not.toBeNull()
  })

  it('says when a 5x5 is part-painted and saved', () => {
    saveCube(solvedState(STANDARD_SCHEME, PUZZLE_5X5))
    render(<CubePicker />)
    expect(card('5x5')).toHaveTextContent('In progress')
    expect(card('4x4')).not.toHaveTextContent('In progress')
  })

  it('says when a 4x4 is part-painted and saved', () => {
    saveCube(solvedState(STANDARD_SCHEME, PUZZLE_4X4))
    render(<CubePicker />)
    expect(card('4x4')).toHaveTextContent('In progress')
    expect(card('3x3')).not.toHaveTextContent('In progress')
    expect(card('2x2')).not.toHaveTextContent('In progress')
  })

  it('says when a 3x3 is part-painted and saved', () => {
    saveCube(solvedState())
    render(<CubePicker />)
    expect(card('3x3')).toHaveTextContent('In progress')
    expect(card('2x2')).not.toHaveTextContent('In progress')
  })

  it('says when a 2x2 is part-painted and saved', () => {
    saveCube(solvedState(STANDARD_SCHEME, PUZZLE_2X2))
    render(<CubePicker />)
    expect(card('2x2')).toHaveTextContent('In progress')
    expect(card('3x3')).not.toHaveTextContent('In progress')
  })

  it("doesn't say so for a blank cube", () => {
    saveCube(emptyState())
    render(<CubePicker />)
    expect(card('3x3')).not.toHaveTextContent('In progress')
  })

  it('has the About button', () => {
    render(<CubePicker />)
    expect(
      screen.getByRole('button', { name: 'About this app' }),
    ).toBeInTheDocument()
  })
})

import { describe, expect, it, vi } from 'vitest'
import {
  COLORS,
  cubeOf,
  cubeOfSide,
  perPuzzle,
  PUZZLE_2X2,
  PUZZLE_3X3,
  PUZZLE_4X4,
  PUZZLE_5X5,
  PUZZLES,
  puzzleOf,
  PYRAMINX,
} from '../../src/cube/puzzle.ts'

describe('PUZZLES', () => {
  it('describes a 3x3: 9 squares a face, 54 in all, 9 of each colour, with centres', () => {
    expect(PUZZLE_3X3).toEqual({
      shape: 'cube',
      name: '3x3',
      label: '3x3',
      size: 3,
      cellsPerFace: 9,
      cellCount: 54,
      cellsPerColor: 9,
      colors: COLORS,
      hasCenters: true,
    })
  })

  it('describes a 2x2: 4 squares a face, 24 in all, 4 of each colour, no centres', () => {
    expect(PUZZLE_2X2).toEqual({
      shape: 'cube',
      name: '2x2',
      label: '2x2',
      size: 2,
      cellsPerFace: 4,
      cellCount: 24,
      cellsPerColor: 4,
      colors: COLORS,
      hasCenters: false,
    })
  })

  it('describes a 4x4: 16 squares a face, 96 in all, 16 of each colour, and no fixed centres', () => {
    expect(PUZZLE_4X4).toEqual({
      shape: 'cube',
      name: '4x4',
      label: '4x4',
      size: 4,
      cellsPerFace: 16,
      cellCount: 96,
      cellsPerColor: 16,
      colors: COLORS,
      hasCenters: false,
    })
  })

  it('describes a 5x5: 25 squares a face, 150 in all, 25 of each colour, with centres', () => {
    expect(PUZZLE_5X5).toEqual({
      shape: 'cube',
      name: '5x5',
      label: '5x5',
      size: 5,
      cellsPerFace: 25,
      cellCount: 150,
      cellsPerColor: 25,
      colors: COLORS,
      hasCenters: true,
    })
  })

  it('describes a Pyraminx: 4 faces of 9 triangles, 36 in all, 9 of each of 4 colours', () => {
    expect(PYRAMINX).toEqual({
      shape: 'pyraminx',
      name: 'pyraminx',
      label: 'Pyraminx',
      cellsPerFace: 9,
      cellCount: 36,
      cellsPerColor: 9,
      colors: ['yellow', 'green', 'blue', 'red'],
    })
  })

  it('gives each puzzle one face of each of its colours', () => {
    for (const puzzle of Object.values(PUZZLES)) {
      expect(puzzle.colors.length * puzzle.cellsPerColor, puzzle.name).toBe(
        puzzle.cellCount,
      )
      expect(new Set(puzzle.colors).size).toBe(puzzle.colors.length)
    }
  })

  it('finds each by its name', () => {
    expect(PUZZLES['2x2']).toBe(PUZZLE_2X2)
    expect(PUZZLES['3x3']).toBe(PUZZLE_3X3)
    expect(PUZZLES['4x4']).toBe(PUZZLE_4X4)
    expect(PUZZLES['5x5']).toBe(PUZZLE_5X5)
    expect(PUZZLES.pyraminx).toBe(PYRAMINX)
  })
})

describe('puzzleOf', () => {
  it('tells the puzzle from how many cells it has', () => {
    expect(puzzleOf(Array(54))).toBe(PUZZLE_3X3)
    expect(puzzleOf(Array(24))).toBe(PUZZLE_2X2)
    expect(puzzleOf(Array(96))).toBe(PUZZLE_4X4)
    expect(puzzleOf(Array(150))).toBe(PUZZLE_5X5)
    expect(puzzleOf(Array(36))).toBe(PYRAMINX)
  })

  it('refuses any other number of cells', () => {
    expect(() => puzzleOf(Array(53))).toThrow('No puzzle has 53 cells')
    expect(() => puzzleOf([])).toThrow()
  })
})

describe('cubeOf', () => {
  it('tells the cube from how many cells it has', () => {
    expect(cubeOf(Array(54))).toBe(PUZZLE_3X3)
    expect(cubeOf(Array(150))).toBe(PUZZLE_5X5)
  })

  it("refuses a Pyraminx's cells, for code that only works on cubes", () => {
    expect(() => cubeOf(Array(36))).toThrow("A Pyraminx isn't a cube")
  })
})

describe('cubeOfSide', () => {
  it("tells the cube from one side's squares", () => {
    expect(cubeOfSide(Array(9))).toBe(PUZZLE_3X3)
    expect(cubeOfSide(Array(4))).toBe(PUZZLE_2X2)
    expect(cubeOfSide(Array(16))).toBe(PUZZLE_4X4)
    expect(cubeOfSide(Array(25))).toBe(PUZZLE_5X5)
    expect(() => cubeOfSide(Array(5))).toThrow('No cube has 5 squares a side')
  })

  it('only ever names a cube: 9 squares is a 3x3, though a Pyraminx side has 9 too', () => {
    expect(PYRAMINX.cellsPerFace).toBe(9)
    expect(cubeOfSide(Array(9))).toBe(PUZZLE_3X3)
    expect(cubeOfSide(Array(9)).shape).toBe('cube')
  })
})

describe('perPuzzle', () => {
  it('works each table out once per puzzle, then reuses it', () => {
    const make = vi.fn((puzzle: { cellCount: number }) => ({
      cells: puzzle.cellCount,
    }))
    const tableOf = perPuzzle(make)
    const first = tableOf(PUZZLE_2X2)
    expect(tableOf(PUZZLE_2X2)).toBe(first)
    expect(tableOf(PUZZLE_3X3)).toEqual({ cells: 54 })
    expect(tableOf(PUZZLE_3X3)).toBe(tableOf(PUZZLE_3X3))
    expect(make).toHaveBeenCalledTimes(2)
  })
})

import { createContext, useContext } from 'react'
import { PUZZLE_3X3, type CubePuzzle, type Puzzle } from './cube/puzzle.ts'

/**
 * Which puzzle the page is for (see cube/puzzle.ts), for any component that
 * needs its shape or size: the 3D view, the palette's colours and counts,
 * the map of all its sides. React "context" hands a value down to every component inside the
 * provider, so it doesn't have to be passed to each one as a prop.
 *
 * SolverPage provides it. Outside one, it's a 3x3.
 */
export const PuzzleContext = createContext<Puzzle>(PUZZLE_3X3)

/** The puzzle the page is for: a cube or a Pyraminx. */
export function usePuzzle(): Puzzle {
  return useContext(PuzzleContext)
}

/**
 * The cube the page is for, for parts of the page only a cube has (its 3D
 * view, its map, the camera scan). Throws on a Pyraminx's page, which never
 * shows them.
 */
export function useCubePuzzle(): CubePuzzle {
  const puzzle = usePuzzle()
  if (puzzle.shape !== 'cube') {
    throw new Error(`A ${puzzle.label} isn't a cube`)
  }
  return puzzle
}

import { puzzleOf } from '../cube/puzzle.ts'
import {
  centerCell,
  emptyState,
  FACES,
  STANDARD_SCHEME,
  type Color,
  type CubeState,
} from '../cube/state.ts'

/**
 * Everything the user can do while colouring in the cube, written as a
 * "reducer": a function that takes the current state and an action, and
 * returns the next state without changing the old one. Keeping old states
 * untouched is what makes Undo easy: just go back to the previous one.
 */

/** Undo steps kept; older ones are dropped. */
const HISTORY_LIMIT = 200

export interface EditorState {
  cube: CubeState
  /** Earlier versions of `cube`, oldest first, for Undo. */
  history: CubeState[]
}

export type EditorAction =
  /** Paint a cell; painting a cell the colour it already has clears it. */
  | { type: 'paint'; cell: number; color: Color }
  /**
   * Paint several cells at once, e.g. a whole side read by the camera, as a
   * single Undo step. Unlike `paint`, a cell already that colour stays so.
   */
  | {
      type: 'paintCells'
      paints: readonly (readonly [cell: number, color: Color])[]
    }
  /** Set the six centres to the standard colour scheme (a 3x3 or 5x5: a 2x2, 4x4 or Pyraminx has none). */
  | { type: 'fillCenters' }
  /** Clear every cell. */
  | { type: 'reset' }
  | { type: 'undo' }

export function initialEditorState(
  cube: CubeState = emptyState(),
): EditorState {
  return { cube, history: [] }
}

export function editorReducer(
  state: EditorState,
  action: EditorAction,
): EditorState {
  switch (action.type) {
    case 'paint': {
      const cube = [...state.cube]
      cube[action.cell] =
        cube[action.cell] === action.color ? null : action.color
      return change(state, cube)
    }
    case 'paintCells': {
      const cube = [...state.cube]
      for (const [cell, color] of action.paints) cube[cell] = color
      return change(state, cube)
    }
    case 'fillCenters': {
      const puzzle = puzzleOf(state.cube)
      if (puzzle.shape !== 'cube' || !puzzle.hasCenters) return state
      const cube = [...state.cube]
      for (const face of FACES) {
        cube[centerCell(face, puzzle)] = STANDARD_SCHEME[face]
      }
      return change(state, cube)
    }
    case 'reset':
      return change(state, emptyState(puzzleOf(state.cube)))
    case 'undo':
      if (state.history.length === 0) return state
      return {
        cube: state.history.at(-1)!,
        history: state.history.slice(0, -1),
      }
  }
}

/** Moves to `cube`, remembering the current cube for Undo. */
function change(state: EditorState, cube: CubeState): EditorState {
  // Actions that change nothing (e.g. Reset on a blank cube) don't add an undo step.
  if (cube.every((cell, i) => cell === state.cube[i])) return state
  return {
    cube,
    history: [...state.history, state.cube].slice(-HISTORY_LIMIT),
  }
}

/**
 * True when the six centres already match the standard colour scheme, or
 * there are none to fill (a 2x2, 4x4 or Pyraminx).
 */
export function centersFilled(cube: CubeState): boolean {
  const puzzle = puzzleOf(cube)
  if (puzzle.shape !== 'cube' || !puzzle.hasCenters) return true
  return FACES.every(
    (face) => cube[centerCell(face, puzzle)] === STANDARD_SCHEME[face],
  )
}

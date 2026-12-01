import { useSyncExternalStore } from 'react'
import {
  PUZZLE_TYPES,
  PUZZLES,
  type Puzzle,
  type PuzzleType,
} from './cube/puzzle.ts'

/**
 * Which page to show, read from the end of the address after the # (its
 * "hash"): …/#/3x3 is the 3x3 solver, …/#/2x2 the 2x2's, …/#/4x4 the
 * 4x4's, …/#/5x5 the 5x5's, …/#/pyraminx the Pyraminx's, and anything
 * else is the page for picking a puzzle.
 *
 * Hash addresses need no help from the web server. The browser never sends
 * the part after # to it, so GitHub Pages (which has no way to send
 * index.html for any address) and the offline copy (public/sw.js) both
 * just serve the one page. Changing the hash doesn't reload the page, and
 * the browser's Back button steps through hashes like any other page.
 */

export type Route = 'picker' | PuzzleType

export const APP_NAME = "Rubik's Cube Solver"

export function routeFromHash(hash: string): Route {
  const name = hash.replace(/^#\/?/, '')
  return PUZZLE_TYPES.find((puzzle) => puzzle === name) ?? 'picker'
}

/** The address (from the # on) that shows this page. */
export function hashFor(route: Route): string {
  return route === 'picker' ? '#/' : `#/${route}`
}

/** The text for the browser tab, and for bookmarks and history. */
export function pageTitle(route: Route): string {
  return route === 'picker' ? APP_NAME : `${PUZZLES[route].label} · ${APP_NAME}`
}

/** The heading at the top of a puzzle's page: "3x3 Cube Solver", "Pyraminx Solver". */
export function pageHeading(puzzle: Puzzle): string {
  return puzzle.shape === 'cube'
    ? `${puzzle.label} Cube Solver`
    : `${puzzle.label} Solver`
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** The page the address points to, kept up to date as the address changes. */
export function useRoute(): Route {
  return useSyncExternalStore(subscribe, () => routeFromHash(location.hash))
}

import {
  PUZZLE_3X3,
  type CubePuzzle,
  type CubeType,
  type Puzzle,
} from '../cube/puzzle.ts'
import type { SolveRequest, Solution, SolverMessage } from './protocol.ts'

/**
 * The page's side of the solver: starts the worker, sends it cubes, and
 * turns its answers back into promises. Also copes with things going wrong:
 * a solve that takes too long, or a worker that crashes or never loads.
 */

/** Longest to wait for an answer, including any setup still in progress. */
export const SOLVE_TIMEOUT_MS = 30_000

export type SolverErrorCode =
  /** No answer in time. */
  | 'timeout'
  /** The worker crashed or couldn't load (e.g. offline when the page needed it). */
  | 'unavailable'
  /** The solver ran but couldn't solve this cube. */
  | 'failed'

export class SolverError extends Error {
  readonly code: SolverErrorCode
  constructor(code: SolverErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

/** What to tell the user when solving fails. */
export function solverErrorMessage(error: unknown): string {
  const code = error instanceof SolverError ? error.code : 'failed'
  switch (code) {
    case 'timeout':
      return 'The solver took too long. Please try again.'
    case 'unavailable':
      return "The solver couldn't start. Check your internet connection, reload the page and try again."
    case 'failed':
      return "The solver couldn't solve this cube. Please check your painting matches your cube."
  }
}

/** The parts of a browser Worker the solver uses, so tests can pass a fake one. */
export interface WorkerLike {
  postMessage(request: SolveRequest): void
  terminate(): void
  onmessage: ((event: MessageEvent<SolverMessage>) => void) | null
  onerror: ((event: ErrorEvent) => void) | null
}

export interface Solver {
  /** True once the worker has finished setting up, so a solve will be quick. */
  isReady(): boolean
  /**
   * The moves that solve the cube (see toFaceletString), and for a 4x4 or
   * 5x5 its stages. Rejects with a SolverError.
   */
  solve(facelets: string): Promise<Solution>
}

/**
 * Starts each cube's solver worker. Each `new Worker(new URL(…))` must be
 * written out in full like this, so the build can find the worker's file.
 */
const START_WORKER: Record<CubeType, () => WorkerLike> = {
  '3x3': () =>
    new Worker(new URL('./solver.worker.ts', import.meta.url), {
      type: 'module',
    }),
  '2x2': () =>
    new Worker(new URL('./twoByTwo.worker.ts', import.meta.url), {
      type: 'module',
    }),
  '4x4': () =>
    new Worker(new URL('./fourByFour.worker.ts', import.meta.url), {
      type: 'module',
    }),
  '5x5': () =>
    new Worker(new URL('./fiveByFive.worker.ts', import.meta.url), {
      type: 'module',
    }),
}
const startWorker = START_WORKER['3x3']

export function createSolver(
  makeWorker: () => WorkerLike = startWorker,
  timeoutMs = SOLVE_TIMEOUT_MS,
): Solver {
  let worker: WorkerLike | null = null
  let ready = false
  let nextId = 1
  const waiting = new Map<
    number,
    {
      resolve: (solution: Solution) => void
      reject: (error: SolverError) => void
      timer: ReturnType<typeof setTimeout>
    }
  >()

  function start() {
    ready = false
    const current = makeWorker()
    worker = current
    current.onmessage = ({ data: message }) => {
      if (message.type === 'ready') {
        ready = true
        return
      }
      const request = waiting.get(message.id)
      if (!request) return // e.g. it already timed out
      waiting.delete(message.id)
      clearTimeout(request.timer)
      if (message.type === 'solution') {
        request.resolve({ moves: message.moves, stages: message.stages ?? [] })
      } else request.reject(new SolverError('failed', message.message))
    }
    current.onerror = () =>
      stop(new SolverError('unavailable', 'The solver stopped working.'))
  }

  /** Throws the worker away and fails every request still waiting on it. */
  function stop(error: SolverError) {
    worker?.terminate()
    worker = null
    ready = false
    for (const { reject, timer } of waiting.values()) {
      clearTimeout(timer)
      reject(error)
    }
    waiting.clear()
  }

  start()

  return {
    isReady: () => ready,
    solve(facelets) {
      // A worker that crashed, failed to load or got stuck is replaced on the next try.
      if (!worker) start()
      return new Promise((resolve, reject) => {
        const id = nextId++
        const timer = setTimeout(
          () => stop(new SolverError('timeout', 'The solver took too long.')),
          timeoutMs,
        )
        waiting.set(id, { resolve, reject, timer })
        worker!.postMessage({ id, facelets })
      })
    },
  }
}

const shared = new Map<CubeType, Solver>()

/**
 * True for a puzzle the app can solve: every cube. Solving a Pyraminx is
 * still to come, so its page has no Solve or Scan yet.
 */
export function hasSolver(puzzle: Puzzle): puzzle is CubePuzzle {
  return puzzle.shape === 'cube'
}

/**
 * The app's one solver for each cube, started on first use. A cube's page
 * asks for it as soon as it opens, so the setup is usually done before the
 * user finishes painting.
 */
export function getSolver(puzzle: CubePuzzle = PUZZLE_3X3): Solver {
  if (!shared.has(puzzle.name)) {
    shared.set(puzzle.name, createSolver(START_WORKER[puzzle.name]))
  }
  return shared.get(puzzle.name)!
}

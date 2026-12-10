import type { SolveRequest, SolverMessage } from './protocol.ts'
import { initPyraminxSolver, solvePyraminx } from './pyraminx.ts'

/**
 * Runs the Pyraminx solver on a background thread, as twoByTwo.worker.ts
 * does for the 2x2. Its own worker, so the Pyraminx page never loads the
 * 3x3's solver (cubejs), and building its table never holds up the page.
 */

const send = (message: SolverMessage) => self.postMessage(message)

// Building the table takes a moment; requests meanwhile wait in line.
initPyraminxSolver()
send({ type: 'ready' })

self.addEventListener('message', (event: MessageEvent<SolveRequest>) => {
  const { id, facelets } = event.data
  try {
    send({ type: 'solution', id, moves: solvePyraminx(facelets) })
  } catch (error) {
    send({ type: 'error', id, message: String(error) })
  }
})

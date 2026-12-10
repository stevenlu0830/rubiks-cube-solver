import { formatMoves, type Move } from '../cube/moves.ts'
import type { Validation } from '../cube/validate.ts'
import { usePuzzle } from '../puzzleContext.ts'
import './SolveStatus.css'

/** How far pressing Solve has got, short of a solution (which opens the solve screen). */
export type SolveStage =
  /** The cube failed a check, or is already solved, so there's nothing to solve. */
  | { stage: 'checked'; validation: Validation }
  /** Waiting for the solver; `starting` if it's still doing its one-off setup. */
  | { stage: 'solving'; starting: boolean }
  | { stage: 'failed'; message: string }
  /**
   * A solution for a puzzle whose solutions can't be played step by step
   * yet (a Pyraminx: see canPlayBack): its moves, listed.
   */
  | { stage: 'listed'; moves: Move[] }

interface SolveStatusProps {
  status: SolveStage
  onClose: () => void
}

/** The message shown after Solve is pressed, in place of the painting hint. */
export function SolveStatus({ status, onClose }: SolveStatusProps) {
  const tone =
    status.stage === 'solving'
      ? 'info'
      : status.stage === 'failed' ||
          (status.stage === 'checked' && !status.validation.valid)
        ? 'problem'
        : 'ok'

  return (
    <div className="solve-status" data-tone={tone} role="status">
      <div className="solve-status-body">
        <StageMessage status={status} />
      </div>
      {status.stage !== 'solving' && (
        <button type="button" aria-label="Dismiss" onClick={onClose}>
          ×
        </button>
      )}
    </div>
  )
}

function StageMessage({ status }: { status: SolveStage }) {
  const puzzle = usePuzzle()
  const isCube = puzzle.shape === 'cube'
  switch (status.stage) {
    case 'checked': {
      const { validation } = status
      // Solve only stops at a puzzle that passes every check if it's solved.
      if (validation.valid) {
        return <p>This {isCube ? 'cube' : puzzle.label} is already solved!</p>
      }
      return (
        <p>
          {validation.message}
          {validation.cells.length > 0 && (
            <span className="solve-status-tip">
              {' '}
              {isCube
                ? 'The squares to check are outlined in pink; swipe to see every side.'
                : 'The triangles to check are outlined in pink, on the map too; swipe to see every side.'}
            </span>
          )}
        </p>
      )
    }
    case 'solving':
      return (
        <p>
          {status.starting
            ? 'Getting the solver ready (only needed once)…'
            : 'Finding a solution…'}
        </p>
      )
    case 'failed':
      return <p>{status.message}</p>
    case 'listed': {
      const { moves } = status
      const count = `${moves.length} ${moves.length === 1 ? 'move' : 'moves'}`
      return (
        <p>
          Hold your {puzzle.label} as it's shown, then turn:{' '}
          <strong>{formatMoves(moves)}</strong> ({count}).
          <span className="solve-status-tip">
            {' '}
            U, L, R and B turn a corner's top two layers a third of a turn
            clockwise, as you look at that corner (U is the top, L front left, R
            front right, B the back); u, l, r and b turn just its tip; ' means
            the other way. Step-by-step help is coming soon.
          </span>
        </p>
      )
    }
  }
}

import type { Validation } from '../cube/validate.ts'
import { usePuzzle } from '../puzzleContext.ts'
import './SolveStatus.css'

/** How far pressing Solve has got, short of a solution (which opens the solve screen). */
export type SolveStage =
  /**
   * The cube failed a check, or is already solved, so there's nothing to
   * solve; or, on a puzzle that can only be checked so far (a Pyraminx),
   * it passed.
   */
  | { stage: 'checked'; validation: Validation }
  /** Waiting for the solver; `starting` if it's still doing its one-off setup. */
  | { stage: 'solving'; starting: boolean }
  | { stage: 'failed'; message: string }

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
      if (validation.valid) {
        return (
          <p>
            {validation.solved
              ? `This ${isCube ? 'cube' : puzzle.label} is already solved!`
              : // Solve only stops at one that passes every check if it can't solve it yet.
                `Every check passes: a real ${puzzle.label} could look like this. Solving one is coming soon.`}
          </p>
        )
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
  }
}

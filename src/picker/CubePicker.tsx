import { PUZZLE_TYPES, PUZZLES, type PuzzleType } from '../cube/puzzle.ts'
import { loadCube } from '../editor/storage.ts'
import { InfoButton } from '../info/InfoButton.tsx'
import { APP_NAME, hashFor } from '../routes.ts'
import { canPlayBack } from '../solve/playback.ts'
import { CubeIcon } from './CubeIcon.tsx'
import { PyraminxIcon } from './PyraminxIcon.tsx'
import '../App.css'
import './picker.css'

const ABOUT: Record<PuzzleType, string> = {
  '2x2': 'The pocket cube',
  '3x3': "The classic Rubik's cube",
  '4x4': 'Four layers, no fixed centres',
  '5x5': 'Five layers, fixed centres',
  pyraminx: 'The triangular pyramid',
}

/** True when a puzzle of this type has been part-painted and saved. */
function inProgress(type: PuzzleType): boolean {
  const saved = loadCube(localStorage, PUZZLES[type])
  return saved?.some((cell) => cell !== null) ?? false
}

/**
 * The first page: pick which puzzle to solve. Each puzzle is a link to its
 * own page (see routes.ts). One that can be painted but not yet solved is
 * marked "Coming soon".
 */
export function CubePicker() {
  return (
    <div className="app">
      <header className="app-header">
        <div className="header-side" />
        <h1 tabIndex={-1}>{APP_NAME}</h1>
        <div className="header-side header-side-end">
          <InfoButton />
        </div>
      </header>
      <main className="picker">
        <h2>Which puzzle are you solving?</h2>
        <ul className="cube-cards">
          {PUZZLE_TYPES.map((type) => {
            const puzzle = PUZZLES[type]
            return (
              <li key={type}>
                <a className="cube-card" href={hashFor(type)}>
                  {puzzle.shape === 'cube' ? (
                    <CubeIcon size={puzzle.size} />
                  ) : (
                    <PyraminxIcon />
                  )}
                  <span className="cube-card-text">
                    <span className="cube-card-name">{puzzle.label}</span>
                    <span className="cube-card-about">{ABOUT[type]}</span>
                    {!canPlayBack(puzzle) ? (
                      <span className="cube-card-badge">Coming soon</span>
                    ) : (
                      inProgress(type) && (
                        <span className="cube-card-badge">In progress</span>
                      )
                    )}
                  </span>
                  <span className="cube-card-arrow" aria-hidden="true">
                    ›
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      </main>
    </div>
  )
}

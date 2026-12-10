import { useCallback, useEffect, useMemo, useReducer, useState } from 'react'
import { Quaternion } from 'three'
import { PUZZLES, type PuzzleType } from './cube/puzzle.ts'
import {
  colorCounts,
  emptyState,
  type Color,
  type CubeState,
} from './cube/state.ts'
import { validateCube } from './cube/validate.ts'
import { buzz, type Buzz } from './device/haptics.ts'
import {
  centersFilled,
  editorReducer,
  initialEditorState,
} from './editor/editor.ts'
import { Palette } from './editor/Palette.tsx'
import { SolveStatus, type SolveStage } from './editor/SolveStatus.tsx'
import { loadCube, saveCube } from './editor/storage.ts'
import { InfoButton } from './info/InfoButton.tsx'
import { PuzzleContext } from './puzzleContext.ts'
import { pyraminxAsShown } from './pyraminx/orientation.ts'
import type { PyraminxMove } from './pyraminx/moves.ts'
import { PyraminxNet } from './pyraminx/PyraminxNet.tsx'
import { PyraminxView } from './pyraminx/PyraminxView.tsx'
import { validatePyraminx } from './pyraminx/validate.ts'
import { hashFor, pageHeading } from './routes.ts'
import { canOfferCamera } from './scan/camera.ts'
import { pyraminxFrontCells } from './scan/pyraminxSides.ts'
import { CameraIcon, Scanner } from './scan/Scanner.tsx'
import {
  loadSettings,
  saveSettings,
  type Settings,
} from './settings/settings.ts'
import { SettingsMenu } from './settings/SettingsMenu.tsx'
import { CubeNet } from './solve/CubeNet.tsx'
import { turnedFace } from './solve/moveGuide.ts'
import {
  cubeAt,
  currentStep,
  isFinished,
  pauseMs,
  playbackReducer,
  startPlayback,
  turnDurationMs,
  type Playback,
  type PlaybackAction,
} from './solve/playback.ts'
import { PlaybackControls } from './solve/PlaybackControls.tsx'
import { SolveCard } from './solve/SolveCard.tsx'
import { StepList } from './solve/StepList.tsx'
import { toFaceletString, toPyraminxFacelets } from './solver/facelets.ts'
import { getSolver, solverErrorMessage } from './solver/solver.ts'
import { CubeView } from './view/CubeView.tsx'
import { cubeAsShown, frontCells } from './view/orientation.ts'
import './App.css'
import './solve/solve.css'

/** Everything after pressing Solve: a check result, waiting, or stepping through the solution. */
type Solve = SolveStage | { stage: 'playing'; playback: Playback }

/**
 * The page for one puzzle: paint or scan it, check it, and step through the
 * solution. The page for picking a puzzle links here.
 *
 * A Pyraminx is painted (or scanned) in 3D, with a map of all four faces
 * beside it, which stays there while scanning and solving.
 */
export function SolverPage({ cube: type = '3x3' }: { cube?: PuzzleType }) {
  const puzzle = PUZZLES[type]
  /** What the user is solving, in words: "cube" or "Pyraminx". */
  const noun = puzzle.shape === 'cube' ? 'cube' : puzzle.label
  const [{ cube, history }, dispatch] = useReducer(
    editorReducer,
    undefined,
    () =>
      initialEditorState(loadCube(localStorage, puzzle) ?? emptyState(puzzle)),
  )
  const [color, setColor] = useState<Color>(puzzle.colors[0])
  const [settings, setSettings] = useState(loadSettings)
  /** True while reading the cube with the camera, instead of painting it. */
  const [scanning, setScanning] = useState(false)
  /** Which way round the cube is shown; the solve uses it as the holding position. */
  const [orientation, setOrientation] = useState(() => new Quaternion())
  const [solve, setSolve] = useState<{ cube: CubeState; status: Solve } | null>(
    null,
  )
  // A solve only applies to the cube it was for: any edit hides it.
  const status = solve?.cube === cube ? solve.status : null
  const validation = status?.stage === 'checked' ? status.validation : null
  const playback = status?.stage === 'playing' ? status.playback : null
  /** The message shown while painting: anything short of a solution. */
  const message = status?.stage === 'playing' ? null : status

  const dispatchPlayback = useCallback((action: PlaybackAction) => {
    setSolve((current) =>
      current?.status.stage === 'playing'
        ? {
            ...current,
            status: {
              stage: 'playing',
              playback: playbackReducer(current.status.playback, action),
            },
          }
        : current,
    )
  }, [])

  useEffect(() => {
    saveCube(cube)
  }, [cube])

  function changeSettings(changed: Settings) {
    setSettings(changed)
    saveSettings(changed)
  }

  /** A buzz the user can feel, unless they've turned vibration off. */
  function feel(kind: Buzz) {
    if (settings.haptics) buzz(kind)
  }

  // Start the solver's setup now, so it's ready by the time the cube is painted.
  useEffect(() => {
    getSolver(puzzle)
  }, [puzzle])

  // While playing, start the next turn after a short pause.
  const waitingToPlay =
    playback !== null &&
    playback.playing &&
    !playback.turning &&
    !isFinished(playback)
  const speed = playback?.speed ?? 1
  useEffect(() => {
    if (!waitingToPlay) return
    const timer = setTimeout(
      () => dispatchPlayback({ type: 'next' }),
      pauseMs(speed),
    )
    return () => clearTimeout(timer)
  }, [waitingToPlay, speed, dispatchPlayback])

  const shownCube = useMemo(
    () => (playback ? cubeAt(playback) : cube),
    [playback, cube],
  )
  /** While scanning: the side facing the user, which the next photo will fill. */
  const scanSide = useMemo(
    () =>
      scanning
        ? puzzle.shape === 'cube'
          ? frontCells(orientation, puzzle)
          : pyraminxFrontCells(orientation)
        : undefined,
    [scanning, orientation, puzzle],
  )
  const nextMove =
    playback && playback.ready && !isFinished(playback)
      ? playback.moves[currentStep(playback)]
      : null
  /** The cells a failed check points at, outlined in pink. */
  const problemCells =
    validation && !validation.valid ? validation.cells : undefined

  async function handleSolve() {
    const validation =
      puzzle.shape === 'cube' ? validateCube(cube) : validatePyraminx(cube)
    if (!validation.valid || validation.solved) {
      setSolve({ cube, status: { stage: 'checked', validation } })
      if (!validation.valid) feel('problem')
      return
    }

    // Read the puzzle as it's shown, so the moves match how the user holds it.
    const shown =
      puzzle.shape === 'cube'
        ? cubeAsShown(cube, orientation)
        : pyraminxAsShown(cube, orientation)
    const facelets =
      puzzle.shape === 'cube'
        ? toFaceletString(shown)
        : toPyraminxFacelets(shown)
    const solver = getSolver(puzzle)
    setSolve({
      cube,
      status: { stage: 'solving', starting: !solver.isReady() },
    })
    let result: Solve
    try {
      const { moves, stages } = await solver.solve(facelets)
      result = {
        stage: 'playing',
        playback: startPlayback(shown, moves, stages),
      }
    } catch (error) {
      result = { stage: 'failed', message: solverErrorMessage(error, noun) }
    }
    // Ignore the answer if Solve was pressed again on another cube meanwhile.
    setSolve((current) =>
      current?.cube === cube ? { cube, status: result } : current,
    )
  }

  /** A turn finished animating: on to the next step, with a buzz once solved. */
  function handleTurnDone() {
    dispatchPlayback({ type: 'turnDone' })
    const done = playback?.turning?.to
    if (done !== undefined && done === playback?.moves.length) {
      feel('solved')
    }
  }

  return (
    <PuzzleContext value={puzzle}>
      <div className="app">
        <header
          className={
            playback || scanning
              ? 'app-header app-header-compact'
              : 'app-header'
          }
        >
          <div className="header-side">
            {playback ? (
              <button
                type="button"
                className="header-button"
                onClick={() => setSolve(null)}
              >
                ‹ Edit {noun}
              </button>
            ) : scanning ? (
              <button
                type="button"
                className="header-button"
                onClick={() => setScanning(false)}
              >
                ‹ Done
              </button>
            ) : (
              // A link, not a button: it goes to another page, and the
              // browser's Back button comes back here.
              <a className="header-button" href={hashFor('picker')}>
                ‹ Cubes
              </a>
            )}
          </div>
          <h1 tabIndex={-1}>{pageHeading(puzzle)}</h1>
          <div className="header-side header-side-end">
            <InfoButton />
            <SettingsMenu settings={settings} onChange={changeSettings} />
          </div>
        </header>

        {playback ? (
          <SolveCard
            playback={playback}
            onReady={() => dispatchPlayback({ type: 'ready' })}
            onWatchAgain={() => dispatchPlayback({ type: 'jump', step: 0 })}
            onSolveAnother={() => {
              setSolve(null)
              dispatch({ type: 'reset' })
            }}
            map={
              puzzle.shape === 'cube' && (
                <CubeNet
                  state={shownCube}
                  activeFace={nextMove && turnedFace(nextMove)}
                />
              )
            }
          />
        ) : scanning ? (
          <Scanner
            cube={cube}
            orientation={orientation}
            onTurn={setOrientation}
            onPaint={(paints) => {
              dispatch({ type: 'paintCells', paints })
              feel('tap')
            }}
            onDone={() => setScanning(false)}
            letters={settings.letters}
            autoPhoto={settings.autoPhoto}
          />
        ) : (
          <>
            <Palette
              selected={color}
              counts={colorCounts(cube)}
              onSelect={setColor}
              letters={settings.letters}
            />
            {message ? (
              <SolveStatus status={message} onClose={() => setSolve(null)} />
            ) : (
              <p className="hint">
                {puzzle.shape === 'cube'
                  ? 'Pick a colour, then tap squares to paint (tap again to clear). Swipe to turn the cube.'
                  : 'Pick a colour, then tap triangles to paint (tap again to clear). Swipe to turn it; the map shows all four faces.'}
              </p>
            )}
          </>
        )}

        {/* Stays in the same place in both modes, so the 3D view isn't rebuilt. */}
        <main className="cube-stage">
          {puzzle.shape === 'pyraminx' ? (
            <>
              <PyraminxView
                state={shownCube}
                // No painting while scanning: there's no palette to pick a colour from.
                onCellTap={
                  scanning
                    ? undefined
                    : (cell) => {
                        dispatch({ type: 'paint', cell, color })
                        feel('tap')
                      }
                }
                highlight={problemCells ?? scanSide}
                orientation={orientation}
                onOrientationChange={setOrientation}
                disabled={status?.stage === 'solving'}
                held={playback !== null}
                turn={(playback?.turning?.move as PyraminxMove) ?? null}
                turnDurationMs={turnDurationMs(speed)}
                onTurnDone={handleTurnDone}
                hint={nextMove as PyraminxMove | null}
                letters={settings.letters}
              />
              {/* All four faces at once, in the corner the 3D view leaves free. */}
              <div className="pyraminx-map">
                <PyraminxNet
                  state={shownCube}
                  highlight={problemCells ?? scanSide}
                  letters={settings.letters}
                  turn={nextMove as PyraminxMove | null}
                />
              </div>
            </>
          ) : (
            <CubeView
              state={shownCube}
              // No painting while scanning: there's no palette to pick a colour from.
              onCellTap={
                scanning
                  ? undefined
                  : (cell) => {
                      dispatch({ type: 'paint', cell, color })
                      feel('tap')
                    }
              }
              highlight={problemCells ?? scanSide}
              orientation={orientation}
              onOrientationChange={setOrientation}
              disabled={status?.stage === 'solving'}
              held={playback !== null}
              turn={playback?.turning?.move ?? null}
              turnDurationMs={turnDurationMs(speed)}
              onTurnDone={handleTurnDone}
              hint={nextMove}
              letters={settings.letters}
            />
          )}
        </main>

        {playback ? (
          <>
            <PlaybackControls playback={playback} dispatch={dispatchPlayback} />
            <StepList
              playback={playback}
              onJump={(step) => dispatchPlayback({ type: 'jump', step })}
            />
          </>
        ) : scanning ? null : (
          <>
            <nav className="toolbar" aria-label="Editing">
              <button
                type="button"
                onClick={() => dispatch({ type: 'undo' })}
                disabled={history.length === 0}
              >
                Undo
              </button>
              {puzzle.shape === 'cube' && puzzle.hasCenters && (
                <button
                  type="button"
                  title="Paint the six centre squares in the standard colours: white on top, green in front"
                  onClick={() => dispatch({ type: 'fillCenters' })}
                  disabled={centersFilled(cube)}
                >
                  Fill centres
                </button>
              )}
              <button
                type="button"
                onClick={() => dispatch({ type: 'reset' })}
                disabled={cube.every((cell) => cell === null)}
              >
                Reset
              </button>
            </nav>
            <div className="main-actions">
              {canOfferCamera() && (
                <button
                  type="button"
                  className="scan-button"
                  onClick={() => {
                    setSolve(null)
                    setScanning(true)
                  }}
                  disabled={status?.stage === 'solving'}
                >
                  <CameraIcon />
                  Scan
                </button>
              )}
              <button
                type="button"
                className="solve-button"
                onClick={handleSolve}
                disabled={status?.stage === 'solving'}
              >
                {status?.stage === 'solving' ? 'Solving…' : 'Solve'}
              </button>
            </div>
          </>
        )}
      </div>
    </PuzzleContext>
  )
}

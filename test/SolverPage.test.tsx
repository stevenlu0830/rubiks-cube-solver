import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { Quaternion, Vector3 } from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CORNER_CELLS,
  cornerCellsOf,
  EDGES,
  WING_CELLS,
  wingCellsOf,
} from '../src/cube/cubies.ts'
import {
  applyMove,
  applyMoves,
  invertMove,
  invertMoves,
  parseMoves,
  type Move,
} from '../src/cube/moves.ts'
import {
  centerCell,
  COLORS,
  emptyState,
  isSolved,
  solvedState,
  STANDARD_SCHEME,
  type CubeState,
} from '../src/cube/state.ts'
import {
  PUZZLE_2X2,
  PUZZLE_4X4,
  PUZZLE_5X5,
  PYRAMINX,
} from '../src/cube/puzzle.ts'
import { describePyraminxMove } from '../src/pyraminx/moveGuide.ts'
import {
  EDGES as PYRAMINX_EDGES,
  pyraminxCell,
  pyraminxFaceColors,
  solvedPyraminx,
} from '../src/pyraminx/pyraminx.ts'
import { scrambledPyraminx } from './helpers/pyraminx.ts'
import { loadCube, saveCube } from '../src/editor/storage.ts'
import { pauseMs } from '../src/solve/playback.ts'
import { pyraminxAsShown } from '../src/pyraminx/orientation.ts'
import {
  pyraminxFrontCells,
  turnPyraminxBySwipe,
} from '../src/scan/pyraminxSides.ts'
import { toFaceletString, toPyraminxFacelets } from '../src/solver/facelets.ts'
import { solvePyraminx } from '../src/solver/pyraminx.ts'
import type { Solution } from '../src/solver/protocol.ts'
import { SolverError } from '../src/solver/solver.ts'
import { fakeCamera, removeFakeCamera } from './helpers/fakeCamera.ts'
import {
  cubeAsShown,
  frontCells,
  turnBySwipe,
} from '../src/view/orientation.ts'
import { SolverPage } from '../src/SolverPage.tsx'

// The real 3D view needs WebGL, which the test environment doesn't have.
// This stand-in records what the app asked it to draw, highlight and
// animate, and lets tests "tap" a cell or "swipe" the way a finger on the
// real cube would, or say an animated turn has finished.
const view = vi.hoisted(() => ({
  state: [] as CubeState,
  highlight: undefined as readonly number[] | undefined,
  orientation: undefined as Quaternion | undefined,
  held: false,
  turning: null as Move | null,
  hint: null as Move | null,
  letters: false,
  tap: (cell: number): void => void cell,
  swipeTo: (orientation: Quaternion): void => void orientation,
  turnDone: (): void => {},
}))
vi.mock('../src/view/CubeView.tsx', () => ({
  CubeView: (props: {
    state: CubeState
    onCellTap: (cell: number) => void
    highlight?: readonly number[]
    orientation?: Quaternion
    onOrientationChange: (orientation: Quaternion) => void
    held?: boolean
    turn?: Move | null
    onTurnDone?: () => void
    hint?: Move | null
    letters?: boolean
  }) => {
    view.state = props.state
    view.highlight = props.highlight
    view.orientation = props.orientation
    view.held = props.held ?? false
    view.turning = props.turn ?? null
    view.hint = props.hint ?? null
    view.letters = props.letters ?? false
    view.tap = props.onCellTap
    view.swipeTo = props.onOrientationChange
    view.turnDone = props.onTurnDone ?? (() => {})
    return null
  },
}))

// The same for the Pyraminx's 3D view.
const pyraminxView = vi.hoisted(() => ({
  state: [] as CubeState,
  orientation: undefined as Quaternion | undefined,
  highlight: undefined as readonly number[] | undefined,
  held: false,
  disabled: false,
  turning: null as Move | null,
  hint: null as Move | null,
  letters: false,
  tap: (cell: number): void => void cell,
  swipeTo: (orientation: Quaternion): void => void orientation,
  turnDone: (): void => {},
}))
vi.mock('../src/pyraminx/PyraminxView.tsx', () => ({
  PyraminxView: (props: {
    state: CubeState
    onCellTap: (cell: number) => void
    orientation?: Quaternion
    onOrientationChange: (orientation: Quaternion) => void
    highlight?: readonly number[]
    held?: boolean
    disabled?: boolean
    turn?: Move | null
    onTurnDone?: () => void
    hint?: Move | null
    letters?: boolean
  }) => {
    pyraminxView.state = props.state
    pyraminxView.orientation = props.orientation
    pyraminxView.highlight = props.highlight
    pyraminxView.held = props.held ?? false
    pyraminxView.disabled = props.disabled ?? false
    pyraminxView.turning = props.turn ?? null
    pyraminxView.hint = props.hint ?? null
    pyraminxView.letters = props.letters ?? false
    pyraminxView.tap = props.onCellTap
    pyraminxView.swipeTo = props.onOrientationChange
    pyraminxView.turnDone = props.onTurnDone ?? (() => {})
    return null
  },
}))

// The real solver runs in a Web Worker, which the test environment doesn't
// have. This stand-in lets each test decide what the solver answers.
const solver = vi.hoisted(() => ({
  ready: true,
  /** Which cubes' solvers the page asked for (started), in order. */
  started: [] as string[],
  /** Just the moves, or for a 4x4 the moves and their stages. */
  solve: (facelets: string): Promise<Move[] | Solution> => {
    void facelets
    return Promise.resolve([])
  },
}))
vi.mock('../src/solver/solver.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/solver/solver.ts')>()),
  getSolver: (puzzle?: { name: string }) => {
    solver.started.push(puzzle?.name ?? '3x3')
    return {
      isReady: () => solver.ready,
      solve: async (facelets: string): Promise<Solution> => {
        const answer = await solver.solve(facelets)
        return Array.isArray(answer) ? { moves: answer, stages: [] } : answer
      },
    }
  },
}))

/** A promise the test resolves or rejects itself, to look at the app mid-solve. */
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const tap = (cell: number) => act(() => view.tap(cell))
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }))

describe('SolverPage', () => {
  beforeEach(() => {
    localStorage.clear()
    solver.ready = true
    solver.started = []
    solver.solve = () => Promise.resolve(parseMoves('R U'))
  })

  it('says which cube it solves', () => {
    render(<SolverPage />)
    expect(
      screen.getByRole('heading', { name: '3x3 Cube Solver' }),
    ).toBeInTheDocument()
  })

  it('links back to picking a cube while painting', () => {
    render(<SolverPage />)
    expect(screen.getByRole('link', { name: '‹ Cubes' })).toHaveAttribute(
      'href',
      '#/',
    )
  })

  it('starts with a blank cube and nothing to undo or reset', () => {
    render(<SolverPage />)
    expect(view.state).toEqual(emptyState())
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled()
  })

  it('paints a tapped cell in the selected colour and updates its counter', () => {
    render(<SolverPage />)
    tap(7)
    expect(view.state[7]).toBe('white')
    expect(
      screen.getByRole('button', { name: 'white, 1/9' }),
    ).toBeInTheDocument()

    click(/^red,/)
    tap(7)
    expect(view.state[7]).toBe('red')
    expect(
      screen.getByRole('button', { name: 'white, 0/9' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'red, 1/9' })).toBeInTheDocument()
  })

  it('clears a cell tapped again with the same colour', () => {
    render(<SolverPage />)
    tap(7)
    tap(7)
    expect(view.state[7]).toBeNull()
  })

  it('undoes the last change', () => {
    render(<SolverPage />)
    tap(1)
    tap(2)
    click('Undo')
    expect(view.state[1]).toBe('white')
    expect(view.state[2]).toBeNull()
  })

  it('fills the centres, then disables the button', () => {
    render(<SolverPage />)
    click('Fill centres')
    expect(view.state[centerCell('U')]).toBe('white')
    expect(view.state[centerCell('F')]).toBe('green')
    expect(screen.getByRole('button', { name: 'Fill centres' })).toBeDisabled()
  })

  it('resets everything, and Undo brings it back', () => {
    render(<SolverPage />)
    tap(1)
    click('Reset')
    expect(view.state).toEqual(emptyState())
    click('Undo')
    expect(view.state[1]).toBe('white')
  })

  it('keeps the painted cube after a page refresh', () => {
    const { unmount } = render(<SolverPage />)
    tap(4)
    unmount()
    render(<SolverPage />)
    expect(view.state[4]).toBe('white')
  })

  describe('Solve', () => {
    /** Starts the app with this cube already painted, as if saved earlier. */
    const renderWith = (cube: CubeState) => {
      saveCube(cube)
      render(<SolverPage />)
    }

    it('points out every blank square on an unfinished cube', () => {
      render(<SolverPage />)
      click('Solve')
      expect(screen.getByRole('status')).toHaveTextContent(
        '54 squares are still blank',
      )
      expect(view.highlight).toHaveLength(54)
    })

    it('says when the cube is already solved', () => {
      renderWith(solvedState())
      click('Solve')
      expect(screen.getByRole('status')).toHaveTextContent('already solved')
      expect(view.highlight).toBeUndefined()
    })

    const scrambled = applyMoves(solvedState(), parseMoves("R U R' U' F2 D L'"))

    it('solves a correctly painted cube, then says how to hold it', async () => {
      const answer = deferred<Move[]>()
      const asked: string[] = []
      solver.solve = (facelets) => {
        asked.push(facelets)
        return answer.promise
      }
      renderWith(scrambled)
      click('Solve')
      expect(screen.getByRole('status')).toHaveTextContent('Finding a solution')
      expect(screen.getByRole('button', { name: 'Solving…' })).toBeDisabled()
      expect(asked).toEqual([toFaceletString(scrambled)])

      await act(async () => answer.resolve(parseMoves("F2 R U'")))
      expect(screen.getByLabelText('How to hold your cube')).toHaveTextContent(
        'Hold your cube with green facing you and white on top',
      )
      // Solve mode: the cube is held still, and the painting tools are gone.
      expect(view.held).toBe(true)
      expect(view.state).toEqual(scrambled)
      expect(screen.queryByRole('group', { name: 'Paint colour' })).toBeNull()
      expect(
        within(screen.getByRole('list', { name: 'Steps' })).getAllByRole(
          'listitem',
        ),
      ).toHaveLength(3)
    })

    it('uses the way the cube is turned on screen as the holding position', async () => {
      const asked: string[] = []
      solver.solve = (facelets) => {
        asked.push(facelets)
        return Promise.resolve(parseMoves('R U'))
      }
      renderWith(scrambled)
      const turned = turnBySwipe(new Quaternion(), 'left') // red side now in front
      act(() => view.swipeTo(turned))
      expect(view.orientation).toBe(turned) // so the 3D cube turns there
      await act(async () => click('Solve'))
      expect(screen.getByLabelText('How to hold your cube')).toHaveTextContent(
        'Hold your cube with red facing you and white on top',
      )
      // The solver sees the cube as shown: the same as a y turn of the whole cube.
      expect(asked).toEqual([toFaceletString(applyMove(scrambled, 'y'))])
    })

    it('says when the solver is still getting ready', () => {
      solver.ready = false
      solver.solve = () => new Promise(() => {})
      renderWith(scrambled)
      click('Solve')
      expect(screen.getByRole('status')).toHaveTextContent(
        'Getting the solver ready',
      )
    })

    it('explains when the solver fails', async () => {
      solver.solve = () =>
        Promise.reject(new SolverError('timeout', 'The solver took too long.'))
      renderWith(scrambled)
      await act(async () => click('Solve'))
      expect(screen.getByRole('status')).toHaveTextContent(
        'The solver took too long. Please try again.',
      )
    })

    it('drops an answer that arrives after the cube was edited', async () => {
      const answer = deferred<Move[]>()
      solver.solve = () => answer.promise
      renderWith(scrambled)
      click('Solve')
      tap(0)
      await act(async () => answer.resolve(parseMoves('R U')))
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    })

    it('explains a twisted corner and highlights the corners', () => {
      const cube = [...solvedState()]
      const [up, right, front] = CORNER_CELLS[0] // white, red, green
      cube[up] = 'green'
      cube[right] = 'white'
      cube[front] = 'red'
      renderWith(cube)
      click('Solve')
      expect(screen.getByRole('status')).toHaveTextContent(
        'A corner is twisted',
      )
      expect(view.highlight).toHaveLength(24)
    })

    it('hides the message and highlight as soon as the cube is edited', () => {
      render(<SolverPage />)
      click('Solve')
      tap(0)
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
      expect(view.highlight).toBeUndefined()
    })

    it('can be dismissed', () => {
      render(<SolverPage />)
      click('Solve')
      click('Dismiss')
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
      expect(view.highlight).toBeUndefined()
    })
  })

  describe('solve mode', () => {
    const scramble = parseMoves("R U R' U' F2 D L'")
    const scrambled = applyMoves(solvedState(), scramble)
    const solution = invertMoves(scramble) // 7 moves that undo the scramble

    async function openSolveMode() {
      solver.solve = () => Promise.resolve(solution)
      saveCube(scrambled)
      render(<SolverPage />)
      await act(async () => click('Solve'))
    }
    const finishTurn = () => act(() => view.turnDone())
    const stepButtons = () =>
      within(screen.getByRole('list', { name: 'Steps' })).getAllByRole('button')

    it('waits for "I\'m ready" before showing any step', async () => {
      await openSolveMode()
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
      expect(view.hint).toBeNull()
      click("I'm ready")
      expect(screen.getByText('Step 1 of 7')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled()
      expect(view.hint).toBe(solution[0]) // the arrow for the first move
    })

    it('animates Next and Back, updating the cube when each turn ends', async () => {
      await openSolveMode()
      click("I'm ready")
      click('Next')
      expect(view.turning).toBe(solution[0])
      expect(view.state).toEqual(scrambled) // not yet: the turn is animating
      finishTurn()
      expect(view.turning).toBeNull()
      expect(view.state).toEqual(applyMove(scrambled, solution[0]))
      expect(screen.getByText('Step 2 of 7')).toBeInTheDocument()
      expect(stepButtons()[1]).toHaveAttribute('aria-current', 'step')

      click('Back')
      expect(view.turning).toBe(invertMove(solution[0]))
      finishTurn()
      expect(view.state).toEqual(scrambled)
      expect(screen.getByText('Step 1 of 7')).toBeInTheDocument()
    })

    it('steps through the whole solution and shows Solved 🎉', async () => {
      await openSolveMode()
      click("I'm ready")
      for (let i = 0; i < solution.length; i++) {
        click('Next')
        finishTurn()
      }
      expect(
        screen.getByRole('heading', { name: 'Solved 🎉' }),
      ).toBeInTheDocument()
      expect(isSolved(view.state)).toBe(true)
      expect(view.hint).toBeNull()
      expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    })

    it('can go back from the Solved screen', async () => {
      await openSolveMode()
      click("I'm ready")
      fireEvent.click(stepButtons()[solution.length - 1])
      click('Next')
      finishTurn()
      click('Back')
      expect(view.turning).toBe(invertMove(solution.at(-1)!))
      expect(screen.getByText('Step 7 of 7')).toBeInTheDocument()
      finishTurn()
      expect(screen.getByText('Step 7 of 7')).toBeInTheDocument()
      expect(view.state).toEqual(applyMoves(scrambled, solution.slice(0, 6)))
    })

    it('plays the whole solution by itself with Play', async () => {
      vi.useFakeTimers()
      try {
        await openSolveMode()
        click("I'm ready")
        click('Play')
        for (let i = 0; i < solution.length; i++) {
          expect(view.turning).toBe(solution[i])
          finishTurn()
          act(() => vi.advanceTimersByTime(pauseMs(1)))
        }
        expect(
          screen.getByRole('heading', { name: 'Solved 🎉' }),
        ).toBeInTheDocument()
        expect(isSolved(view.state)).toBe(true)
      } finally {
        vi.useRealTimers()
      }
    })

    it('jumps straight to a tapped step', async () => {
      await openSolveMode()
      click("I'm ready")
      fireEvent.click(stepButtons()[3])
      expect(view.turning).toBeNull()
      expect(view.state).toEqual(applyMoves(scrambled, solution.slice(0, 3)))
      expect(screen.getByText('Step 4 of 7')).toBeInTheDocument()
    })

    it('goes back to painting the same cube with Edit cube', async () => {
      await openSolveMode()
      click("I'm ready")
      click('Next')
      finishTurn()
      // One way back at a time: to painting first, then to the cubes.
      expect(screen.queryByRole('link', { name: '‹ Cubes' })).toBeNull()
      click('‹ Edit cube')
      expect(screen.getByRole('link', { name: '‹ Cubes' })).toBeInTheDocument()
      expect(view.held).toBe(false)
      expect(view.state).toEqual(scrambled)
      expect(
        screen.getByRole('group', { name: 'Paint colour' }),
      ).toBeInTheDocument()
    })

    it('starts a blank cube with Solve another cube, which Undo can bring back', async () => {
      await openSolveMode()
      click("I'm ready")
      fireEvent.click(stepButtons()[solution.length - 1])
      click('Next')
      finishTurn()
      click('Solve another cube')
      expect(view.state).toEqual(emptyState())
      click('Undo')
      expect(view.state).toEqual(scrambled)
    })
  })

  describe('scanning', () => {
    // The scanner's live look through the camera runs on a timer, left still here.
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    })
    afterEach(() => {
      vi.useRealTimers()
      removeFakeCamera()
    })

    const scanner = () =>
      screen.queryByRole('region', { name: 'Scan your cube' })

    it('has no Scan button where the browser cannot use a camera', () => {
      render(<SolverPage />)
      expect(screen.queryByRole('button', { name: 'Scan' })).toBeNull()
    })

    it('shows the camera instead of the painting tools, until Done', async () => {
      const camera = fakeCamera()
      render(<SolverPage />)
      click('Solve') // a message about blank squares, with them highlighted
      await act(async () => click('Scan'))

      expect(scanner()).toBeInTheDocument()
      expect(camera.getUserMedia).toHaveBeenCalled()
      expect(screen.queryByRole('group', { name: 'Paint colour' })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Solve' })).toBeNull()
      expect(view.tap).toBeUndefined() // tapping the cube doesn't paint
      expect(screen.queryByRole('link', { name: '‹ Cubes' })).toBeNull()

      click('‹ Done')
      expect(screen.getByRole('link', { name: '‹ Cubes' })).toBeInTheDocument()
      expect(scanner()).toBeNull()
      expect(view.highlight).toBeUndefined()
      expect(camera.opened[0].track.stop).toHaveBeenCalled()
      expect(
        screen.getByRole('group', { name: 'Paint colour' }),
      ).toBeInTheDocument()
      tap(0)
      expect(view.state[0]).toBe('white')
    })

    it('outlines the side facing you, and follows it as the cube turns', async () => {
      fakeCamera()
      render(<SolverPage />)
      await act(async () => click('Scan'))
      expect(view.highlight).toEqual(frontCells(new Quaternion()))

      const turned = turnBySwipe(new Quaternion(), 'down') // top side now in front
      act(() => view.swipeTo(turned))
      expect(view.orientation).toBe(turned)
      expect(view.highlight).toEqual(frontCells(turned))
      expect(view.highlight).toContain(centerCell('U'))
    })

    it('reads all six sides with the camera, ready to solve', async () => {
      const camera = fakeCamera()
      const asked: string[] = []
      solver.solve = (facelets) => {
        asked.push(facelets)
        return Promise.resolve(parseMoves('R U'))
      }
      const scrambled = applyMoves(solvedState(), parseMoves("R U2 F' L D B2"))
      render(<SolverPage />)
      await act(async () => click('Scan'))
      for (let side = 0; side < 6; side++) {
        // The real cube, turned the way the 3D cube shows, in front of the camera.
        camera.show(
          frontCells(view.orientation!).map((cell) => scrambled[cell]!),
        )
        click('Take photo')
        click(side < 5 ? 'Next side ›' : 'Done')
      }

      expect(scanner()).toBeNull()
      expect(view.state).toEqual(scrambled)
      await act(async () => click('Solve'))
      expect(asked).toEqual([
        toFaceletString(cubeAsShown(scrambled, view.orientation!)),
      ])
      expect(screen.getByLabelText('How to hold your cube')).toBeInTheDocument()
    })

    it('takes each photo back with a single Undo', async () => {
      const camera = fakeCamera()
      render(<SolverPage />)
      await act(async () => click('Scan'))
      camera.show(Array(9).fill('blue'))
      click('Take photo')
      click('‹ Done')
      expect(view.state.filter((cell) => cell === 'blue')).toHaveLength(9)
      click('Undo')
      expect(view.state).toEqual(emptyState())
    })

    it("can't start while solving", () => {
      fakeCamera()
      solver.solve = () => new Promise(() => {}) // never answers
      saveCube(applyMoves(solvedState(), parseMoves('R U')))
      render(<SolverPage />)
      click('Solve')
      expect(screen.getByRole('button', { name: 'Scan' })).toBeDisabled()
    })
  })

  describe('settings', () => {
    // The test browser can't open popovers, so the switches stay hidden here
    // (the end-to-end tests open the menu for real): reach in regardless.
    const toggle = (name: RegExp) =>
      fireEvent.click(screen.getByRole('checkbox', { name, hidden: true }))

    /** Pretends to be a phone that can vibrate, recording each buzz. */
    function vibrations() {
      const vibrate = vi.fn<(pattern: VibratePattern) => boolean>(() => true)
      Object.defineProperty(navigator, 'vibrate', {
        value: vibrate,
        configurable: true,
      })
      return vibrate
    }
    afterEach(() => {
      // @ts-expect-error: removing the stand-in added by vibrations()
      delete navigator.vibrate
    })

    it('writes colour letters on the cube and palette, and remembers that', () => {
      const { unmount } = render(<SolverPage />)
      expect(view.letters).toBe(false)
      expect(
        screen.getByRole('checkbox', {
          name: /^Letters on stickers/,
          hidden: true,
        }),
      ).toHaveAccessibleName(
        'Letters on stickers W, Y, G, B, R, O: for telling colours apart',
      )
      toggle(/^Letters on stickers/)
      expect(view.letters).toBe(true)
      expect(screen.getByRole('button', { name: /^green,/ })).toHaveTextContent(
        /^G/,
      )
      unmount()
      render(<SolverPage />)
      expect(view.letters).toBe(true)
      expect(
        screen.getByRole('checkbox', {
          name: /^Letters on stickers/,
          hidden: true,
        }),
      ).toBeChecked()
    })

    it('has no vibration switch where the phone cannot vibrate', () => {
      render(<SolverPage />)
      expect(
        screen.queryByRole('checkbox', { name: /^Vibration/, hidden: true }),
      ).not.toBeInTheDocument()
    })

    it('buzzes on a paint tap and on a problem, until turned off', () => {
      const vibrate = vibrations()
      render(<SolverPage />)
      tap(0)
      expect(vibrate).toHaveBeenLastCalledWith(10)
      click('Solve') // 53 blank squares
      expect(vibrate).toHaveBeenLastCalledWith([40, 60, 40])
      toggle(/^Vibration/)
      tap(1)
      click('Solve')
      expect(vibrate).toHaveBeenCalledTimes(2)
    })

    it('buzzes when the last move is done', async () => {
      const vibrate = vibrations()
      solver.solve = () => Promise.resolve(parseMoves("R U'"))
      saveCube(applyMoves(solvedState(), parseMoves("U R'")))
      render(<SolverPage />)
      await act(async () => click('Solve'))
      click("I'm ready")
      click('Next')
      act(() => view.turnDone())
      expect(vibrate).not.toHaveBeenCalled()
      click('Next')
      act(() => view.turnDone())
      expect(vibrate).toHaveBeenCalledWith([30, 50, 30, 50, 90])
    })
  })

  describe('a 2x2', () => {
    afterEach(() => removeFakeCamera())

    it('says which cube it is for, with a blank 2x2 of 24 squares', () => {
      render(<SolverPage cube="2x2" />)
      expect(
        screen.getByRole('heading', { name: '2x2 Cube Solver' }),
      ).toBeInTheDocument()
      expect(view.state).toEqual(emptyState(PUZZLE_2X2))
    })

    it('paints squares, counting each colour out of 4', () => {
      render(<SolverPage cube="2x2" />)
      expect(
        screen.getByRole('button', { name: 'white, 0/4' }),
      ).toBeInTheDocument()
      tap(0)
      tap(23)
      expect(view.state[0]).toBe('white')
      expect(view.state[23]).toBe('white')
      expect(
        screen.getByRole('button', { name: 'white, 2/4' }),
      ).toBeInTheDocument()
    })

    it('has Undo and Reset, but no Fill centres: a 2x2 has none', () => {
      render(<SolverPage cube="2x2" />)
      tap(3)
      click('Undo')
      expect(view.state[3]).toBeNull()
      tap(3)
      click('Reset')
      expect(view.state).toEqual(emptyState(PUZZLE_2X2))
      expect(screen.queryByRole('button', { name: 'Fill centres' })).toBeNull()
    })

    it('reads all six sides with the camera, outlining the 4 squares facing you, ready to solve', async () => {
      const camera = fakeCamera()
      const asked: string[] = []
      solver.solve = (facelets) => {
        asked.push(facelets)
        return Promise.resolve(parseMoves('R U'))
      }
      const scrambled = applyMoves(
        solvedState(STANDARD_SCHEME, PUZZLE_2X2),
        parseMoves("R U2 F' L D B2"),
      )
      render(<SolverPage cube="2x2" />)
      await act(async () => click('Scan'))
      expect(view.highlight).toEqual(frontCells(new Quaternion(), PUZZLE_2X2))
      for (let side = 0; side < 6; side++) {
        // The real cube, turned the way the 3D cube shows, in front of the camera.
        camera.show(
          frontCells(view.orientation!, PUZZLE_2X2).map(
            (cell) => scrambled[cell]!,
          ),
        )
        click('Take photo')
        click(side < 5 ? 'Next side ›' : 'Done')
      }

      expect(
        screen.queryByRole('region', { name: 'Scan your cube' }),
      ).toBeNull()
      expect(view.state).toEqual(scrambled)
      await act(async () => click('Solve'))
      expect(asked).toEqual([
        toFaceletString(cubeAsShown(scrambled, view.orientation!)),
      ])
      expect(screen.getByLabelText('How to hold your cube')).toBeInTheDocument()
    })

    describe('Solve', () => {
      const SOLVED_2X2 = solvedState(STANDARD_SCHEME, PUZZLE_2X2)
      const renderWith = (cube: CubeState) => {
        saveCube(cube)
        render(<SolverPage cube="2x2" />)
      }

      it('asks for all 24 squares, pointing out the blank ones', () => {
        render(<SolverPage cube="2x2" />)
        click('Solve')
        expect(screen.getByRole('status')).toHaveTextContent(
          '24 squares are still blank. Paint all 24 to match your cube.',
        )
        expect(view.highlight).toHaveLength(24)
      })

      it('says when the 2x2 is already solved', () => {
        renderWith(SOLVED_2X2)
        click('Solve')
        expect(screen.getByRole('status')).toHaveTextContent('already solved')
      })

      it('points at a twisted corner, without asking the solver', () => {
        solver.solve = vi.fn(() => Promise.resolve([]))
        const cube = [...SOLVED_2X2]
        const [up, right, front] = cornerCellsOf(PUZZLE_2X2)[0] // white, red, green
        ;[cube[up], cube[right], cube[front]] = ['green', 'white', 'red']
        renderWith(cube)
        click('Solve')
        expect(screen.getByRole('status')).toHaveTextContent(
          'A corner is twisted',
        )
        expect(view.highlight).toHaveLength(24)
        expect(solver.solve).not.toHaveBeenCalled()
      })

      it('sends the cube as seen to the solver, then says to hold it by the corner that never moves', async () => {
        // The scramble leaves the bottom left corner at the front alone: yellow
        // underneath, orange on the left, green in front.
        const cube = applyMoves(SOLVED_2X2, parseMoves("R U2 R' U"))
        const answer = deferred<Move[]>()
        solver.solve = vi.fn(() => answer.promise)
        renderWith(cube)
        // Turned to show the right side in front: the solver gets the cube as seen.
        const turned = turnBySwipe(new Quaternion(), 'left')
        act(() => view.swipeTo(turned))

        click('Solve')
        expect(screen.getByRole('status')).toHaveTextContent(
          'Finding a solution',
        )
        const shown = cubeAsShown(cube, turned)
        expect(solver.solve).toHaveBeenCalledWith(toFaceletString(shown))
        expect(vi.mocked(solver.solve).mock.calls[0][0]).toHaveLength(24)

        await act(async () => answer.resolve(parseMoves("F U2 R'")))
        // Seen from the right, that corner is at the back, bottom left: green
        // is now on its left, and orange at the back.
        expect(
          screen.getByLabelText('How to hold your cube'),
        ).toHaveTextContent(
          'Hold your cube so the corner at the back, bottom left has yellow underneath, green on the left and orange at the back.',
        )
        expect(view.held).toBe(true)
        expect(view.state).toEqual(shown)
      })

      it('steps through the solution with arrows and the map, to Solved, then starts another', async () => {
        const scramble = parseMoves("R U2 F' R")
        const solution = invertMoves(scramble)
        solver.solve = () => Promise.resolve(solution)
        renderWith(applyMoves(SOLVED_2X2, scramble))
        await act(async () => click('Solve'))
        click("I'm ready")
        expect(screen.getByText('Step 1 of 4')).toBeInTheDocument()
        expect(view.hint).toBe(solution[0]) // the arrow on the 3D cube
        const map = screen.getByRole('img', { name: 'Map of all six faces' })
        expect(map.querySelectorAll('span')).toHaveLength(24)

        for (const move of solution) {
          click('Next')
          expect(view.turning).toBe(move)
          act(() => view.turnDone())
        }
        expect(
          screen.getByRole('heading', { name: 'Solved 🎉' }),
        ).toBeInTheDocument()
        expect(isSolved(view.state)).toBe(true)

        click('Solve another cube')
        expect(view.state).toEqual(emptyState(PUZZLE_2X2))
      })

      it('says so when one move solves it', async () => {
        solver.solve = () => Promise.resolve(parseMoves("U'"))
        renderWith(applyMoves(SOLVED_2X2, parseMoves('U')))
        await act(async () => click('Solve'))
        click("I'm ready")
        expect(screen.getByText('Step 1 of 1')).toBeInTheDocument()
        click('Next')
        act(() => view.turnDone())
        expect(
          screen.getByText("That's the only move: your cube is solved."),
        ).toBeInTheDocument()
      })

      it('says so if the solver fails', async () => {
        solver.solve = () =>
          Promise.reject(new SolverError('timeout', 'too slow'))
        renderWith(applyMoves(SOLVED_2X2, parseMoves('R U')))
        await act(async () => click('Solve'))
        expect(screen.getByRole('status')).toHaveTextContent(
          'The solver took too long',
        )
      })
    })

    it('keeps the painted 2x2 after a page refresh, apart from the 3x3', () => {
      const { unmount } = render(<SolverPage cube="2x2" />)
      tap(5)
      unmount()
      expect(loadCube(localStorage, PUZZLE_2X2)?.[5]).toBe('white')
      expect(loadCube()).toBeNull()

      render(<SolverPage cube="2x2" />)
      expect(view.state[5]).toBe('white')
    })

    it('opens a 2x2 saved earlier', () => {
      const saved = [...emptyState(PUZZLE_2X2)]
      saved[10] = 'green'
      saveCube(saved)
      render(<SolverPage cube="2x2" />)
      expect(view.state).toEqual(saved)
      expect(
        screen.getByRole('button', { name: 'green, 1/4' }),
      ).toBeInTheDocument()
    })
  })

  describe('a 4x4', () => {
    afterEach(() => removeFakeCamera())

    it('says which cube it is for, with a blank 4x4 of 96 squares', () => {
      render(<SolverPage cube="4x4" />)
      expect(
        screen.getByRole('heading', { name: '4x4 Cube Solver' }),
      ).toBeInTheDocument()
      expect(view.state).toEqual(emptyState(PUZZLE_4X4))
    })

    it('paints squares, counting each colour out of 16', () => {
      render(<SolverPage cube="4x4" />)
      expect(
        screen.getByRole('button', { name: 'white, 0/16' }),
      ).toBeInTheDocument()
      tap(0)
      tap(95)
      expect(view.state[0]).toBe('white')
      expect(view.state[95]).toBe('white')
      expect(
        screen.getByRole('button', { name: 'white, 2/16' }),
      ).toBeInTheDocument()
    })

    it('turns round with a swipe', () => {
      render(<SolverPage cube="4x4" />)
      const turned = turnBySwipe(new Quaternion(), 'left')
      act(() => view.swipeTo(turned))
      expect(view.orientation).toEqual(turned)
    })

    it('has Undo and Reset, but no Fill centres: its centre squares move', () => {
      render(<SolverPage cube="4x4" />)
      tap(40)
      click('Undo')
      expect(view.state[40]).toBeNull()
      tap(40)
      click('Reset')
      expect(view.state).toEqual(emptyState(PUZZLE_4X4))
      expect(screen.queryByRole('button', { name: 'Fill centres' })).toBeNull()
    })

    it("starts its own solver's setup straight away", () => {
      render(<SolverPage cube="4x4" />)
      expect(screen.getByRole('button', { name: 'Solve' })).toBeEnabled()
      expect(solver.started).toEqual(['4x4'])
    })

    it('reads all six sides with the camera, outlining the 16 squares facing you, ready to solve', async () => {
      const camera = fakeCamera()
      const asked: string[] = []
      solver.solve = (facelets) => {
        asked.push(facelets)
        return Promise.resolve({
          moves: parseMoves('R U'),
          stages: [{ name: 'finish', start: 0 }],
        })
      }
      const scrambled = applyMoves(
        solvedState(STANDARD_SCHEME, PUZZLE_4X4),
        parseMoves("R U2 Rw' u F' r2 B"),
      )
      render(<SolverPage cube="4x4" />)
      await act(async () => click('Scan'))
      expect(view.highlight).toEqual(frontCells(new Quaternion(), PUZZLE_4X4))
      for (let side = 0; side < 6; side++) {
        // The real cube, turned the way the 3D cube shows, in front of the camera.
        camera.show(
          frontCells(view.orientation!, PUZZLE_4X4).map(
            (cell) => scrambled[cell]!,
          ),
        )
        click('Take photo')
        click(side < 5 ? 'Next side ›' : 'Done')
      }

      expect(
        screen.queryByRole('region', { name: 'Scan your cube' }),
      ).toBeNull()
      expect(view.state).toEqual(scrambled)
      for (const color of COLORS) {
        expect(
          screen.getByRole('button', { name: `${color}, 16/16` }),
        ).toBeInTheDocument()
      }
      await act(async () => click('Solve'))
      expect(asked).toEqual([
        toFaceletString(cubeAsShown(scrambled, view.orientation!)),
      ])
      expect(screen.getByLabelText('How to hold your cube')).toBeInTheDocument()
    })

    describe('Solve', () => {
      const SOLVED_4X4 = solvedState(STANDARD_SCHEME, PUZZLE_4X4)
      const renderWith = (cube: CubeState) => {
        saveCube(cube)
        render(<SolverPage cube="4x4" />)
      }

      it('asks for all 96 squares, pointing out the blank ones', () => {
        render(<SolverPage cube="4x4" />)
        click('Solve')
        expect(screen.getByRole('status')).toHaveTextContent(
          '96 squares are still blank. Paint all 96 to match your cube.',
        )
        expect(view.highlight).toHaveLength(96)
      })

      it('says when the 4x4 is already solved', () => {
        renderWith(SOLVED_4X4)
        click('Solve')
        expect(screen.getByRole('status')).toHaveTextContent('already solved')
      })

      it('points at an edge piece painted the wrong way round, without asking the solver', () => {
        solver.solve = vi.fn(() => Promise.resolve([]))
        const cube = [...SOLVED_4X4]
        const [first, second] = WING_CELLS[2 * EDGES.indexOf('UF')]
        ;[cube[first], cube[second]] = [cube[second], cube[first]]
        renderWith(cube)
        click('Solve')
        expect(screen.getByRole('status')).toHaveTextContent(
          'There are two of the same white–green edge piece.',
        )
        expect(view.highlight).toHaveLength(4)
        expect(solver.solve).not.toHaveBeenCalled()
      })

      it('sends the cube as seen to the solver, then says to hold it so it looks just like the screen', async () => {
        const cube = applyMoves(SOLVED_4X4, parseMoves("r U Rw' F"))
        const answer = deferred<Solution>()
        solver.solve = vi.fn(() => answer.promise)
        renderWith(cube)
        const turned = turnBySwipe(new Quaternion(), 'up')
        act(() => view.swipeTo(turned))

        click('Solve')
        expect(screen.getByRole('status')).toHaveTextContent(
          'Finding a solution',
        )
        const shown = cubeAsShown(cube, turned)
        expect(solver.solve).toHaveBeenCalledWith(toFaceletString(shown))
        expect(vi.mocked(solver.solve).mock.calls[0][0]).toHaveLength(96)

        await act(async () =>
          answer.resolve({
            moves: parseMoves("r' u R2 F' U"),
            stages: [
              { name: 'centres', start: 0 },
              { name: 'finish', start: 2 },
            ],
          }),
        )
        const hold = screen.getByLabelText('How to hold your cube')
        expect(hold).toHaveTextContent(
          'Hold your cube so its top, front and right look just like the one on screen.',
        )
        expect(hold).toHaveTextContent("don't turn the whole cube")
        expect(hold).toHaveTextContent(
          'The 5 moves come in 2 stages, and Play stops after each for you to check your cube.',
        )
        expect(view.held).toBe(true)
        expect(view.state).toEqual(shown)
      })

      it('plays the solution stage by stage, stopping at a checkpoint after each, to Solved', async () => {
        // u' solves the centres; F' then solves the rest.
        const cube = applyMoves(SOLVED_4X4, parseMoves('F u'))
        solver.solve = () =>
          Promise.resolve({
            moves: parseMoves("u' F'"),
            stages: [
              { name: 'centres', start: 0 },
              { name: 'finish', start: 1 },
            ],
          })
        renderWith(cube)
        await act(async () => click('Solve'))
        click("I'm ready")

        expect(screen.getByText('Step 1 of 2 · Centres')).toBeInTheDocument()
        expect(
          screen.getByText(
            'Turn only the second layer from the top anticlockwise (front stickers move right)',
            { selector: '.solve-card *' },
          ),
        ).toBeInTheDocument()
        expect(view.hint).toBe("u'") // the arrow on the 3D cube
        const map = screen.getByRole('img', { name: 'Map of all six faces' })
        expect(map.querySelectorAll('span')).toHaveLength(96)
        expect(map.querySelector('[data-active]')).toBeNull() // no face turns

        // The steps, under a heading for each stage, numbered right through.
        const steps = screen.getByRole('list', { name: 'Steps' })
        expect(
          within(steps)
            .getAllByRole('heading')
            .map((heading) => heading.textContent),
        ).toEqual(['Centres', 'Finish like a 3x3'])
        expect(
          within(
            within(steps).getByRole('list', { name: 'Finish like a 3x3' }),
          ).getByRole('button'),
        ).toHaveTextContent(/^2F'/)

        // Play stops at the end of the centres, for a check.
        click('Play')
        expect(view.turning).toBe("u'")
        act(() => view.turnDone())
        expect(screen.getByRole('button', { name: 'Play' })).toBeEnabled()
        const card = screen.getByText(/^Centres done\./).closest('p')!
        expect(card).toHaveTextContent(
          "Centres done. Each centre should now be one colour: white on top, green in front. They won't move from here.",
        )
        expect(
          screen.getByText(/If yours doesn't match, tap ‹ Edit cube/),
        ).toBeInTheDocument()
        expect(
          screen.getByText('Step 2 of 2 · Finish like a 3x3'),
        ).toBeInTheDocument()
        expect(map.querySelector('[data-active]')).not.toBeNull() // F turns

        click('Play')
        expect(view.turning).toBe("F'")
        expect(screen.queryByText(/^Centres done\./)).toBeNull()
        act(() => view.turnDone())
        expect(
          screen.getByRole('heading', { name: 'Solved 🎉' }),
        ).toBeInTheDocument()
        expect(isSolved(view.state)).toBe(true)
      })

      it('says so when one move solves it', async () => {
        solver.solve = () =>
          Promise.resolve({
            moves: parseMoves("R'"),
            stages: [{ name: 'finish', start: 0 }],
          })
        renderWith(applyMoves(SOLVED_4X4, parseMoves('R')))
        await act(async () => click('Solve'))
        click("I'm ready")
        expect(
          screen.getByText('Step 1 of 1 · Finish like a 3x3'),
        ).toBeInTheDocument()
        click('Next')
        act(() => view.turnDone())
        expect(
          screen.getByText("That's the only move: your cube is solved."),
        ).toBeInTheDocument()
      })

      it('says so if the solver fails', async () => {
        solver.solve = () =>
          Promise.reject(new SolverError('failed', 'no luck'))
        renderWith(applyMoves(SOLVED_4X4, parseMoves('r U')))
        await act(async () => click('Solve'))
        expect(screen.getByRole('status')).toHaveTextContent(
          "The solver couldn't solve this cube.",
        )
      })
    })

    it('keeps the painted 4x4 after a page refresh, apart from the other cubes', () => {
      const { unmount } = render(<SolverPage cube="4x4" />)
      tap(77)
      unmount()
      expect(loadCube(localStorage, PUZZLE_4X4)?.[77]).toBe('white')
      expect(loadCube()).toBeNull()
      expect(loadCube(localStorage, PUZZLE_2X2)).toBeNull()

      render(<SolverPage cube="4x4" />)
      expect(view.state[77]).toBe('white')
    })

    it('opens a 4x4 saved earlier', () => {
      const saved = [...emptyState(PUZZLE_4X4)]
      saved[60] = 'green'
      saveCube(saved)
      render(<SolverPage cube="4x4" />)
      expect(view.state).toEqual(saved)
      expect(
        screen.getByRole('button', { name: 'green, 1/16' }),
      ).toBeInTheDocument()
    })
  })

  describe('a 5x5', () => {
    afterEach(() => removeFakeCamera())

    it('says which cube it is for, with a blank 5x5 of 150 squares', () => {
      render(<SolverPage cube="5x5" />)
      expect(
        screen.getByRole('heading', { name: '5x5 Cube Solver' }),
      ).toBeInTheDocument()
      expect(view.state).toEqual(emptyState(PUZZLE_5X5))
    })

    it('paints squares, counting each colour out of 25', () => {
      render(<SolverPage cube="5x5" />)
      expect(
        screen.getByRole('button', { name: 'white, 0/25' }),
      ).toBeInTheDocument()
      tap(0)
      tap(149)
      expect(view.state[0]).toBe('white')
      expect(view.state[149]).toBe('white')
      expect(
        screen.getByRole('button', { name: 'white, 2/25' }),
      ).toBeInTheDocument()
    })

    it('turns round with a swipe', () => {
      render(<SolverPage cube="5x5" />)
      const turned = turnBySwipe(new Quaternion(), 'left')
      act(() => view.swipeTo(turned))
      expect(view.orientation).toEqual(turned)
    })

    it('fills its six fixed centres, the middle square of each face, then disables the button', () => {
      render(<SolverPage cube="5x5" />)
      click('Fill centres')
      expect(view.state[centerCell('U', PUZZLE_5X5)]).toBe('white')
      expect(view.state[centerCell('F', PUZZLE_5X5)]).toBe('green')
      expect(view.state.filter((cell) => cell !== null)).toHaveLength(6)
      expect(
        screen.getByRole('button', { name: 'Fill centres' }),
      ).toBeDisabled()
      expect(
        screen.getByRole('button', { name: 'white, 1/25' }),
      ).toBeInTheDocument()
    })

    it('has Undo and Reset', () => {
      render(<SolverPage cube="5x5" />)
      tap(70)
      click('Undo')
      expect(view.state[70]).toBeNull()
      tap(70)
      click('Reset')
      expect(view.state).toEqual(emptyState(PUZZLE_5X5))
    })

    it("has Scan, and Solve, which starts the 5x5's own solver", () => {
      fakeCamera()
      render(<SolverPage cube="5x5" />)
      expect(screen.getByRole('button', { name: 'Scan' })).toBeEnabled()
      expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Solve' })).toBeEnabled()
      expect(solver.started).toEqual(['5x5'])
    })

    it('reads all six sides with the camera, outlining the 25 squares facing you, ready to solve', async () => {
      const camera = fakeCamera()
      const asked: string[] = []
      solver.solve = (facelets) => {
        asked.push(facelets)
        return Promise.resolve({
          moves: parseMoves('R U'),
          stages: [{ name: 'finish', start: 0 }],
        })
      }
      const scrambled = applyMoves(
        solvedState(STANDARD_SCHEME, PUZZLE_5X5),
        parseMoves("R U2 Rw' u F' r2 B Dw l"),
      )
      render(<SolverPage cube="5x5" />)
      await act(async () => click('Scan'))
      expect(view.highlight).toEqual(frontCells(new Quaternion(), PUZZLE_5X5))
      for (let side = 0; side < 6; side++) {
        // The real cube, turned the way the 3D cube shows, in front of the camera.
        camera.show(
          frontCells(view.orientation!, PUZZLE_5X5).map(
            (cell) => scrambled[cell]!,
          ),
        )
        click('Take photo')
        click(side < 5 ? 'Next side ›' : 'Done')
      }

      expect(
        screen.queryByRole('region', { name: 'Scan your cube' }),
      ).toBeNull()
      expect(view.state).toEqual(scrambled)
      for (const color of COLORS) {
        expect(
          screen.getByRole('button', { name: `${color}, 25/25` }),
        ).toBeInTheDocument()
      }
      await act(async () => click('Solve'))
      expect(asked).toEqual([
        toFaceletString(cubeAsShown(scrambled, view.orientation!)),
      ])
      expect(screen.getByLabelText('How to hold your cube')).toBeInTheDocument()
    })

    describe('Solve', () => {
      const SOLVED_5X5 = solvedState(STANDARD_SCHEME, PUZZLE_5X5)
      const renderWith = (cube: CubeState) => {
        saveCube(cube)
        render(<SolverPage cube="5x5" />)
      }
      /** The cube that `solution` solves. */
      const solvedBy = (solution: string) =>
        applyMoves(SOLVED_5X5, invertMoves(parseMoves(solution)))

      it('asks for all 150 squares, pointing out the blank ones', () => {
        render(<SolverPage cube="5x5" />)
        click('Solve')
        expect(screen.getByRole('status')).toHaveTextContent(
          '150 squares are still blank. Paint all 150 to match your cube.',
        )
        expect(view.highlight).toHaveLength(150)
      })

      it('says when the 5x5 is already solved', () => {
        renderWith(SOLVED_5X5)
        click('Solve')
        expect(screen.getByRole('status')).toHaveTextContent(
          'This cube is already solved!',
        )
      })

      it('says what is wrong with a painting mistake, and outlines the squares to check, without asking the solver', () => {
        solver.solve = vi.fn(() => Promise.resolve([]))
        // An outer edge piece of the top-front edge painted the wrong way round.
        const UF = 2 * EDGES.indexOf('UF')
        const [first, second] = wingCellsOf(PUZZLE_5X5)[UF]
        const cube = [...SOLVED_5X5]
        cube[first] = SOLVED_5X5[second]
        cube[second] = SOLVED_5X5[first]
        renderWith(cube)
        click('Solve')
        expect(screen.getByRole('status')).toHaveTextContent(
          "There are two of the same white–green outer edge piece. A 5x5's two white–green outer edge pieces are mirror images",
        )
        expect(screen.getByRole('status')).toHaveTextContent('outlined in pink')
        expect(view.highlight).toEqual(
          expect.arrayContaining([
            ...wingCellsOf(PUZZLE_5X5)[UF],
            ...wingCellsOf(PUZZLE_5X5)[UF + 1],
          ]),
        )
        expect(solver.solve).not.toHaveBeenCalled()

        // Painting any square hides both: they were for the cube as it was.
        tap(first)
        expect(screen.queryByRole('status')).toBeNull()
        expect(view.highlight).toBeUndefined()
      })

      it('sends the cube as seen to the solver, then says to hold it by its centres', async () => {
        const cube = applyMoves(SOLVED_5X5, parseMoves("R u' Fw2 l D2 b'"))
        const answer = deferred<Solution>()
        solver.solve = vi.fn(() => answer.promise)
        renderWith(cube)
        const turned = turnBySwipe(new Quaternion(), 'left')
        act(() => view.swipeTo(turned))

        click('Solve')
        const shown = cubeAsShown(cube, turned)
        expect(solver.solve).toHaveBeenCalledWith(toFaceletString(shown))
        expect(vi.mocked(solver.solve).mock.calls[0][0]).toHaveLength(150)

        await act(async () =>
          answer.resolve({
            moves: parseMoves("b R u' Fw2 l D2"),
            stages: [
              { name: 'centres', start: 0 },
              { name: 'finish', start: 4 },
            ],
          }),
        )
        const hold = screen.getByLabelText('How to hold your cube')
        expect(hold).toHaveTextContent(
          'Hold your cube with red facing you and white on top. Keep it this way for every step.',
        )
        expect(hold).toHaveTextContent(
          'The 6 moves come in 2 stages, and Play stops after each for you to check your cube.',
        )
        expect(view.held).toBe(true)
        expect(view.state).toEqual(shown)
      })

      it('plays the solution stage by stage, with checkpoints that fit a 5x5, to Solved', async () => {
        // Each stage does its job: u' solves the centres; D' leaves the
        // edges joined but for the top-front one, which EDGE_FIX swaps
        // back; F' solves the rest.
        const fix = "r2 B2 U2 l U2 r' U2 r U2 F2 r F2 l' B2 r2"
        solver.solve = () =>
          Promise.resolve({
            moves: parseMoves(`u' D' ${fix} F'`),
            stages: [
              { name: 'centres', start: 0 },
              { name: 'edges', start: 1 },
              { name: 'parity', start: 2 },
              { name: 'finish', start: 17 },
            ],
          })
        renderWith(solvedBy(`u' D' ${fix} F'`))
        await act(async () => click('Solve'))
        click("I'm ready")

        expect(screen.getByText('Step 1 of 18 · Centres')).toBeInTheDocument()
        expect(
          screen.getByText(
            'Turn only the second layer from the top anticlockwise (front stickers move right)',
            { selector: '.solve-card *' },
          ),
        ).toBeInTheDocument()
        expect(view.hint).toBe("u'") // the arrow on the 3D cube
        const map = screen.getByRole('img', { name: 'Map of all six faces' })
        expect(map.querySelectorAll('span')).toHaveLength(150)

        const checkpoint = () =>
          screen.getByText(/ done\./, { selector: 'strong' }).closest('p')!
        click('Play')
        act(() => view.turnDone())
        expect(checkpoint()).toHaveTextContent(
          "Centres done. Each centre should now be one colour: white on top, green in front. They won't move from here.",
        )

        click('Play')
        act(() => view.turnDone())
        expect(checkpoint()).toHaveTextContent(
          "Pair the edges done. Each edge's three pieces should now match, in a row, and the centres still be whole. All but the edge between the top and the front: its two outer pieces show their colours the other way round from its middle one. The parity fix, next, puts that right.",
        )
        expect(
          screen.getByText('Step 3 of 18 · Parity fix'),
        ).toBeInTheDocument()

        // Skip to the parity fix's last move.
        const steps = screen.getByRole('list', { name: 'Steps' })
        fireEvent.click(
          within(
            within(steps).getByRole('list', { name: 'Parity fix' }),
          ).getAllByRole('button')[14],
        )
        click('Play')
        act(() => view.turnDone())
        expect(checkpoint()).toHaveTextContent(
          'Parity fix done. Every edge should now match all the way along, and the centres still be whole. The rest is solved like a 3x3.',
        )

        click('Play')
        expect(view.turning).toBe("F'")
        act(() => view.turnDone())
        expect(
          screen.getByRole('heading', { name: 'Solved 🎉' }),
        ).toBeInTheDocument()
        expect(isSolved(view.state)).toBe(true)
      })

      it('says every edge should match after the edges, when no parity fix follows', async () => {
        solver.solve = () =>
          Promise.resolve({
            moves: parseMoves("u' D' F'"),
            stages: [
              { name: 'centres', start: 0 },
              { name: 'edges', start: 1 },
              { name: 'finish', start: 2 },
            ],
          })
        renderWith(solvedBy("u' D' F'"))
        await act(async () => click('Solve'))
        click("I'm ready")
        click('Play')
        act(() => view.turnDone())
        click('Play')
        act(() => view.turnDone())
        const checkpoint = screen
          .getByText(/^Pair the edges done\./)
          .closest('p')
        expect(checkpoint).toHaveTextContent(
          "Pair the edges done. Each edge's three pieces should now match, in a row, and the centres still be whole.",
        )
        expect(checkpoint).not.toHaveTextContent('All but')
      })
    })

    it('keeps the painted 5x5 after a page refresh, apart from the other cubes', () => {
      const { unmount } = render(<SolverPage cube="5x5" />)
      tap(120)
      unmount()
      expect(loadCube(localStorage, PUZZLE_5X5)?.[120]).toBe('white')
      expect(loadCube()).toBeNull()
      expect(loadCube(localStorage, PUZZLE_4X4)).toBeNull()

      render(<SolverPage cube="5x5" />)
      expect(view.state[120]).toBe('white')
    })

    it('opens a 5x5 saved earlier', () => {
      const saved = [...emptyState(PUZZLE_5X5)]
      saved[60] = 'green'
      saveCube(saved)
      render(<SolverPage cube="5x5" />)
      expect(view.state).toEqual(saved)
      expect(
        screen.getByRole('button', { name: 'green, 1/25' }),
      ).toBeInTheDocument()
    })
  })
  describe('a Pyraminx', () => {
    afterEach(() => removeFakeCamera())

    /** Taps a triangle on the 3D Pyraminx. */
    const tapTriangle = (cell: number) => act(() => pyraminxView.tap(cell))
    const painted = () => pyraminxView.state
    /** The map's triangle for this cell. */
    const onMap = (cell: number) =>
      screen
        .getByRole('img', { name: 'Map of all four faces' })
        .querySelector(`[data-cell="${cell}"]`) as SVGElement

    it('says which puzzle it is for, and shows it blank in 3D and on a map of all four faces', () => {
      view.state = []
      render(<SolverPage cube="pyraminx" />)
      expect(
        screen.getByRole('heading', { name: 'Pyraminx Solver' }),
      ).toBeInTheDocument()
      expect(painted()).toEqual(emptyState(PYRAMINX))
      expect(view.state).toEqual([]) // no 3D cube
      expect(onMap(0).style.fill).toBe('')
      expect(
        screen.getByText(/tap triangles to paint .* Swipe to turn it/),
      ).toBeInTheDocument()
    })

    it('offers its four colours, counting each out of 9, starting with yellow', () => {
      render(<SolverPage cube="pyraminx" />)
      const palette = screen.getByRole('group', { name: 'Paint colour' })
      expect(
        within(palette)
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual(['yellow, 0/9', 'green, 0/9', 'blue, 0/9', 'red, 0/9'])
      expect(
        within(palette).getByRole('button', { name: 'yellow, 0/9' }),
      ).toHaveAttribute('aria-pressed', 'true')
    })

    it('paints a tapped triangle in the selected colour, and clears it tapped again', () => {
      render(<SolverPage cube="pyraminx" />)
      tapTriangle(pyraminxCell('F', 0))
      click(/^green,/)
      tapTriangle(pyraminxCell('D', 8))
      expect(painted()[0]).toBe('yellow')
      expect(painted()[35]).toBe('green')
      expect(
        screen.getByRole('button', { name: 'green, 1/9' }),
      ).toBeInTheDocument()
      tapTriangle(pyraminxCell('D', 8))
      expect(painted()[35]).toBeNull()
    })

    it('shows what is painted on the map too, which is only a picture', () => {
      render(<SolverPage cube="pyraminx" />)
      tapTriangle(pyraminxCell('D', 8))
      // The browser reads #ffd500 back as rgb(…).
      expect(onMap(pyraminxCell('D', 8)).style.fill).toBe('rgb(255, 213, 0)')
      expect(onMap(pyraminxCell('F', 0)).style.fill).toBe('')
      const map = screen.getByRole('img', { name: 'Map of all four faces' })
      expect(within(map).queryAllByRole('button')).toHaveLength(0)
    })

    it('turns as swiped, and keeps the colours where they were', () => {
      render(<SolverPage cube="pyraminx" />)
      tapTriangle(4)
      const turned = new Quaternion().setFromAxisAngle(
        new Vector3(0, 1, 0),
        (2 * Math.PI) / 3,
      )
      act(() => pyraminxView.swipeTo(turned))
      expect(pyraminxView.orientation).toBe(turned)
      expect(painted()[4]).toBe('yellow')
    })

    it('has Undo and Reset, but no Fill centres: its middle pieces twist', () => {
      render(<SolverPage cube="pyraminx" />)
      tapTriangle(12)
      click('Undo')
      expect(painted()[12]).toBeNull()
      tapTriangle(12)
      click('Reset')
      expect(painted()).toEqual(emptyState(PYRAMINX))
      expect(screen.queryByRole('button', { name: 'Fill centres' })).toBeNull()
    })

    it('has Scan and Solve buttons, and starts its own solver as soon as it opens', () => {
      fakeCamera()
      render(<SolverPage cube="pyraminx" />)
      expect(screen.getByRole('button', { name: 'Scan' })).toBeEnabled()
      expect(screen.queryByRole('button', { name: 'Check' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Solve' })).toBeEnabled()
      expect(solver.started).toEqual(['pyraminx'])
      removeFakeCamera()
    })

    describe('scanning', () => {
      // The scanner's live look through the camera runs on a timer, left still here.
      beforeEach(() => {
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
      })
      afterEach(() => {
        vi.useRealTimers()
        removeFakeCamera()
      })

      const scanner = () =>
        screen.queryByRole('region', { name: 'Scan your Pyraminx' })

      it('outlines the side facing you, in 3D and on the map, and follows it as the Pyraminx turns', async () => {
        fakeCamera()
        render(<SolverPage cube="pyraminx" />)
        await act(async () => click('Scan'))
        expect(scanner()).toBeInTheDocument()
        expect(pyraminxView.tap).toBeUndefined() // tapping doesn't paint
        expect(pyraminxView.highlight).toEqual(
          pyraminxFrontCells(new Quaternion()),
        )
        expect(outlinedOnMap()).toEqual(pyraminxFrontCells(new Quaternion()))

        const turned = turnPyraminxBySwipe(new Quaternion(), 'left')
        act(() => pyraminxView.swipeTo(turned))
        expect(pyraminxView.highlight).toEqual(pyraminxFrontCells(turned))
        expect(outlinedOnMap()).toEqual(pyraminxFrontCells(turned))

        click('‹ Done')
        expect(scanner()).toBeNull()
        expect(pyraminxView.highlight).toBeUndefined()
        expect(outlinedOnMap()).toEqual([])
      })

      it('reads all four sides with the camera, ready to solve', async () => {
        const camera = fakeCamera()
        const asked: string[] = []
        solver.solve = (facelets) => {
          asked.push(facelets)
          return Promise.resolve(parseMoves("U L'") as Move[])
        }
        const scrambled = scrambledPyraminx(21)
        render(<SolverPage cube="pyraminx" />)
        await act(async () => click('Scan'))
        for (let side = 0; side < 4; side++) {
          // The real Pyraminx, turned the way the 3D one shows, in front of the camera.
          camera.showTriangles(
            pyraminxFrontCells(pyraminxView.orientation!).map(
              (cell) => scrambled[cell]!,
            ),
          )
          click('Take photo')
          click(side < 3 ? 'Next side ›' : 'Done')
        }

        expect(scanner()).toBeNull()
        expect(pyraminxView.state).toEqual(scrambled)
        for (const color of PYRAMINX.colors) {
          expect(
            screen.getByRole('button', { name: `${color}, 9/9` }),
          ).toBeInTheDocument()
        }
        await act(async () => click('Solve'))
        expect(asked).toEqual([
          toPyraminxFacelets(
            pyraminxAsShown(scrambled, pyraminxView.orientation!),
          ),
        ])
        expect(
          screen.getByLabelText('How to hold your Pyraminx'),
        ).toBeInTheDocument()
      })
    })

    /** The map's outlined triangles. */
    const outlinedOnMap = () =>
      [...document.querySelectorAll('.pyraminx-net-outlined')].map((triangle) =>
        Number(triangle.getAttribute('data-cell')),
      )

    it('checks a blank Pyraminx, outlining every triangle in 3D and on the map', () => {
      render(<SolverPage cube="pyraminx" />)
      expect(pyraminxView.highlight).toBeUndefined()
      expect(outlinedOnMap()).toEqual([])
      click('Solve')
      const status = screen.getByRole('status')
      expect(status).toHaveTextContent(
        '36 triangles are still blank. Paint all 36 to match your Pyraminx.',
      )
      expect(status).toHaveTextContent(
        'The triangles to check are outlined in pink, on the map too',
      )
      const all = Array.from({ length: 36 }, (_, cell) => cell)
      expect(pyraminxView.highlight).toEqual(all)
      expect(outlinedOnMap()).toEqual(all)
    })

    it('points at a flipped edge, dimming the rest of the map', () => {
      const scrambled = scrambledPyraminx(3)
      const [a, b] = PYRAMINX_EDGES[2].cells
      const flipped = [...scrambled]
      ;[flipped[a], flipped[b]] = [scrambled[b], scrambled[a]]
      saveCube(flipped)
      render(<SolverPage cube="pyraminx" />)
      click('Solve')
      expect(screen.getByRole('status')).toHaveTextContent(
        'An edge is flipped: its two colours are the wrong way round.',
      )
      const edgeCells = PYRAMINX_EDGES.flatMap((edge) => edge.cells)
      expect(pyraminxView.highlight).toEqual(edgeCells)
      expect(outlinedOnMap()).toEqual(edgeCells.toSorted((x, y) => x - y))
      expect(
        onMap(pyraminxCell('F', 0)).closest('.pyraminx-net-dimmed'),
      ).not.toBeNull()
      expect(onMap(edgeCells[0]).closest('.pyraminx-net-dimmed')).toBeNull()

      // Painting takes the message and outlines away.
      tapTriangle(a)
      expect(screen.queryByRole('status')).toBeNull()
      expect(pyraminxView.highlight).toBeUndefined()
      expect(outlinedOnMap()).toEqual([])
    })

    it('says a solved Pyraminx is already solved', () => {
      saveCube(solvedPyraminx())
      render(<SolverPage cube="pyraminx" />)
      click('Solve')
      expect(screen.getByRole('status')).toHaveTextContent(
        'This Pyraminx is already solved!',
      )
    })

    /** The map's outlines round the corner about to turn. */
    const turnOutlines = () =>
      document.querySelectorAll('.pyraminx-net-turning').length
    const finishTurn = () => act(() => pyraminxView.turnDone())
    /** The card at the top of the solve screen: how to hold it, the step, or Solved. */
    const solveCard = () => document.querySelector('.solve-card')

    it('solves a scrambled one as it is shown, and plays the solution step by step to Solved 🎉', async () => {
      const scrambled = scrambledPyraminx(4)
      saveCube(scrambled)
      let asked = ''
      solver.solve = (facelets) => {
        asked = facelets
        return Promise.resolve(solvePyraminx(facelets))
      }
      render(<SolverPage cube="pyraminx" />)
      // Held another way round, the moves are for the Pyraminx as it's shown.
      const turned = new Quaternion().setFromAxisAngle(
        new Vector3(0, 1, 0),
        (2 * Math.PI) / 3,
      )
      act(() => pyraminxView.swipeTo(turned))
      await act(async () => click('Solve'))

      const shown = pyraminxAsShown(scrambled, turned)
      expect(asked).toBe(toPyraminxFacelets(shown))
      const moves = solvePyraminx(asked)
      // Drawn as held: the colours as shown, the view unturned.
      expect(pyraminxView.held).toBe(true)
      expect(pyraminxView.state).toEqual(shown)

      // How to hold it, from its corners.
      const colors = pyraminxFaceColors(shown)
      const hold = screen.getByRole('region', {
        name: 'How to hold your Pyraminx',
      })
      expect(hold).toHaveTextContent(
        `Hold your Pyraminx with ${colors.D} on the bottom and ${colors.F} facing you.`,
      )
      expect(hold).toHaveTextContent(
        `the corner with no ${colors.D} goes on top, and the one with no ${colors.F} at the back.`,
      )
      expect(hold).toHaveTextContent(
        '“Clockwise” means as if you were looking straight at that corner.',
      )
      expect(pyraminxView.hint).toBeNull()
      expect(turnOutlines()).toBe(0)

      // Every step listed, in words.
      const steps = within(screen.getByRole('list', { name: 'Steps' }))
      expect(steps.getAllByRole('button')).toHaveLength(moves.length)
      expect(steps.getAllByRole('button')[0]).toHaveTextContent(
        `1${moves[0]}${describePyraminxMove(moves[0])}`,
      )

      click("I'm ready")
      for (let i = 0; i < moves.length; i++) {
        expect(solveCard()).toHaveTextContent(
          `Step ${i + 1} of ${moves.length}${moves[i]}${describePyraminxMove(moves[i])}`,
        )
        expect(pyraminxView.hint).toBe(moves[i]) // the arrow
        expect(turnOutlines()).toBe(3) // its corner on the map
        click('Next')
        expect(pyraminxView.turning).toBe(moves[i])
        finishTurn()
        expect(pyraminxView.state).toEqual(
          applyMoves(shown, moves.slice(0, i + 1)),
        )
      }
      expect(
        screen.getByRole('heading', { name: 'Solved 🎉' }),
      ).toBeInTheDocument()
      expect(solveCard()).toHaveTextContent(
        `That's all ${moves.length} moves: your Pyraminx is solved.`,
      )
      expect(isSolved(pyraminxView.state)).toBe(true)
      expect(pyraminxView.hint).toBeNull()
      expect(turnOutlines()).toBe(0)

      // Back undoes the last move, tip turns too.
      click('Back')
      expect(pyraminxView.turning).toBe(invertMove(moves.at(-1)!))
      finishTurn()
      expect(pyraminxView.state).toEqual(applyMoves(shown, moves.slice(0, -1)))
    })

    it('says when one move is all it takes, and Solve another Pyraminx starts again', async () => {
      saveCube(applyMoves(solvedPyraminx(), ['b']))
      solver.solve = (facelets) => Promise.resolve(solvePyraminx(facelets))
      render(<SolverPage cube="pyraminx" />)
      await act(async () => click('Solve'))
      click("I'm ready")
      expect(solveCard()).toHaveTextContent(
        "Step 1 of 1b'Turn just the back tip anticlockwise (its sticker on the right face moves down)",
      )
      click('Next')
      finishTurn()
      expect(solveCard()).toHaveTextContent(
        "That's the only move: your Pyraminx is solved.",
      )
      click('Solve another Pyraminx')
      expect(pyraminxView.held).toBe(false)
      expect(painted()).toEqual(emptyState(PYRAMINX))
    })

    it('goes back to painting the same Pyraminx with Edit Pyraminx', async () => {
      const scrambled = scrambledPyraminx(5)
      saveCube(scrambled)
      solver.solve = (facelets) => Promise.resolve(solvePyraminx(facelets))
      render(<SolverPage cube="pyraminx" />)
      await act(async () => click('Solve'))
      expect(screen.queryByRole('link', { name: '‹ Cubes' })).toBeNull()
      click('‹ Edit Pyraminx')
      expect(screen.getByRole('link', { name: '‹ Cubes' })).toBeInTheDocument()
      expect(pyraminxView.held).toBe(false)
      expect(painted()).toEqual(scrambled)
      expect(screen.getByRole('button', { name: 'Solve' })).toBeEnabled()
    })

    it('says Solving… while it waits, then says so if the solver fails', async () => {
      saveCube(scrambledPyraminx(5))
      const answer = deferred<Move[]>()
      solver.ready = false
      solver.solve = () => answer.promise
      render(<SolverPage cube="pyraminx" />)
      click('Solve')
      expect(screen.getByRole('button', { name: 'Solving…' })).toBeDisabled()
      expect(pyraminxView.disabled).toBe(true)
      await act(async () => answer.reject(new SolverError('failed', 'no luck')))
      expect(screen.getByRole('status')).toHaveTextContent(
        "The solver couldn't solve this Pyraminx. Please check your painting matches your Pyraminx.",
      )
      expect(screen.getByRole('button', { name: 'Solve' })).toBeEnabled()
    })

    it('never asks the solver about a Pyraminx that fails a check', () => {
      let asked = false
      solver.solve = () => {
        asked = true
        return Promise.resolve([])
      }
      render(<SolverPage cube="pyraminx" />)
      click('Solve')
      expect(asked).toBe(false)
    })

    it('writes colour letters in 3D and on the map with letters turned on', () => {
      render(<SolverPage cube="pyraminx" />)
      tapTriangle(0)
      const marks = () =>
        [...document.querySelectorAll('.pyraminx-net-mark')].map(
          (mark) => mark.textContent,
        )
      expect(marks()).not.toContain('Y')
      expect(pyraminxView.letters).toBe(false)
      const letters = screen.getByRole('checkbox', {
        name: /^Letters on stickers/,
        hidden: true,
      })
      // Only its own four colours' letters.
      expect(letters).toHaveAccessibleName(
        'Letters on stickers Y, G, B, R: for telling colours apart',
      )
      fireEvent.click(letters)
      expect(marks()[0]).toBe('Y')
      expect(pyraminxView.letters).toBe(true)
    })

    it('keeps the painted Pyraminx after a page refresh, apart from the cubes', () => {
      const { unmount } = render(<SolverPage cube="pyraminx" />)
      tapTriangle(20)
      unmount()
      expect(loadCube(localStorage, PYRAMINX)?.[20]).toBe('yellow')
      expect(loadCube()).toBeNull()

      render(<SolverPage cube="pyraminx" />)
      expect(painted()[20]).toBe('yellow')
    })

    it('opens a Pyraminx saved earlier', () => {
      const saved = [...emptyState(PYRAMINX)]
      saved[30] = 'red'
      saveCube(saved)
      render(<SolverPage cube="pyraminx" />)
      expect(painted()).toEqual(saved)
      expect(
        screen.getByRole('button', { name: 'red, 1/9' }),
      ).toBeInTheDocument()
    })
  })
})

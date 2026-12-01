import { describe, expect, it } from 'vitest'
import {
  PUZZLE_2X2,
  PUZZLE_4X4,
  PUZZLE_5X5,
  PYRAMINX,
} from '../../src/cube/puzzle.ts'
import {
  centerCell,
  colorCounts,
  COLORS,
  emptyState,
  FACES,
  solvedState,
  STANDARD_SCHEME,
  type Color,
} from '../../src/cube/state.ts'
import {
  centersFilled,
  editorReducer,
  initialEditorState,
  type EditorAction,
  type EditorState,
} from '../../src/editor/editor.ts'

const run = (
  actions: EditorAction[],
  start = initialEditorState(),
): EditorState => actions.reduce(editorReducer, start)

const paint = (cell: number, color: Color): EditorAction => ({
  type: 'paint',
  cell,
  color,
})

const allCounts = (n: number) =>
  Object.fromEntries(COLORS.map((color) => [color, n])) as Record<Color, number>

describe('painting', () => {
  it('paints a cell with the chosen colour', () => {
    expect(run([paint(5, 'red')]).cube[5]).toBe('red')
  })

  it('clears a cell when it is painted the same colour again', () => {
    expect(run([paint(5, 'red'), paint(5, 'red')]).cube[5]).toBeNull()
  })

  it('replaces the colour when painted a different one', () => {
    expect(run([paint(5, 'red'), paint(5, 'blue')]).cube[5]).toBe('blue')
  })

  it('can paint every one of the 54 cells', () => {
    const target = solvedState()
    const { cube } = run(target.map((color, cell) => paint(cell, color!)))
    expect(cube).toEqual(target)
  })

  it('never changes the previous state', () => {
    const before = initialEditorState()
    editorReducer(before, paint(0, 'green'))
    expect(before.cube).toEqual(emptyState())
  })
})

describe('paintCells', () => {
  const side: EditorAction = {
    type: 'paintCells',
    paints: [
      [18, 'green'],
      [19, 'red'],
      [22, 'green'],
    ],
  }

  it('paints every cell given, and nothing else', () => {
    const { cube } = run([side])
    expect(cube[18]).toBe('green')
    expect(cube[19]).toBe('red')
    expect(cube[22]).toBe('green')
    expect(cube.filter((cell) => cell !== null)).toHaveLength(3)
  })

  it('is undone in one step', () => {
    const state = run([paint(0, 'white'), side])
    expect(state.history).toHaveLength(2)
    expect(run([{ type: 'undo' }], state).cube).toEqual(
      run([paint(0, 'white')]).cube,
    )
  })

  it('replaces colours, and leaves a cell already that colour as it is', () => {
    const { cube } = run([paint(18, 'green'), paint(19, 'blue'), side])
    expect(cube[18]).toBe('green') // not cleared, unlike tapping it again
    expect(cube[19]).toBe('red')
  })

  it('adds no undo step when nothing changes', () => {
    const state = run([side])
    expect(editorReducer(state, side)).toBe(state)
  })
})

describe('colorCounts', () => {
  it('counts nothing on a blank cube', () => {
    expect(colorCounts(emptyState())).toEqual(allCounts(0))
  })

  it('counts 9 of each colour on a cube painted solved', () => {
    const { cube } = run(
      solvedState().map((color, cell) => paint(cell, color!)),
    )
    expect(colorCounts(cube)).toEqual(allCounts(9))
  })

  it('stays correct when cells are repainted and cleared', () => {
    const solved = initialEditorState(solvedState())
    const repainted = run([paint(0, 'red')], solved) // a white cell becomes red
    expect(colorCounts(repainted.cube)).toMatchObject({ white: 8, red: 10 })
    const cleared = run([paint(0, 'red')], repainted) // and is then cleared
    expect(colorCounts(cleared.cube)).toMatchObject({ white: 8, red: 9 })
  })
})

describe('undo', () => {
  it('steps back one change at a time', () => {
    const state = run([paint(1, 'red'), paint(2, 'blue'), { type: 'undo' }])
    expect(state.cube[1]).toBe('red')
    expect(state.cube[2]).toBeNull()
    expect(run([{ type: 'undo' }], state).cube).toEqual(emptyState())
  })

  it('does nothing when there is nothing to undo', () => {
    const state = initialEditorState()
    expect(editorReducer(state, { type: 'undo' })).toBe(state)
  })

  it('keeps at most 200 steps', () => {
    const taps = Array.from({ length: 250 }, (_, i) =>
      paint(0, i % 2 ? 'red' : 'blue'),
    )
    expect(run(taps).history).toHaveLength(200)
  })
})

describe('reset', () => {
  it('clears every cell, and can be undone', () => {
    const painted = initialEditorState(solvedState())
    const reset = run([{ type: 'reset' }], painted)
    expect(reset.cube).toEqual(emptyState())
    expect(run([{ type: 'undo' }], reset).cube).toEqual(solvedState())
  })

  it('adds no undo step when the cube is already blank', () => {
    expect(run([{ type: 'reset' }]).history).toHaveLength(0)
  })
})

describe('fillCenters', () => {
  it('paints the six centres in the standard scheme and nothing else', () => {
    const { cube } = run([{ type: 'fillCenters' }])
    for (const face of FACES) {
      expect(cube[centerCell(face)]).toBe(STANDARD_SCHEME[face])
    }
    expect(cube.filter((cell) => cell !== null)).toHaveLength(6)
    expect(centersFilled(cube)).toBe(true)
  })

  it('leaves other painted cells alone', () => {
    expect(run([paint(0, 'red'), { type: 'fillCenters' }]).cube[0]).toBe('red')
  })

  it('can be undone', () => {
    expect(run([{ type: 'fillCenters' }, { type: 'undo' }]).cube).toEqual(
      emptyState(),
    )
  })
})

describe('on a 2x2', () => {
  const start = () => initialEditorState(emptyState(PUZZLE_2X2))

  it('paints and clears cells, with Undo', () => {
    const painted = run([{ type: 'paint', cell: 23, color: 'blue' }], start())
    expect(painted.cube[23]).toBe('blue')
    expect(painted.cube).toHaveLength(24)
    expect(run([{ type: 'undo' }], painted).cube).toEqual(start().cube)
  })

  it('resets to 24 blank cells', () => {
    const reset = run(
      [{ type: 'paint', cell: 0, color: 'red' }, { type: 'reset' }],
      start(),
    )
    expect(reset.cube).toEqual(emptyState(PUZZLE_2X2))
    expect(reset.history).toHaveLength(2)
  })

  it('has no centres to fill', () => {
    expect(centersFilled(start().cube)).toBe(true)
    expect(run([{ type: 'fillCenters' }], start())).toEqual(start())
  })
})

describe('on a 4x4', () => {
  const start = () => initialEditorState(emptyState(PUZZLE_4X4))

  it('paints and clears cells, with Undo', () => {
    const painted = run([{ type: 'paint', cell: 95, color: 'blue' }], start())
    expect(painted.cube[95]).toBe('blue')
    expect(painted.cube).toHaveLength(96)
    expect(run([{ type: 'undo' }], painted).cube).toEqual(start().cube)
  })

  it('resets to 96 blank cells', () => {
    const reset = run(
      [{ type: 'paint', cell: 0, color: 'red' }, { type: 'reset' }],
      start(),
    )
    expect(reset.cube).toEqual(emptyState(PUZZLE_4X4))
  })

  it('has no fixed centres to fill: its centre squares move', () => {
    expect(centersFilled(start().cube)).toBe(true)
    expect(run([{ type: 'fillCenters' }], start())).toEqual(start())
  })
})

describe('on a 5x5', () => {
  const start = () => initialEditorState(emptyState(PUZZLE_5X5))

  it('paints and clears cells, with Undo', () => {
    const painted = run([{ type: 'paint', cell: 149, color: 'blue' }], start())
    expect(painted.cube[149]).toBe('blue')
    expect(painted.cube).toHaveLength(150)
    expect(run([{ type: 'undo' }], painted).cube).toEqual(start().cube)
  })

  it('resets to 150 blank cells', () => {
    const reset = run(
      [{ type: 'paint', cell: 0, color: 'red' }, { type: 'reset' }],
      start(),
    )
    expect(reset.cube).toEqual(emptyState(PUZZLE_5X5))
  })

  it('fills the six fixed centres, the middle square of each face, and nothing else', () => {
    expect(centersFilled(start().cube)).toBe(false)
    const { cube } = run([{ type: 'fillCenters' }], start())
    for (const face of FACES) {
      expect(cube[centerCell(face, PUZZLE_5X5)]).toBe(STANDARD_SCHEME[face])
    }
    expect(cube.filter((cell) => cell !== null)).toHaveLength(6)
    expect(centersFilled(cube)).toBe(true)
  })
})

describe('on a Pyraminx', () => {
  const start = () => initialEditorState(emptyState(PYRAMINX))

  it('paints and clears triangles, with Undo', () => {
    const painted = run([paint(35, 'yellow')], start())
    expect(painted.cube[35]).toBe('yellow')
    expect(painted.cube).toHaveLength(36)
    expect(run([paint(35, 'yellow')], painted).cube[35]).toBeNull()
    expect(run([{ type: 'undo' }], painted).cube).toEqual(start().cube)
  })

  it('resets to 36 blank triangles', () => {
    const reset = run([paint(0, 'green'), { type: 'reset' }], start())
    expect(reset.cube).toEqual(emptyState(PYRAMINX))
    expect(reset.history).toHaveLength(2)
  })

  it('has no centres to fill: its middle pieces twist', () => {
    expect(centersFilled(start().cube)).toBe(true)
    expect(run([{ type: 'fillCenters' }], start())).toEqual(start())
  })
})

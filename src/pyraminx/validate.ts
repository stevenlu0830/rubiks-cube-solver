import { PYRAMINX, PYRAMINX_COLORS, type Color } from '../cube/puzzle.ts'
import { isSolved, type CubeState } from '../cube/state.ts'
import {
  andMore,
  listWords,
  paintingProblem,
  repeatedSlots,
  swapParity,
  type Problem,
  type Validation,
} from '../cube/validate.ts'
import {
  EDGES,
  faceAndTriangle,
  MIDDLES,
  OPPOSITE_CORNER,
  PYRAMINX_CORNERS,
  TIPS,
  type Piece,
  type PyraminxFace,
} from './pyraminx.ts'

/**
 * Checks that the painted Pyraminx is one a real Pyraminx could be in, as
 * validateCube does for the cubes (see cube/validate.ts), and for the
 * same reasons: to point at a painting mistake rather than try to solve
 * a Pyraminx that can't exist.
 *
 * The checks run from the simplest to the subtlest, and stop at the first
 * problem:
 * 1–2. every triangle painted, 9 of each colour (as on the cubes);
 * 3. the pieces at the corners: each tip and middle piece shows three
 *    different colours; a tip the same three as the middle piece next to
 *    it, which turns with it; each corner a different three; and none in
 *    mirror-image order;
 * 4. each edge piece two different colours, and each of the 6 once;
 * 5. no edge flipped on its own;
 * 6. no two edges swapped on their own.
 *
 * Nothing here assumes which colour goes on which face. The middle pieces
 * never leave their corners, and each one has every colour but one: the
 * colour of the face opposite its corner, once solved. So they say what
 * colour each face is, whatever the Pyraminx's colours (see faceColor).
 */
export function validatePyraminx(state: CubeState): Validation {
  // 1–2. Every triangle painted, in the right number of each colour.
  const painting = paintingProblem(state, PYRAMINX)
  if (painting) return painting

  const fail = (
    problem: Problem,
    message: string,
    cells: number[],
  ): Validation => ({ valid: false, problem, message, cells })
  const colorsOf = (cells: readonly number[]) =>
    cells.map((cell) => state[cell]!)
  const cellsOf = (pieces: readonly Piece[]) =>
    pieces.flatMap((piece) => piece.cells)
  /** The tip and middle piece at each of these corners (by their place in PYRAMINX_CORNERS). */
  const cornerCells = (corners: readonly number[]) =>
    corners.flatMap((i) => [...TIPS[i].cells, ...MIDDLES[i].cells])

  // 3. The pieces at the corners. Each shows three different colours.
  const pieces = [...TIPS, ...MIDDLES]
  const repeating = pieces.filter(
    (piece) => new Set(colorsOf(piece.cells)).size < 3,
  )
  if (repeating.length > 0) {
    const colors = colorsOf(repeating[0].cells)
    const twice = colors.find((color, i) => colors.indexOf(color) !== i)!
    const howOften = new Set(colors).size === 1 ? 'on all three sides' : 'twice'
    return fail(
      'corners',
      `${capitalised(KIND_NAMES[repeating[0].kind])} has ${twice} ${howOften}, so it can't exist.${andMore(repeating.length, 'piece')}`,
      cellsOf(repeating),
    )
  }

  // A tip turns with the middle piece next to it, so it shows the same
  // three colours, though it can be twisted round on its own.
  const unmatched = PYRAMINX_CORNERS.flatMap((_, i) =>
    sameColors(colorsOf(TIPS[i].cells), colorsOf(MIDDLES[i].cells)) ? [] : [i],
  )
  if (unmatched.length > 0) {
    const [i] = unmatched
    return fail(
      'corners',
      `A tip has ${listWords(inPaletteOrder(colorsOf(TIPS[i].cells)))}, but the middle piece next to it has ${listWords(inPaletteOrder(colorsOf(MIDDLES[i].cells)))}. They always have the same three colours.${andMore(unmatched.length, 'corner')}`,
      cornerCells(unmatched),
    )
  }

  // Each corner has a different three: all but the colour of the face
  // opposite, once solved.
  const missing = MIDDLES.map((middle) =>
    PYRAMINX_COLORS.find((color) => !colorsOf(middle.cells).includes(color))!,
  )
  const repeatedCorners = repeatedSlots(missing)
  if (repeatedCorners.length > 0) {
    const name = inPaletteOrder(colorsOf(MIDDLES[repeatedCorners[0]].cells))
    return fail(
      'corners',
      `The ${name.join('–')} corner appears more than once, so another corner is missing. Check the highlighted corners.`,
      cornerCells(repeatedCorners),
    )
  }

  /** The colour each face is once solved: the one its opposite corner's middle piece doesn't have. */
  const faceColor = (face: PyraminxFace) =>
    missing[PYRAMINX_CORNERS.indexOf(OPPOSITE_CORNER[face])]
  /** The colours a piece shows once solved, in the same order as its cells. */
  const solvedColorsOf = (piece: Piece) =>
    piece.cells.map((cell) => faceColor(faceAndTriangle(cell).face))

  // Twisting a tip or middle piece moves its colours round, but can't
  // reverse their order: if it's reversed, two triangles were swapped.
  const mirrored = pieces.filter(
    (piece) => !turnedRound(colorsOf(piece.cells), solvedColorsOf(piece)),
  )
  if (mirrored.length > 0) {
    const [piece] = mirrored
    return fail(
      'corners',
      `${capitalised(KIND_NAMES[piece.kind])}'s colours (${listWords(colorsOf(piece.cells))}) are in mirror-image order. Two of its triangles are probably swapped.${andMore(mirrored.length, 'piece')}`,
      cellsOf(mirrored),
    )
  }

  // 4. Every edge has two different colours. Any two will do: every face
  //    meets every other along an edge.
  const sameBothSides = EDGES.filter(
    ({ cells: [a, b] }) => state[a] === state[b],
  )
  if (sameBothSides.length > 0) {
    return fail(
      'edges',
      `An edge is ${state[sameBothSides[0].cells[0]]} on both sides, so it can't exist.${andMore(sameBothSides.length, 'edge')}`,
      cellsOf(sameBothSides),
    )
  }

  // Which edge is in each place, by the place it goes once solved: the
  // one between the faces of its two colours.
  const edgeIn = EDGES.map(({ cells }) => {
    const colors = colorsOf(cells)
    return EDGES.findIndex((home) => sameColors(solvedColorsOf(home), colors))
  })
  const repeatedEdges = repeatedSlots(edgeIn)
  if (repeatedEdges.length > 0) {
    const name = inPaletteOrder(colorsOf(EDGES[repeatedEdges[0]].cells))
    return fail(
      'edges',
      `The ${name.join('–')} edge appears more than once, so another edge is missing. Check the highlighted edges.`,
      repeatedEdges.flatMap((slot) => EDGES[slot].cells),
    )
  }

  // 5–6. Every piece is real and present, but turning can't reach every
  //      arrangement of the edges. A layer turn moves three edges round
  //      one place, which is two swaps; so the edges are always an even
  //      number of swaps from home. An edge counts as flipped if the
  //      colour that goes on the first face of its home place (as listed
  //      in EDGES) isn't on the first face of the place it's in; moving
  //      three edges round one place flips none of them or two, so an
  //      even number are always flipped too. (A tip or middle piece can
  //      be twisted any way, so they have no rule like this.)
  const flips = EDGES.map(({ cells }, slot) =>
    state[cells[0]] === solvedColorsOf(EDGES[edgeIn[slot]])[0] ? 0 : 1,
  )
  if (flips.filter(Boolean).length % 2 !== 0) {
    return fail(
      'flip',
      'An edge is flipped: its two colours are the wrong way round. Check each edge against your Pyraminx.',
      cellsOf(EDGES),
    )
  }
  if (swapParity(edgeIn) !== 0) {
    return fail(
      'swap',
      'Two edges seem to have swapped places. Check each edge against your Pyraminx.',
      cellsOf(EDGES),
    )
  }

  return { valid: true, solved: isSolved(state) }
}

/** Each kind of piece, as a message names it. */
const KIND_NAMES: Record<Piece['kind'], string> = {
  tip: 'a tip',
  middle: 'a middle piece',
  edge: 'an edge',
}

const capitalised = (words: string) => words[0].toUpperCase() + words.slice(1)

/** True if two pieces show the same colours, in any order. */
const sameColors = (a: readonly Color[], b: readonly Color[]) =>
  a.length === b.length && a.every((color) => b.includes(color))

/** Colours in the order the palette shows them, for naming a piece. */
const inPaletteOrder = (colors: readonly Color[]) =>
  PYRAMINX_COLORS.filter((color) => colors.includes(color))

/**
 * True if `colors` are `solved` moved round some places, as a twist moves
 * them. Three things in a ring can be listed starting anywhere, and the
 * order a piece's cells are listed in goes round it one way or the other,
 * so moving round is all a twist can do.
 */
const turnedRound = (colors: readonly Color[], solved: readonly Color[]) =>
  solved.some((_, k) =>
    colors.every((color, i) => color === solved[(i + k) % solved.length]),
  )

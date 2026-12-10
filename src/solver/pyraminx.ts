import { applyMove, applyMoves } from '../cube/moves.ts'
import { swapParity } from '../cube/validate.ts'
import type { PyraminxMove } from '../pyraminx/moves.ts'
import {
  EDGES,
  faceAndTriangle,
  MIDDLES,
  PYRAMINX_CORNERS,
  TIPS,
  type Piece,
  type PyraminxFace,
} from '../pyraminx/pyraminx.ts'

/**
 * The Pyraminx solver. It finds a shortest solution, never more than 15
 * moves: at most 11 turns of whole layers, then a twist of each tip that
 * needs one (at most 4).
 *
 * Tips are left till last because they're easy: a tip turn moves nothing
 * else, and a layer turn takes its tip round with it, so once every layer
 * is in place each tip is either right or a single twist away.
 *
 * Without its tips, a Pyraminx can be in 933,120 positions: its 4 middle
 * pieces each twisted 3 ways (3⁴ = 81), its 6 edges in 360 orders (half of
 * the 720 ways to order 6 things: see edgeOrderNumber), and 32 ways of
 * flipping them (2⁵: the 6th edge's flip follows from the others'). That's
 * few enough to work out, once, how many moves each position is from
 * solved, by spreading out from solved one move at a time. The table holds
 * one number per position, about 1 MB. Solving is then just walking
 * downhill: from where the Pyraminx is, take any move that leads to a
 * position one move closer, until it's solved.
 */

/** The moves the solver uses, numbered 0–7: each layer, either way. */
export const LAYER_MOVES = [
  'U',
  "U'",
  'L',
  "L'",
  'R',
  "R'",
  'B',
  "B'",
] as const satisfies readonly PyraminxMove[]

/** No Pyraminx needs more layer turns than this, not counting its tips. */
export const MAX_LAYER_MOVES = 11

/** Ways the 6 edges can be ordered, flipped, and the 4 middle pieces twisted. */
export const EDGE_ORDERS = 360
export const EDGE_FLIPS = 32
export const MIDDLE_TWISTS = 81
export const POSITIONS = EDGE_ORDERS * EDGE_FLIPS * MIDDLE_TWISTS

/** Which face each triangle is on: the letter it has once solved. */
const HOME: readonly PyraminxFace[] = Array.from(
  { length: 36 },
  (_, cell) => faceAndTriangle(cell).face,
)

/** A solved Pyraminx's letters (see toPyraminxFacelets). */
export const SOLVED_LETTERS = HOME.join('')

/**
 * Where the pieces are, apart from the tips:
 * - edges[slot]: which edge is in each edge's place, by where it goes
 *   when solved (both in the order of EDGES);
 * - flips[slot]: 1 if it's the other way round from how it goes when
 *   solved, counting from its place's first triangle (see EDGES);
 * - twists[i]: how far round each middle piece is turned (0–2), in the
 *   order of MIDDLES.
 */
export interface Pieces {
  edges: number[]
  flips: number[]
  twists: number[]
}

/** The faces a piece's triangles are on, in order: its letters when solved. */
const homesOf = (piece: Piece) => piece.cells.map((cell) => HOME[cell])

/**
 * Reads the pieces from the letters (see toPyraminxFacelets), checking the
 * Pyraminx can exist, as validatePyraminx does for the colours.
 */
export function piecesFromFacelets(facelets: string): Pieces {
  if (!/^[FLRD]{36}$/.test(facelets)) {
    throw new Error(`Not a Pyraminx: "${facelets}"`)
  }
  const letters = [...facelets]
  const edges: number[] = []
  const flips: number[] = []
  for (const { cells } of EDGES) {
    const [a, b] = cells.map((cell) => letters[cell])
    const piece = EDGES.findIndex((edge) => {
      const [x, y] = homesOf(edge)
      return (x === a && y === b) || (x === b && y === a)
    })
    if (piece === -1) throw new Error(`Not a real edge: ${a}${b}`)
    edges.push(piece)
    flips.push(a === homesOf(EDGES[piece])[0] ? 0 : 1)
  }
  if (new Set(edges).size !== EDGES.length) {
    throw new Error('An edge appears twice')
  }
  if (flips.reduce((sum, flip) => sum + flip, 0) % 2 !== 0) {
    throw new Error('An edge is flipped')
  }
  if (swapParity(edges) !== 0) throw new Error('Two edges are swapped')
  const twists = MIDDLES.map((middle) => {
    const shown = middle.cells.map((cell) => letters[cell])
    const solved = homesOf(middle)
    const twist = [0, 1, 2].find((k) =>
      shown.every((face, i) => face === solved[(i + k) % 3]),
    )
    if (twist === undefined) {
      throw new Error(`Not a real middle piece: ${shown.join('')}`)
    }
    return twist
  })
  return { edges, flips, twists }
}

/**
 * Numbers the order of the edges from 0 (solved) to 359. Counting, for
 * each of the first 4 places, how many edges after it should come before
 * it, gives 6 × 5 × 4 × 3 = 360 numbers. The last two edges' order isn't
 * needed: a layer turn moves three edges round, which is two swaps, so
 * only orders an even number of swaps from solved can happen, and just one
 * of the two ways round is that.
 */
function edgeOrderNumber(edges: readonly number[]): number {
  let number = 0
  for (let i = 0; i < 4; i++) {
    let smallerLater = 0
    for (let j = i + 1; j < edges.length; j++) {
      if (edges[j] < edges[i]) smallerLater++
    }
    number = number * (edges.length - i) + smallerLater
  }
  return number
}

function edgeOrderFromNumber(number: number): number[] {
  const digits: number[] = []
  for (let i = 3; i >= 0; i--) {
    digits[i] = number % (6 - i)
    number = Math.floor(number / (6 - i))
  }
  const left = [0, 1, 2, 3, 4, 5]
  const edges = digits.map((digit) => left.splice(digit, 1)[0])
  edges.push(...left)
  if (swapParity(edges) !== 0) edges.push(...edges.splice(4, 2).reverse())
  return edges
}

/** Numbers the flips from 0 (none) to 31: the first 5 edges' as a binary number. */
const flipNumber = (flips: readonly number[]) =>
  flips.slice(0, 5).reduce((number, flip) => number * 2 + flip, 0)

function flipsFromNumber(number: number): number[] {
  const flips = Array.from({ length: 5 }, (_, i) => (number >> (4 - i)) & 1)
  // The flips always add up to an even number.
  flips.push(flips.reduce((sum, flip) => sum + flip, 0) % 2)
  return flips
}

/** Numbers the twists from 0 (none) to 80: the 4 middle pieces' as a base-3 number. */
const twistNumber = (twists: readonly number[]) =>
  twists.reduce((number, twist) => number * 3 + twist, 0)

const twistsFromNumber = (number: number) =>
  [27, 9, 3, 1].map((place) => Math.floor(number / place) % 3)

/** A position's number in the distance table: 0 is solved. */
export function positionNumber({ edges, flips, twists }: Pieces): number {
  return (
    (edgeOrderNumber(edges) * EDGE_FLIPS + flipNumber(flips)) * MIDDLE_TWISTS +
    twistNumber(twists)
  )
}

/**
 * What a move does to the pieces, read off by doing it on a solved
 * Pyraminx with the app's own move engine (cube/moves.ts), so the two
 * always agree: each edge's place gets the edge from place edges[slot],
 * flipped flips[slot] more; each middle piece turns twists[i] more.
 */
const moveEffect = (move: PyraminxMove): Pieces =>
  piecesFromFacelets(applyMove([...SOLVED_LETTERS], move).join(''))

function applyEffect(pieces: Pieces, effect: Pieces): Pieces {
  return {
    edges: effect.edges.map((from) => pieces.edges[from]),
    flips: effect.edges.map(
      (from, slot) => pieces.flips[from] ^ effect.flips[slot],
    ),
    twists: pieces.twists.map((twist, i) => (twist + effect.twists[i]) % 3),
  }
}

export interface Tables {
  /** edgeOrderMoves[n * 8 + m]: the edge order number after move m from n. */
  edgeOrderMoves: Int16Array
  flipMoves: Int8Array
  twistMoves: Int8Array
  /** How many layer turns each position is from solved. */
  distance: Int8Array
}

/** Which position move m (0–7) leads to from `position`. */
export function nextPosition(
  { edgeOrderMoves, flipMoves, twistMoves }: Tables,
  position: number,
  m: number,
): number {
  const twist = position % MIDDLE_TWISTS
  const rest = (position - twist) / MIDDLE_TWISTS
  const flip = rest % EDGE_FLIPS
  const order = (rest - flip) / EDGE_FLIPS
  const moves = LAYER_MOVES.length
  return (
    (edgeOrderMoves[order * moves + m] * EDGE_FLIPS +
      flipMoves[flip * moves + m]) *
      MIDDLE_TWISTS +
    twistMoves[twist * moves + m]
  )
}

/**
 * Every move from every number of each kind, then each position's
 * distance from solved, found by spreading out from solved: every
 * position one move from solved, then every new one a move from those,
 * and so on.
 */
function buildTables(): Tables {
  const effects = LAYER_MOVES.map(moveEffect)
  const moves = LAYER_MOVES.length
  const unmoved: Pieces = {
    edges: [0, 1, 2, 3, 4, 5],
    flips: [0, 0, 0, 0, 0, 0],
    twists: [0, 0, 0, 0],
  }
  const moveTable = <T extends Int8Array | Int16Array>(
    table: T,
    pieces: (number: number) => Pieces,
    numberOf: (pieces: Pieces) => number,
  ) => {
    for (let n = 0; n < table.length / moves; n++) {
      effects.forEach((effect, m) => {
        table[n * moves + m] = numberOf(applyEffect(pieces(n), effect))
      })
    }
    return table
  }
  const tables = {
    edgeOrderMoves: moveTable(
      new Int16Array(EDGE_ORDERS * moves),
      (n) => ({ ...unmoved, edges: edgeOrderFromNumber(n) }),
      ({ edges }) => edgeOrderNumber(edges),
    ),
    flipMoves: moveTable(
      new Int8Array(EDGE_FLIPS * moves),
      (n) => ({ ...unmoved, flips: flipsFromNumber(n) }),
      ({ flips }) => flipNumber(flips),
    ),
    twistMoves: moveTable(
      new Int8Array(MIDDLE_TWISTS * moves),
      (n) => ({ ...unmoved, twists: twistsFromNumber(n) }),
      ({ twists }) => twistNumber(twists),
    ),
    distance: new Int8Array(POSITIONS).fill(-1),
  }

  // Positions waiting to have their moves tried, nearest to solved first.
  const queue = new Int32Array(POSITIONS)
  let [head, tail] = [0, 1]
  tables.distance[0] = 0
  while (head < tail) {
    const position = queue[head++]
    const next = tables.distance[position] + 1
    for (let m = 0; m < moves; m++) {
      const after = nextPosition(tables, position, m)
      if (tables.distance[after] === -1) {
        tables.distance[after] = next
        queue[tail++] = after
      }
    }
  }
  return tables
}

let tables: Tables | undefined

/** The tables, built the first time they're needed. */
export function solverTables(): Tables {
  tables ??= buildTables()
  return tables
}

/** Builds the tables now, so the first solve is quick. */
export function initPyraminxSolver(): void {
  solverTables()
}

/**
 * A shortest list of moves that solves the Pyraminx described by
 * `facelets` (see toPyraminxFacelets): layer turns, then tip twists. Its
 * U, L, R and B are the corners as the Pyraminx was read: the solver is
 * given it as the user holds it (see pyraminxAsShown). Throws for a
 * Pyraminx that can't exist.
 */
export function solvePyraminx(facelets: string): PyraminxMove[] {
  const solver = solverTables()
  let position = positionNumber(piecesFromFacelets(facelets))
  if (solver.distance[position] === -1) {
    throw new Error("This Pyraminx can't be solved") // can't happen: checked above
  }
  const moves: PyraminxMove[] = []
  while (solver.distance[position] > 0) {
    const closer = solver.distance[position] - 1
    const m = LAYER_MOVES.findIndex(
      (_, m) => solver.distance[nextPosition(solver, position, m)] === closer,
    )
    moves.push(LAYER_MOVES[m])
    position = nextPosition(solver, position, m)
  }

  // Every layer is in place: each tip needs no twist, or one either way.
  const layersDone = applyMoves([...facelets], moves)
  TIPS.forEach((tip, i) => {
    const base = PYRAMINX_CORNERS[i].toLowerCase() as PyraminxMove
    const twist = [[], [base], [`${base}'` as PyraminxMove]].find((turns) => {
      const turned = applyMoves(layersDone, turns)
      return tip.cells.every((cell) => turned[cell] === HOME[cell])
    })
    if (!twist) throw new Error(`Not a real tip: ${tip.name}`)
    moves.push(...twist)
  })
  return moves
}

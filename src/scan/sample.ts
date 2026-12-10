/**
 * Reading the squares of one side from the camera: 9 on a 3x3, 4 on a 2x2,
 * 16 on a 4x4, 25 on a 5x5, or a Pyraminx's 9 triangles.
 *
 * grabFrame copies the part of the camera's picture under the on-screen
 * guide into a small square of pixels. readSquares (or inspectTriangles)
 * then works out one colour for each square. It only needs plain numbers,
 * so tests can make up pictures without a camera.
 */

import type { Rgb } from './colorSpace.ts'
import { shownPart } from './viewfinder.ts'

/**
 * Pixels as a canvas gives them: 4 numbers per pixel (red, green, blue, and
 * alpha, how see-through it is, which isn't used here), row by row from the
 * top left.
 */
export interface Pixels {
  readonly data: ArrayLike<number>
  readonly width: number
  readonly height: number
}

/**
 * How many pixels across a grabbed picture is: 40 for each square of a
 * 3x3, 60 of a 2x2, 30 of a 4x4, 24 of a 5x5. That's plenty for a 4x4 or
 * 5x5 too: tried on made-up pictures of a side, shrunk as a camera's would
 * be, with thin plastic between the stickers, up to 4° crooked and 4% of
 * the guide off-centre, their squares read and look framed as well as a
 * 3x3's do at 40, and no better at 40 themselves.
 *
 * A 5x5 held more crooked than that reads worse than a 3x3 does, but not
 * for want of pixels: its squares are smaller, so the same slip puts the
 * middle of a corner square on its neighbour. Neither a bigger picture
 * nor reading less of each square helped; the live dots show the user
 * when it's lined up.
 */
export const GRAB_SIZE = 120

/**
 * Copies the part of the camera's picture under the guide, at GRAB_SIZE
 * pixels square. Null while the camera has no picture yet.
 *
 * `mirrored`: the picture is shown flipped left to right, as a laptop's
 * camera usually is. The pixels are still copied the camera's own way
 * round, which is how the side really looks; only which part of the
 * picture is under the guide changes.
 */
export function grabFrame(
  video: HTMLVideoElement,
  guide: Element,
  { mirrored = false }: { mirrored?: boolean } = {},
): Pixels | null {
  if (video.videoWidth === 0 || video.videoHeight === 0) return null
  const shown = video.getBoundingClientRect()
  const box = guide.getBoundingClientRect()
  const fromLeft = box.left - shown.left
  const area = shownPart(
    {
      x: mirrored ? shown.width - fromLeft - box.width : fromLeft,
      y: box.top - shown.top,
      width: box.width,
      height: box.height,
    },
    shown,
    { width: video.videoWidth, height: video.videoHeight },
  )
  const canvas = document.createElement('canvas')
  canvas.width = GRAB_SIZE
  canvas.height = GRAB_SIZE
  // willReadFrequently: keeps the pixels where reading them back is quick.
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  context.drawImage(
    video,
    area.x,
    area.y,
    area.width,
    area.height,
    0,
    0,
    GRAB_SIZE,
    GRAB_SIZE,
  )
  return context.getImageData(0, 0, GRAB_SIZE, GRAB_SIZE)
}

/**
 * One square (or a Pyraminx's triangle) of a picture: its colour, how much
 * of it was glare, and how dark its edge is.
 */
export interface Square {
  color: Rgb
  /** The share of its pixels left out as glare, 0 to 1. */
  glare: number
  /**
   * How much darker the darkest part of its edge is than its middle, 0 to
   * 1. On a cube that's the black plastic (or the gap between pieces)
   * round each sticker, so it's high; on a wall or a table it's near 0.
   */
  edge: number
}

/**
 * Each square in a picture of one side with `size` squares along each edge
 * (3 for a 3x3, 2 for a 2x2, 4 for a 4x4, 5 for a 5x5), row by row from
 * the top left: on a 3x3 the centre is number 4, on a 5x5 number 12.
 */
export function inspectSquares(pixels: Pixels, size = 3): Square[] {
  const squares: Square[] = []
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      squares.push(readSquare(pixels, column, row, size))
    }
  }
  return squares
}

/** Just the colour of each square, as inspectSquares. */
export function readSquares(pixels: Pixels, size = 3): Rgb[] {
  return inspectSquares(pixels, size).map(({ color }) => color)
}

/**
 * How much of each square to read, across and down: the middle half. The
 * edges are often the black plastic between stickers, or part of the next
 * sticker when the cube isn't lined up exactly.
 */
const MIDDLE = 0.5

function readSquare(
  { data, width, height }: Pixels,
  column: number,
  row: number,
  size: number,
): Square {
  const margin = (1 - MIDDLE) / 2
  const across = (n: number) => Math.round((n * width) / size)
  const down = (n: number) => Math.round((n * height) / size)
  const [left, right] = [across(column + margin), across(column + 1 - margin)]
  const [top, bottom] = [down(row + margin), down(row + 1 - margin)]
  const square = emptyReading()
  for (let y = down(row); y < down(row + 1); y++) {
    for (let x = across(column); x < across(column + 1); x++) {
      const inMiddle = x >= left && x < right && y >= top && y < bottom
      addPixel(square, data, (y * width + x) * 4, inMiddle)
    }
  }
  return squareFrom(square)
}

/**
 * The pixels of one square (or triangle) so far: the colours of its
 * middle, and how bright each pixel round the middle is (its brightest
 * channel).
 */
interface Reading {
  colors: Rgb[]
  edges: number[]
}

const emptyReading = (): Reading => ({ colors: [], edges: [] })

function addPixel(
  reading: Reading,
  data: ArrayLike<number>,
  i: number,
  inMiddle: boolean,
) {
  if (inMiddle) {
    reading.colors.push([data[i], data[i + 1], data[i + 2]])
  } else {
    reading.edges.push(Math.max(data[i], data[i + 1], data[i + 2]))
  }
}

function squareFrom({ colors, edges }: Reading): Square {
  const kept = withoutGlare(colors)
  const color = median(kept)
  const middle = Math.max(...color)
  return {
    color,
    glare: (colors.length - kept.length) / colors.length,
    edge: middle > 0 ? Math.max(0, 1 - darkest(edges) / middle) : 0,
  }
}

/**
 * How much of each triangle to read: the middle of it, half as big across
 * as the triangle (a quarter of it), as for a square (see MIDDLE). Its
 * edges are the black plastic between a Pyraminx's triangles, or part of
 * the next one if it isn't lined up exactly.
 */
const TRIANGLE_MIDDLE = 0.5

/**
 * Where a point of a picture of a Pyraminx's side is: which of its 9
 * triangles (numbered as in pyraminx/pyraminx.ts: 0 at the top, then rows
 * of 3 and 5 from the left), and how far it is from the triangle's nearest
 * side: 0 on a side, 1 at the very middle. Null outside the side.
 *
 * The side is lined up with the triangle guide, a corner on top. The
 * picture is of the guide's box, which the triangle fills: its top corner
 * is the middle of the top edge, and its other two corners are the bottom
 * corners. `x` and `y` are how far across and down the picture the point
 * is, 0 to 1. (The box is wider than tall, but grabFrame stretches it into
 * a square picture. That moves every point in proportion, so the same
 * shares of the way across and down still land in the same triangle.)
 */
export function triangleAt(
  x: number,
  y: number,
): { n: number; fromEdge: number } | null {
  // How many thirds of the way the point is from the top corner towards
  // the bottom left one (i) and the bottom right one (j), as for
  // triangleCornerShares in pyraminx/pyraminx.ts.
  const i = 1.5 * y - 3 * x + 1.5
  const j = 1.5 * y + 3 * x - 1.5
  if (i < 0 || j < 0 || i + j >= 3) return null
  const [wholeI, wholeJ] = [Math.floor(i), Math.floor(j)]
  const [partI, partJ] = [i - wholeI, j - wholeJ]
  // Each step of a third along each way makes a diamond of two triangles:
  // one pointing up, nearer the top corner, and one pointing down.
  const up = partI + partJ < 1
  const row = wholeI + wholeJ + (up ? 0 : 1)
  const along = 2 * wholeJ + (up ? 0 : 1)
  // How near the point is to each of the triangle's corners, 0 to 1 (all
  // a third at its very middle): the least is how near it is to a side.
  const nearness = up
    ? [1 - partI - partJ, partI, partJ]
    : [1 - partJ, 1 - partI, partI + partJ - 1]
  return { n: row * row + along, fromEdge: 3 * Math.min(...nearness) }
}

/**
 * Each of the 9 triangles in a picture of a Pyraminx's side, as
 * inspectSquares does for a cube's squares: numbered as in
 * pyraminx/pyraminx.ts, 0 at the top. Each is read near its middle (see
 * triangleAt), away from the black plastic round it.
 */
export function inspectTriangles({ data, width, height }: Pixels): Square[] {
  const triangles = Array.from({ length: 9 }, emptyReading)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = triangleAt((x + 0.5) / width, (y + 0.5) / height)
      if (!at) continue
      const inMiddle = at.fromEdge >= 1 - TRIANGLE_MIDDLE
      addPixel(triangles[at.n], data, (y * width + x) * 4, inMiddle)
    }
  }
  return triangles.map(squareFrom)
}

/**
 * About how bright the darkest part of the edge is: a tenth of it is
 * darker. A few dark specks don't count, but a thin black line all round
 * does.
 */
function darkest(brightness: number[]): number {
  const sorted = [...brightness].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 10)] ?? 0
}

/**
 * Glare is a shiny patch where light bounces straight off the sticker into
 * the camera. It comes out nearly pure white (all three channels close to
 * full) whatever colour the sticker is.
 */
const GLARE = 235

/**
 * Leaves glare out. If that would leave less than a quarter of the square,
 * it's not glare: the sticker is white and brightly lit, so keep it all.
 */
function withoutGlare(colors: Rgb[]): Rgb[] {
  const rest = colors.filter((color) => Math.min(...color) < GLARE)
  return rest.length >= colors.length / 4 ? rest : colors
}

/**
 * The middle value of each channel. Unlike the average, a few odd pixels
 * (a speck of dirt, a reflection, a scratch) can't pull it off: they'd have
 * to be half the square.
 */
function median(colors: Rgb[]): Rgb {
  const middle = (channel: 0 | 1 | 2) => {
    const values = colors.map((color) => color[channel]).sort((a, b) => a - b)
    return values[Math.floor(values.length / 2)]
  }
  return [middle(0), middle(1), middle(2)]
}

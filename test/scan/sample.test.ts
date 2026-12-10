import { afterEach, describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../helpers/seededRandom.ts'
import type { Rgb } from '../../src/scan/colorSpace.ts'
import {
  grabFrame,
  GRAB_SIZE,
  inspectSquares,
  inspectTriangles,
  readSquares,
  triangleAt,
  type Pixels,
} from '../../src/scan/sample.ts'

/** A made-up picture, coloured pixel by pixel. */
function picture(
  width: number,
  height: number,
  colorAt: (x: number, y: number) => Rgb,
): Pixels {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data.set([...colorAt(x, y), 255], (y * width + x) * 4)
    }
  }
  return { data, width, height }
}

const NINE: Rgb[] = [
  [200, 30, 40],
  [240, 100, 30],
  [210, 200, 50],
  [20, 150, 80],
  [200, 200, 200],
  [20, 70, 160],
  [100, 10, 20],
  [120, 50, 15],
  [180, 180, 180],
]

/** Which of the 9 squares a pixel is in, and how far across and down it, 0 to 1. */
function whereIn(size: number, x: number, y: number) {
  const cell = size / 3
  const [column, row] = [Math.floor(x / cell), Math.floor(y / cell)]
  return {
    square: row * 3 + column,
    across: x / cell - column,
    down: y / cell - row,
  }
}

describe('readSquares', () => {
  it('reads each square, row by row from the top left', () => {
    const pixels = picture(120, 120, (x, y) => NINE[whereIn(120, x, y).square])
    expect(readSquares(pixels)).toEqual(NINE)
  })

  it("reads a 2x2's side as 4 squares", () => {
    const FOUR = NINE.slice(0, 4)
    const pixels = picture(120, 120, (x, y) => {
      const square = Math.floor(y / 60) * 2 + Math.floor(x / 60)
      return FOUR[square]
    })
    expect(readSquares(pixels, 2)).toEqual(FOUR)
    expect(inspectSquares(pixels, 2)).toHaveLength(4)
  })

  it("reads a 4x4's side as 16 squares of 30 pixels, and sees the plastic round each", () => {
    // Thin plastic between the stickers: under 2 pixels each side.
    const colors = Array.from({ length: 16 }, (_, n) => NINE[n % 9])
    const pixels = picture(GRAB_SIZE, GRAB_SIZE, (x, y) => {
      const size = GRAB_SIZE / 4
      const [across, down] = [(x % size) / size, (y % size) / size]
      const nearEdge = Math.min(across, down, 1 - across, 1 - down) < 0.05
      return nearEdge
        ? [20, 20, 20]
        : colors[Math.floor(y / size) * 4 + Math.floor(x / size)]
    })
    const squares = inspectSquares(pixels, 4)
    expect(squares.map(({ color }) => color)).toEqual(colors)
    for (const { edge } of squares) expect(edge).toBeGreaterThan(0.75)
  })

  it("reads a 5x5's side as 25 squares of 24 pixels, and sees the plastic round each, even held a little crooked", () => {
    const colors = Array.from({ length: 25 }, (_, n) => NINE[(n * 4) % 9])
    // Drawn five times as big, then shrunk as a camera's picture would be:
    // each pixel the average of 25. The side is turned 3° and sits 3% of
    // the guide off-centre each way, with plastic round each sticker.
    const [big, angle, shift, gap] = [
      GRAB_SIZE * 5,
      (3 * Math.PI) / 180,
      0.03,
      0.07,
    ]
    const sums = new Float64Array(GRAB_SIZE * GRAB_SIZE * 3)
    for (let y = 0; y < big; y++) {
      for (let x = 0; x < big; x++) {
        const [dx, dy] = [x / big - 0.5 - shift, y / big - 0.5 - shift]
        const u = (dx * Math.cos(angle) + dy * Math.sin(angle) + 0.5) * 5
        const v = (dy * Math.cos(angle) - dx * Math.sin(angle) + 0.5) * 5
        const [column, row] = [Math.floor(u), Math.floor(v)]
        const [across, down] = [u - column, v - row]
        const onPlastic =
          Math.min(across, down, 1 - across, 1 - down) < gap ||
          Math.min(column, row) < 0 ||
          Math.max(column, row) > 4
        const rgb = onPlastic ? [20, 20, 20] : colors[row * 5 + column]
        const i = (Math.floor(y / 5) * GRAB_SIZE + Math.floor(x / 5)) * 3
        rgb.forEach((value, c) => (sums[i + c] += value / 25))
      }
    }
    const pixels = picture(GRAB_SIZE, GRAB_SIZE, (x, y) => {
      const i = (y * GRAB_SIZE + x) * 3
      const round = (c: number) => Math.round(sums[i + c])
      return [round(0), round(1), round(2)]
    })
    const squares = inspectSquares(pixels, 5)
    expect(squares.map(({ color }) => color)).toEqual(colors)
    for (const { edge } of squares) expect(edge).toBeGreaterThan(0.6)
  })

  it('works when the size is not a multiple of 3', () => {
    const pixels = picture(100, 100, (x, y) => NINE[whereIn(100, x, y).square])
    expect(readSquares(pixels)).toEqual(NINE)
  })

  it('ignores the edges of each square: black plastic and neighbouring stickers', () => {
    const pixels = picture(120, 120, (x, y) => {
      const { square, across, down } = whereIn(120, x, y)
      const nearEdge = Math.min(across, down, 1 - across, 1 - down) < 0.22
      return nearEdge ? [0, 0, 0] : NINE[square]
    })
    expect(readSquares(pixels)).toEqual(NINE)
  })

  it('takes the middle value, so specks of dirt and noise make no difference', () => {
    const random = seededRandom(1)
    const pixels = picture(120, 120, (x, y) =>
      random() < 0.3
        ? [random() * 255, random() * 255, random() * 255]
        : NINE[whereIn(120, x, y).square],
    )
    expect(readSquares(pixels)).toEqual(NINE)
  })

  it('leaves out glare, even when it covers more than half the square', () => {
    const red: Rgb = [200, 30, 40]
    const pixels = picture(120, 120, (_, y) =>
      // The middle of the top row of squares is y = 10 to 29: glare covers
      // 12 of those 20 rows.
      y < 22 ? [250, 248, 245] : red,
    )
    expect(readSquares(pixels).slice(0, 3)).toEqual([red, red, red])
  })

  it('says how much of each square was glare', () => {
    const pixels = picture(120, 120, (_, y) =>
      y < 22 ? [250, 248, 245] : [200, 30, 40],
    )
    const glare = inspectSquares(pixels).map((square) => square.glare)
    expect(glare).toEqual([0.6, 0.6, 0.6, 0, 0, 0, 0, 0, 0])
  })

  it('sees the dark edge round each sticker on a cube, and none on a flat picture', () => {
    const framed = picture(120, 120, (x, y) => {
      const { square, across, down } = whereIn(120, x, y)
      const nearEdge = Math.min(across, down, 1 - across, 1 - down) < 0.06
      return nearEdge ? [20, 20, 20] : NINE[square]
    })
    for (const { edge } of inspectSquares(framed)) {
      expect(edge).toBeGreaterThan(0.75) // even the darkest, [100, 10, 20]
    }
    const flat = picture(120, 120, (x, y) => NINE[whereIn(120, x, y).square])
    expect(inspectSquares(flat).map(({ edge }) => edge)).toEqual(
      Array(9).fill(0),
    )
  })

  it('ignores a few dark specks round a square', () => {
    const random = seededRandom(2)
    const pixels = picture(120, 120, () =>
      random() < 0.05 ? [0, 0, 0] : [200, 200, 200],
    )
    for (const { edge } of inspectSquares(pixels)) {
      expect(edge).toBeLessThan(0.1)
    }
  })

  it('keeps a brightly lit white square that looks like glare all over', () => {
    const pixels = picture(120, 120, (x) =>
      x % 10 === 0 ? [225, 225, 225] : [245, 245, 245],
    )
    expect(readSquares(pixels)[4]).toEqual([245, 245, 245])
    expect(inspectSquares(pixels)[4].glare).toBe(0) // not glare: it's white
  })
})

describe('grabFrame', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const at = (left: number, top: number, width: number, height: number) => () =>
    ({ left, top, width, height }) as DOMRect

  /** A 1280×720 camera picture in a 360×640 box, with a 280 px guide in the middle. */
  function phoneHeldUpright() {
    const video = document.createElement('video')
    Object.defineProperty(video, 'videoWidth', { value: 1280 })
    Object.defineProperty(video, 'videoHeight', { value: 720 })
    video.getBoundingClientRect = at(16, 100, 360, 640)
    const guide = document.createElement('div')
    guide.getBoundingClientRect = at(16 + 40, 100 + 180, 280, 280)
    return { video, guide }
  }

  function fakeCanvas() {
    const pixels = picture(GRAB_SIZE, GRAB_SIZE, () => [1, 2, 3])
    const context = {
      drawImage: vi.fn(),
      getImageData: vi.fn(() => pixels),
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D,
    )
    return { context, pixels }
  }

  it('copies the part of the picture under the guide', () => {
    const { video, guide } = phoneHeldUpright()
    const { context, pixels } = fakeCanvas()

    expect(grabFrame(video, guide)).toBe(pixels)
    // The picture is scaled to 1137.8 × 640 to fill the box, so the 280 px
    // guide covers 315 of the camera's pixels, in the middle of its picture.
    expect(context.drawImage).toHaveBeenCalledWith(
      video,
      expect.closeTo(482.5),
      expect.closeTo(202.5),
      expect.closeTo(315),
      expect.closeTo(315),
      0,
      0,
      GRAB_SIZE,
      GRAB_SIZE,
    )
    expect(context.getImageData).toHaveBeenCalledWith(
      0,
      0,
      GRAB_SIZE,
      GRAB_SIZE,
    )
  })

  it('copies the part under the guide when the picture is shown mirrored', () => {
    const { video, guide } = phoneHeldUpright()
    // The guide 40 px left of the middle: on a mirrored picture that's the
    // part of the camera's own picture 40 px right of its middle.
    guide.getBoundingClientRect = at(16, 100 + 180, 280, 280)
    const { context } = fakeCanvas()
    grabFrame(video, guide)
    grabFrame(video, guide, { mirrored: true })
    const [plain, mirrored] = context.drawImage.mock.calls.map(
      (call) => call[1] as number,
    )
    expect(plain).toBeCloseTo(482.5 - 45)
    expect(mirrored).toBeCloseTo(482.5 + 45)
  })

  it('gives nothing until the camera has a picture', () => {
    const video = document.createElement('video')
    const { context } = fakeCanvas()
    expect(grabFrame(video, document.createElement('div'))).toBeNull()
    expect(context.drawImage).not.toHaveBeenCalled()
  })

  it('gives nothing if the browser has no canvas to draw on', () => {
    const { video, guide } = phoneHeldUpright()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    expect(grabFrame(video, guide)).toBeNull()
  })
})

describe('triangleAt', () => {
  /** A point a share of the way across and down the picture of the guide's box. */
  const at = (x: number, y: number) => triangleAt(x, y)?.n ?? null

  it('finds each triangle of a Pyraminx side by its middle', () => {
    // The middle of each triangle, as shares of the box: the top one, then
    // rows of 3 and 5. A triangle pointing up has its middle a third of
    // the way up from its flat side; one pointing down, a third down.
    const middles: [number, number][] = [
      [3 / 6, 2 / 9],
      [2 / 6, 5 / 9],
      [3 / 6, 4 / 9],
      [4 / 6, 5 / 9],
      [1 / 6, 8 / 9],
      [2 / 6, 7 / 9],
      [3 / 6, 8 / 9],
      [4 / 6, 7 / 9],
      [5 / 6, 8 / 9],
    ]
    middles.forEach(([x, y], n) => {
      expect(triangleAt(x, y)).toEqual({ n, fromEdge: expect.closeTo(1, 9) })
    })
  })

  it('is nothing outside the triangle, beside it in the corners of the box', () => {
    expect(at(0.05, 0.1)).toBeNull()
    expect(at(0.95, 0.1)).toBeNull()
    expect(at(0.5, 0.01)).toBe(0) // just inside the top corner
    expect(at(0.02, 0.99)).toBe(4) // the bottom left corner
    expect(at(0.98, 0.99)).toBe(8)
  })

  it('says how near each point is to a side of its triangle', () => {
    // Halfway from the top triangle's middle to its flat side.
    expect(triangleAt(0.5, (2 / 9 + 1 / 3) / 2)?.fromEdge).toBeCloseTo(0.5)
    expect(triangleAt(0.5, 1 / 3 - 0.001)?.fromEdge).toBeLessThan(0.01)
  })
})

describe('inspectTriangles', () => {
  /** A side of a Pyraminx in these colours, framed in black plastic, lined up with the guide. */
  const side = (colors: readonly Rgb[], plastic = true) =>
    picture(GRAB_SIZE, GRAB_SIZE, (x, y) => {
      const at = triangleAt((x + 0.5) / GRAB_SIZE, (y + 0.5) / GRAB_SIZE)
      if (!at) return [119, 119, 119]
      return plastic && at.fromEdge < 0.2 ? [15, 15, 15] : colors[at.n]
    })

  it('reads the colour of each of the 9 triangles, near its middle', () => {
    expect(inspectTriangles(side(NINE)).map(({ color }) => color)).toEqual(NINE)
  })

  it('leaves out the black plastic round each triangle, and the wall beside the side', () => {
    const triangles = inspectTriangles(side(NINE))
    for (const { edge, glare } of triangles) {
      expect(edge).toBeGreaterThan(0.7)
      expect(glare).toBe(0)
    }
    // A flat picture has no dark edges: it's not a Pyraminx.
    for (const { edge } of inspectTriangles(side(NINE, false))) {
      expect(edge).toBe(0)
    }
  })

  it('reads each triangle right when the side is a little off-centre', () => {
    // Moved 3% of the guide to the right: the middles are still inside.
    const shifted = picture(GRAB_SIZE, GRAB_SIZE, (x, y) => {
      const at = triangleAt((x + 0.5) / GRAB_SIZE - 0.03, (y + 0.5) / GRAB_SIZE)
      if (!at) return [119, 119, 119]
      return at.fromEdge < 0.2 ? [15, 15, 15] : NINE[at.n]
    })
    expect(inspectTriangles(shifted).map(({ color }) => color)).toEqual(NINE)
  })
})

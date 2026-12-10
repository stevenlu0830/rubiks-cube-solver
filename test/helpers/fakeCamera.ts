import { vi, type Mock } from 'vitest'
import type { Color } from '../../src/cube/state.ts'
import type { Rgb } from '../../src/scan/colorSpace.ts'
import { GRAB_SIZE, triangleAt, type Pixels } from '../../src/scan/sample.ts'
import { STICKER_COLORS } from '../../src/view/colors.ts'

/** A stream handed out by the fake camera. */
export interface FakeStream {
  stream: MediaStream
  /** Its one video track. Dispatch an 'ended' event on it to cut the camera off. */
  track: EventTarget & {
    stop: Mock<() => void>
    /** Called to switch the torch on or off. */
    applyConstraints: Mock<(constraints: unknown) => Promise<void>>
  }
}

interface FakeCameraOptions {
  /** Which way the camera faces: a phone's back camera, or a laptop's, facing the user. */
  facing?: 'environment' | 'user'
  /** Whether it has a torch (a light), as many Android phones' back cameras do. */
  torch?: boolean
}

/**
 * Pretends the browser can use a camera, which the test environment can't.
 * Every stream it hands out is kept in `opened`, so tests can check it was
 * switched off. Make it refuse with e.g.
 * `getUserMedia.mockRejectedValueOnce(new DOMException('', 'NotAllowedError'))`.
 *
 * The test environment can't play video or draw it on a canvas either, so
 * those are faked too: `show` sets the colours a photo will read (sticker
 * colour names, or exact [red, green, blue] colours: 9 for a side of a 3x3,
 * 4 for a 2x2, 16 for a 4x4), each framed in black plastic like a real
 * cube, optionally with a patch of glare covering part of the middle of
 * every square. `showTriangles` does the same for a side of a Pyraminx,
 * lined up with the triangle guide.
 */
export function fakeCamera({
  facing = 'environment',
  torch = false,
}: FakeCameraOptions = {}) {
  const opened: FakeStream[] = []
  const getUserMedia = vi.fn(async (constraints: MediaStreamConstraints) => {
    void constraints
    const track = Object.assign(new EventTarget(), {
      stop: vi.fn(),
      getSettings: () => ({ facingMode: facing }),
      getCapabilities: () => (torch ? { torch: true } : {}),
      applyConstraints: vi.fn(async (constraints: unknown) => {
        void constraints
      }),
    })
    const stream = {
      getTracks: () => [track],
      getVideoTracks: () => [track],
    } as unknown as MediaStream
    opened.push({ stream, track })
    return stream
  })
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia },
    configurable: true,
  })

  let picture = sidePicture(Array<Color>(9).fill('white'))
  const play = vi
    .spyOn(HTMLMediaElement.prototype, 'play')
    .mockResolvedValue(undefined)
  const pause = vi
    .spyOn(HTMLMediaElement.prototype, 'pause')
    .mockImplementation(() => {})
  spies.push(
    play,
    pause,
    vi
      .spyOn(HTMLVideoElement.prototype, 'videoWidth', 'get')
      .mockReturnValue(640),
    vi
      .spyOn(HTMLVideoElement.prototype, 'videoHeight', 'get')
      .mockReturnValue(480),
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage() {},
      getImageData: () => picture,
    } as unknown as CanvasRenderingContext2D),
  )

  /**
   * Puts a side with these colours (row by row from the top left: 9, 4 or
   * 16 of them) in front of the camera. With `plastic: false`, there's no
   * black between the squares: a flat picture, like a poster, rather than a
   * cube.
   */
  const show = (
    colors: readonly (Color | Rgb)[],
    { glare = 0, plastic = true }: { glare?: number; plastic?: boolean } = {},
  ) => {
    picture = sidePicture(colors, glare, plastic)
  }
  /** Puts a side of a Pyraminx with these 9 colours (numbered as in pyraminx.ts) in front of the camera. */
  const showTriangles = (
    colors: readonly (Color | Rgb)[],
    { plastic = true }: { plastic?: boolean } = {},
  ) => {
    picture = trianglePicture(colors, plastic)
  }
  return { getUserMedia, opened, play, pause, show, showTriangles }
}

const spies: { mockRestore: () => void }[] = []

/** Takes away the camera added by fakeCamera(). */
export function removeFakeCamera() {
  // @ts-expect-error: removing the stand-in added by fakeCamera()
  delete navigator.mediaDevices
  for (const spy of spies.splice(0)) spy.mockRestore()
}

const rgbOf = (color: Color | Rgb) =>
  typeof color === 'string'
    ? [1, 3, 5].map((i) => parseInt(STICKER_COLORS[color].slice(i, i + 2), 16))
    : color

/**
 * What the triangle guide would grab from a side of a Pyraminx in these
 * colours: each triangle flat, with a rim of black plastic round it, and a
 * grey wall beside the side.
 */
export function trianglePicture(
  colors: readonly (Color | Rgb)[],
  plastic = true,
): Pixels {
  const data = new Uint8ClampedArray(GRAB_SIZE * GRAB_SIZE * 4)
  for (let y = 0; y < GRAB_SIZE; y++) {
    for (let x = 0; x < GRAB_SIZE; x++) {
      const at = triangleAt((x + 0.5) / GRAB_SIZE, (y + 0.5) / GRAB_SIZE)
      const rgb = !at
        ? [120, 120, 120]
        : plastic && at.fromEdge < 0.2
          ? [20, 20, 20]
          : rgbOf(colors[at.n])
      data.set([...rgb, 255], (y * GRAB_SIZE + x) * 4)
    }
  }
  return { data, width: GRAB_SIZE, height: GRAB_SIZE }
}

/**
 * What the guide would grab from a side in these colours: each square flat,
 * with glare over this share of the middle of each (the part that's read),
 * and a rim of black plastic round it.
 */
function sidePicture(
  colors: readonly (Color | Rgb)[],
  glare = 0,
  plastic = true,
): Pixels {
  const data = new Uint8ClampedArray(GRAB_SIZE * GRAB_SIZE * 4)
  const size = Math.round(Math.sqrt(colors.length)) // squares along each edge
  const square = GRAB_SIZE / size
  for (let y = 0; y < GRAB_SIZE; y++) {
    for (let x = 0; x < GRAB_SIZE; x++) {
      // How far across and down the square, 0 to 1.
      const [across, down] = [(x % square) / square, (y % square) / square]
      const shine = down >= 0.25 && down < 0.25 + glare / 2
      const rim = Math.min(across, down, 1 - across, 1 - down) < 0.06
      const color =
        colors[Math.floor(y / square) * size + Math.floor(x / square)]
      const rgb =
        plastic && rim ? [20, 20, 20] : shine ? [252, 252, 250] : rgbOf(color)
      data.set([...rgb, 255], (y * GRAB_SIZE + x) * 4)
    }
  }
  return { data, width: GRAB_SIZE, height: GRAB_SIZE }
}

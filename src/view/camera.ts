import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { perCube, type CubePuzzle } from '../cube/puzzle.ts'

/**
 * The camera looks at the cube's centre from slightly above and to the
 * right, so the front face is big enough to tap while the top and right
 * faces show the cube is 3D. Its position is given as two angles:
 * - azimuth: degrees round to the right of straight-on. Raising it looks the
 *   same as turning the cube clockwise (seen from above): more right face.
 * - elevation: degrees above the cube's middle. Raising it shows more top.
 */
const CAMERA_AZIMUTH = 25
const CAMERA_ELEVATION = 21.5

export const CAMERA_DIRECTION = cameraDirection(
  CAMERA_AZIMUTH,
  CAMERA_ELEVATION,
)
export const CAMERA_FOV = 30

/**
 * The direction from the puzzle's centre to a camera `azimuth` degrees
 * round to the right of straight-on and `elevation` degrees above.
 */
export function cameraDirection(azimuth: number, elevation: number): Vector3 {
  return new Vector3().setFromSphericalCoords(
    1,
    MathUtils.degToRad(90 - elevation),
    MathUtils.degToRad(azimuth),
  )
}

/** The 3D direction that points straight up the screen, for a camera looking from `direction`. */
export function screenUpFor(direction: Vector3): Vector3 {
  const right = new Vector3(0, 1, 0).cross(direction).normalize()
  return direction.clone().cross(right)
}

/** The 3D direction that points straight up the screen, for the cubes' camera. */
export const SCREEN_UP = screenUpFor(CAMERA_DIRECTION)

/** The share of the view left empty round the cube, on every side. */
export const CAMERA_MARGIN = 0.08

/**
 * Half the cube's outer size: a 3x3 spans -1.5 to 1.5 on each axis, a 2x2
 * -1 to 1, a 4x4 -2 to 2, a 5x5 -2.5 to 2.5. The camera moves in closer
 * for a 2x2 and further back for a 4x4 or 5x5, so every cube looks the
 * same size on screen: a 2x2's stickers are bigger, a 4x4's and 5x5's
 * smaller.
 */
export function cubeHalfSize(puzzle: CubePuzzle): number {
  return puzzle.size / 2
}

/**
 * How far from the centre the camera must be for the whole cube to fit on
 * screen with `margin` (a fraction of the view) to spare on every side.
 * Checks all 8 outer corners of the cube, so it works for any screen shape:
 * narrow portrait phones are limited by width, wide screens by height.
 * `halfSize` is the cube's (see cubeHalfSize); the default is a 3x3's.
 */
export function fitCameraDistance(
  direction: Vector3,
  verticalFovDegrees: number,
  aspect: number,
  margin = CAMERA_MARGIN,
  halfSize = 1.5,
): number {
  return fitCameraDistanceTo(
    boxCorners(halfSize),
    direction,
    verticalFovDegrees,
    aspect,
    margin,
  )
}

/** The 8 corners of a cube spanning -halfSize to halfSize on each axis. */
export function boxCorners(halfSize: number): Vector3[] {
  const corners: Vector3[] = []
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      for (const z of [-1, 1]) {
        corners.push(new Vector3(x, y, z).multiplyScalar(halfSize))
      }
    }
  }
  return corners
}

/**
 * How far from the centre the camera must be for all of `points` to fit
 * on screen with `margin` to spare on every side: fitCameraDistance for
 * any shape, such as a Pyraminx's corners.
 */
export function fitCameraDistanceTo(
  points: readonly Vector3[],
  direction: Vector3,
  verticalFovDegrees: number,
  aspect: number,
  margin = CAMERA_MARGIN,
): number {
  const back = direction.clone().normalize()
  const right = new Vector3(0, 1, 0).cross(back).normalize()
  const up = back.clone().cross(right)
  const tanVertical =
    Math.tan(MathUtils.degToRad(verticalFovDegrees) / 2) * (1 - margin)
  const tanHorizontal = tanVertical * aspect

  let distance = 0
  for (const point of points) {
    // The camera sits at back × distance, so a point is this much closer to it
    // than the centre is. It must be far enough away to fit both sideways and vertically.
    const towardCamera = point.dot(back)
    distance = Math.max(
      distance,
      towardCamera + Math.abs(point.dot(right)) / tanHorizontal,
      towardCamera + Math.abs(point.dot(up)) / tanVertical,
    )
  }
  return distance
}

/**
 * Where a camera looks from, and the points that must fit in its view:
 * what the 3D view needs to know to frame a puzzle (see PuzzleCanvas.tsx).
 */
export interface CameraSetup {
  /** From the puzzle's centre towards the camera. */
  direction: Vector3
  /** Points that must all fit on screen, whichever way round the puzzle is shown, and as it turns. */
  fit: readonly Vector3[]
  /**
   * The points to put in the middle of the screen: the puzzle's outline as
   * it sits still, if that's less than `fit`. Without them, `fit`'s.
   */
  centreOn?: readonly Vector3[]
}

/**
 * Moves and aims the camera to frame a puzzle on a canvas `aspect` times as
 * wide as it is tall: from `setup.direction`, just far enough back for all
 * of `setup.fit` to show. It aims at the middle of the puzzle's outline
 * (`setup.centreOn`) as seen from there, so a shape that isn't the same all
 * round, like a Pyraminx (pointed at the top, wide at the bottom), sits in
 * the middle of the canvas.
 */
export function placeCamera(
  camera: PerspectiveCamera,
  setup: CameraSetup,
  aspect: number,
  margin = CAMERA_MARGIN,
): void {
  const back = setup.direction.clone().normalize()
  const right = new Vector3(0, 1, 0).cross(back).normalize()
  const up = back.clone().cross(right)
  const middle = (axis: Vector3) => {
    const along = (setup.centreOn ?? setup.fit).map((point) => point.dot(axis))
    return (Math.min(...along) + Math.max(...along)) / 2
  }
  const target = right
    .clone()
    .multiplyScalar(middle(right))
    .addScaledVector(up, middle(up))
  const distance = fitCameraDistanceTo(
    setup.fit.map((point) => point.clone().sub(target)),
    back,
    camera.fov,
    aspect,
    margin,
  )
  camera.aspect = aspect
  camera.position.copy(target).addScaledVector(back, distance)
  camera.lookAt(target)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

/** The camera for a cube: CAMERA_DIRECTION, fitting the cube's 8 corners. */
export const cubeCamera = perCube((puzzle): CameraSetup => ({
  direction: CAMERA_DIRECTION,
  fit: boxCorners(cubeHalfSize(puzzle)),
}))

import type { CubeState } from '../cube/state.ts'
import { COLOR_LETTERS, LETTER_INK, STICKER_COLORS } from '../view/colors.ts'
import type { PyraminxMove } from './moves.ts'
import {
  FACE_OUTLINES,
  middleOf,
  NET_HEIGHT,
  NET_WIDTH,
  STICKERS_ON_MAP,
  turnOutlinesOnMap,
  type Triangle,
} from './net.ts'
import { PYRAMINX_FACES } from './pyraminx.ts'
import './pyraminx.css'

/** Room round the map, so outlines at its edge aren't cut off. */
const MARGIN = 0.04

interface PyraminxNetProps {
  state: CubeState
  /** Cells to point out (e.g. ones painted wrong), as on the 3D Pyraminx; the rest are dimmed. */
  highlight?: readonly number[]
  /** Write each triangle's colour letter on it (Y, G, B, R), for colour-blind users. */
  letters?: boolean
  /** While solving: the turn about to be made, its corner outlined. */
  turn?: PyraminxMove | null
}

/**
 * A flat map of all four faces of a Pyraminx, unfolded around the front
 * face (see net.ts), so all of it can be seen at once. It's only a picture:
 * triangles are painted on the 3D Pyraminx (PyraminxView.tsx). Unpainted
 * triangles show a "?", as in 3D. Triangles a check points at are
 * outlined, as in 3D, so they can all be seen at once here. While
 * solving, the part the next turn turns is outlined, as the cubes' map
 * outlines the next face to turn (see solve/CubeNet.tsx).
 */
export function PyraminxNet({
  state,
  highlight = [],
  letters = false,
  turn = null,
}: PyraminxNetProps) {
  return (
    <svg
      className="pyraminx-net"
      viewBox={`${-MARGIN} ${-MARGIN} ${NET_WIDTH + 2 * MARGIN} ${NET_HEIGHT + 2 * MARGIN}`}
      role="img"
      aria-label="Map of all four faces"
    >
      {PYRAMINX_FACES.map((face) => (
        <polygon
          key={face}
          className="pyraminx-net-face"
          points={pointsOf(FACE_OUTLINES[face])}
        />
      ))}
      {STICKERS_ON_MAP.map((triangle, cell) => {
        const color = state[cell]
        const [x, y] = middleOf(triangle)
        const mark = color === null ? '?' : letters ? COLOR_LETTERS[color] : ''
        const outlined = highlight.includes(cell)
        return (
          <g
            key={cell}
            className={
              highlight.length > 0 && !outlined
                ? 'pyraminx-net-dimmed'
                : undefined
            }
          >
            <polygon
              className={
                outlined
                  ? 'pyraminx-net-sticker pyraminx-net-outlined'
                  : 'pyraminx-net-sticker'
              }
              points={pointsOf(triangle)}
              // A style, not a fill attribute: pyraminx.css's grey would win over that.
              style={color ? { fill: STICKER_COLORS[color] } : undefined}
              data-cell={cell}
            />
            {mark && (
              <text
                className="pyraminx-net-mark"
                x={x}
                y={y}
                style={color ? { fill: LETTER_INK[color] } : undefined}
              >
                {mark}
              </text>
            )}
          </g>
        )
      })}
      {turn &&
        turnOutlinesOnMap(turn).map((outline, i) => (
          <polygon
            key={i}
            className="pyraminx-net-turning"
            points={pointsOf(outline)}
          />
        ))}
    </svg>
  )
}

/** A triangle's corners as an SVG `points` list. */
function pointsOf(triangle: Triangle): string {
  return triangle.map(([x, y]) => `${round(x)},${round(y)}`).join(' ')
}

const round = (n: number) => Math.round(n * 10_000) / 10_000

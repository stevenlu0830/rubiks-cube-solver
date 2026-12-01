import type { KeyboardEvent } from 'react'
import type { CubeState } from '../cube/state.ts'
import { COLOR_LETTERS, LETTER_INK, STICKER_COLORS } from '../view/colors.ts'
import {
  FACE_OUTLINES,
  middleOf,
  NET_HEIGHT,
  NET_WIDTH,
  STICKERS_ON_MAP,
  type Triangle,
} from './net.ts'
import { PYRAMINX_FACES, triangleName } from './pyraminx.ts'
import './pyraminx.css'

/** Room round the map, so outlines at its edge aren't cut off. */
const MARGIN = 0.04

interface PyraminxNetProps {
  state: CubeState
  /** Called with the cell when a triangle is tapped. Without it, the map is only a picture. */
  onCellTap?: (cell: number) => void
  /** Write each triangle's colour letter on it (Y, G, B, R), for colour-blind users. */
  letters?: boolean
}

/**
 * A flat map of all four faces of a Pyraminx, unfolded around the front
 * face (see net.ts). For now it's where a Pyraminx is painted: each
 * triangle can be tapped, or reached with the Tab key and pressed with
 * Enter or Space. Unpainted triangles show a "?", as on the 3D cubes.
 */
export function PyraminxNet({
  state,
  onCellTap,
  letters = false,
}: PyraminxNetProps) {
  const tappable = onCellTap !== undefined
  return (
    <svg
      className="pyraminx-net"
      viewBox={`${-MARGIN} ${-MARGIN} ${NET_WIDTH + 2 * MARGIN} ${NET_HEIGHT + 2 * MARGIN}`}
      role={tappable ? 'group' : 'img'}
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
        const press = () => onCellTap?.(cell)
        return (
          <g key={cell}>
            <polygon
              className="pyraminx-net-sticker"
              points={pointsOf(triangle)}
              // A style, not a fill attribute: pyraminx.css's grey would win over that.
              style={color ? { fill: STICKER_COLORS[color] } : undefined}
              data-cell={cell}
              {...(tappable && {
                role: 'button',
                tabIndex: 0,
                'aria-label': `${triangleName(cell)}, ${color ?? 'not painted'}`,
                onClick: press,
                onKeyDown: (event: KeyboardEvent) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault() // Space would scroll the page
                  press()
                },
              })}
            />
            {mark && (
              <text
                className="pyraminx-net-mark"
                x={x}
                y={y}
                style={color ? { fill: LETTER_INK[color] } : undefined}
                aria-hidden="true"
              >
                {mark}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

/** A triangle's corners as an SVG `points` list. */
function pointsOf(triangle: Triangle): string {
  return triangle.map(([x, y]) => `${round(x)},${round(y)}`).join(' ')
}

const round = (n: number) => Math.round(n * 10_000) / 10_000

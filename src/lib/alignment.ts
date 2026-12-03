import type { FieldObject, LineObject, TextObject } from '../types'
import { PAGE_WIDTH } from './layout'

export type AlignableObject = TextObject | LineObject | FieldObject

export interface AlignmentGuide {
  x1: number
  y1: number
  x2: number
  y2: number
}

interface SnapResult {
  x: number
  y: number
  guides: AlignmentGuide[]
}

interface Match {
  offset: number
  position: number
  start: number
  end: number
  pageCenter: boolean
}

const SNAP_DISTANCE = 6

function closestMatch(
  moving: number[],
  targets: Array<{ position: number; start: number; end: number; pageCenter: boolean }>,
  distance: number,
  origin: number,
  minOrigin: number,
  maxOrigin: number,
) {
  let best: Match | null = null
  for (const [index, anchor] of moving.entries()) {
    for (const target of targets) {
      if (target.pageCenter && index !== 1) continue
      const offset = target.position - anchor
      if (
        Math.abs(offset) <= distance &&
        origin + offset >= minOrigin &&
        origin + offset <= maxOrigin &&
        (!best || Math.abs(offset) < Math.abs(best.offset))
      ) {
        best = { ...target, offset }
      }
    }
  }
  return best
}

export function snapAlignableObject(
  object: AlignableObject,
  x: number,
  y: number,
  peers: AlignableObject[],
  pageHeight: number,
  scale: number,
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
): SnapResult {
  const snapDistance = SNAP_DISTANCE / scale
  const otherObjects = peers.filter((peer) => peer.id !== object.id)
  const xTargets = [
    ...otherObjects.flatMap((peer) => [
      { position: peer.x, start: peer.y, end: peer.y + peer.height, pageCenter: false },
      { position: peer.x + peer.width / 2, start: peer.y, end: peer.y + peer.height, pageCenter: false },
      { position: peer.x + peer.width, start: peer.y, end: peer.y + peer.height, pageCenter: false },
    ]),
  ]
  const yTargets = [
    { position: pageHeight / 2, start: 0, end: PAGE_WIDTH, pageCenter: true },
    ...otherObjects.flatMap((peer) => [
      { position: peer.y, start: peer.x, end: peer.x + peer.width, pageCenter: false },
      { position: peer.y + peer.height / 2, start: peer.x, end: peer.x + peer.width, pageCenter: false },
      { position: peer.y + peer.height, start: peer.x, end: peer.x + peer.width, pageCenter: false },
    ]),
  ]
  const vertical = closestMatch(
    [x, x + object.width / 2, x + object.width],
    xTargets,
    snapDistance,
    x,
    bounds.minX,
    bounds.maxX,
  )
  const horizontal = closestMatch(
    [y, y + object.height / 2, y + object.height],
    yTargets,
    snapDistance,
    y,
    bounds.minY,
    bounds.maxY,
  )
  const snappedX = x + (vertical?.offset ?? 0)
  const snappedY = y + (horizontal?.offset ?? 0)
  const guides: AlignmentGuide[] = []

  if (vertical) {
    guides.push({
      x1: vertical.position,
      y1: vertical.pageCenter ? 0 : Math.min(snappedY, vertical.start),
      x2: vertical.position,
      y2: vertical.pageCenter ? pageHeight : Math.max(snappedY + object.height, vertical.end),
    })
  }
  if (horizontal) {
    guides.push({
      x1: horizontal.pageCenter ? 0 : Math.min(snappedX, horizontal.start),
      y1: horizontal.position,
      x2: horizontal.pageCenter ? PAGE_WIDTH : Math.max(snappedX + object.width, horizontal.end),
      y2: horizontal.position,
    })
  }

  return { x: snappedX, y: snappedY, guides }
}

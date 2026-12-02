import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { GripVertical } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import { InitialsBadge } from '../components/InitialsBadge'
import { firstName } from '../lib/signers'
import { useStore } from '../store'
import type { Signer } from '../types'

/** Height of one person's row. Rows are placed by this, so dragging is simple arithmetic. */
const ROW = 48

interface DragGesture {
  id: string
  pointerId: number
  startY: number
  startIndex: number
  cleanup: () => void
}

interface SequenceDialogProps {
  recipients: Signer[]
  /** Who goes first, if someone was picked. Everyone else follows in the order they were added. */
  firstId: string | null
  onClose: () => void
}

/**
 * Who the file is sent to, and in what order. With "Send in order" on, rows can be
 * dragged and each person gets the file after the one before; off, everyone gets it at once.
 */
export function SequenceDialog({ recipients, firstId, onClose }: SequenceDialogProps) {
  const finishSend = useStore((state) => state.finishSend)
  const [order, setOrder] = useState(() => {
    const ids = recipients.map((signer) => signer.id)
    return firstId && ids.includes(firstId) ? [firstId, ...ids.filter((id) => id !== firstId)] : ids
  })
  const [dragging, setDragging] = useState<{ id: string; offset: number } | null>(null)
  // "Share first with…" means an order is wanted; "Share with recipients" starts with everyone at once.
  const [inOrder, setInOrder] = useState(firstId !== null)
  const drag = useRef<DragGesture | null>(null)

  // People removed from the document while this is open simply drop out.
  const ordered = order.flatMap((id) => recipients.find((signer) => signer.id === id) ?? [])

  const endDrag = () => {
    drag.current?.cleanup()
    drag.current = null
    setDragging(null)
  }

  useEffect(() => () => drag.current?.cleanup(), [])

  const onRowDown = (event: ReactPointerEvent<HTMLLIElement>, id: string) => {
    // Without an order there is nothing to rearrange.
    if (!inOrder || event.button !== 0 || drag.current) return
    const pointerId = event.pointerId
    const count = ordered.length

    const onMove = (moveEvent: PointerEvent) => {
      const gesture = drag.current
      if (!gesture || moveEvent.pointerId !== pointerId) return
      const travel = moveEvent.clientY - gesture.startY
      // The row takes whichever slot it has been dragged over; the others close up around it.
      const target = Math.min(Math.max(gesture.startIndex + Math.round(travel / ROW), 0), count - 1)
      setOrder((current) => {
        if (current.indexOf(gesture.id) === target) return current
        const next = current.filter((item) => item !== gesture.id)
        next.splice(target, 0, gesture.id)
        return next
      })
      // Keep the row under the pointer, measured from the slot it now holds.
      setDragging({ id: gesture.id, offset: travel - (target - gesture.startIndex) * ROW })
    }
    const onUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId === pointerId) endDrag()
    }
    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp)
    document.addEventListener('pointercancel', onUp)

    drag.current = {
      id,
      pointerId,
      startY: event.clientY,
      startIndex: order.indexOf(id),
      cleanup: () => {
        document.removeEventListener('pointermove', onMove)
        document.removeEventListener('pointerup', onUp)
        document.removeEventListener('pointercancel', onUp)
      },
    }
    setDragging({ id, offset: 0 })
  }

  return (
    <Dialog title="Sending sequence" onClose={onClose}>
      <button
        type="button"
        className="switch-row"
        role="switch"
        aria-checked={inOrder}
        onClick={() => setInOrder((on) => !on)}
      >
        <span className="switch" aria-hidden />
        <span>Send in order</span>
      </button>
      {/* Rows keep their place in the markup and are positioned by their slot, so they glide when reordered. */}
      <ol className="sequence" data-ordered={inOrder || undefined} style={{ height: ordered.length * ROW }}>
        {recipients.map((signer) => {
          const index = order.indexOf(signer.id)
          if (index < 0) return null
          const isDragging = dragging?.id === signer.id
          return (
            <li
              key={signer.id}
              className="sequence-row"
              data-dragging={isDragging || undefined}
              aria-label={`${index + 1}: ${signer.name}`}
              style={{ height: ROW, transform: `translateY(${index * ROW + (isDragging ? dragging.offset : 0)}px)` }}
              onPointerDown={(event) => onRowDown(event, signer.id)}
            >
              <span className="sequence-number">{index + 1}</span>
              <InitialsBadge signer={signer} />
              <span className="sequence-text">
                <span className="sequence-name">{signer.name}</span>
                {signer.email && <span className="sequence-email">{signer.email}</span>}
              </span>
              <GripVertical className="sequence-grip" size={16} strokeWidth={1.5} aria-hidden />
            </li>
          )
        })}
      </ol>
      <p className="dialog-note">
        {inOrder
          ? 'Drag to reorder. Each person gets the file once the one before has signed.'
          : 'Everyone gets the file at the same time.'}
      </p>
      <div className="dialog-actions">
        <button type="button" className="btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn-primary"
          onClick={() => finishSend(ordered.map((signer) => firstName(signer.name)), inOrder)}
        >
          Send
        </button>
      </div>
    </Dialog>
  )
}

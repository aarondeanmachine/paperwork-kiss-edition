import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { AlignmentGuide } from '../lib/alignment'
import { clientToPage, pageDisplay } from '../lib/geometry'
import { PAGE_WIDTH } from '../lib/layout'
import { useStore } from '../store'
import type { DocFile, DocObject, Page } from '../types'
import { FieldBox, ImageBox, LineBox, SignatureRequestBox } from './Boxes'
import { PageContext } from './pageContext'
import { TextBox } from './TextBox'

interface EditorPageProps {
  file: DocFile
  page: Page
  /** Width on screen, in px. */
  width: number
}

/** A page in the editor, with live, editable objects. */
export function EditorPage({ file, page, width }: EditorPageProps) {
  const objects = file.objects.filter((object) => object.pageId === page.id)
  const alignableObjects = objects.filter(
    (object) => object.type === 'text' || object.type === 'line' || object.type === 'field',
  )
  const [guides, setGuides] = useState<AlignmentGuide[] | null>(null)
  const [redactionPreview, setRedactionPreview] = useState<RedactionArea | null>(null)
  const redactionGesture = useRef<{ pointerId: number; x: number; y: number } | null>(null)
  // The page holding the selection draws on top, so a box dragged over a neighbour stays visible.
  const raised = useStore((state) => objects.some((object) => object.id === state.selectedId))
  const tool = useStore((state) => state.tool)
  const applyRedaction = useStore((state) => state.applyRedaction)
  const showToast = useStore((state) => state.showToast)
  const display = pageDisplay(page, width)
  const context = useMemo(
    () => ({ scale: display.scale, rotation: page.rotation, pageHeight: page.height, alignableObjects, setGuides }),
    [display.scale, page.rotation, page.height, alignableObjects],
  )

  const pointOnPage = (event: ReactPointerEvent<HTMLDivElement>) => {
    const point = clientToPage(event.currentTarget, event.clientX, event.clientY)
    return {
      x: Math.min(Math.max(point.x, 0), PAGE_WIDTH),
      y: Math.min(Math.max(point.y, 0), page.height),
    }
  }

  const areaFrom = (startX: number, startY: number, endX: number, endY: number): RedactionArea => ({
    x: Math.min(startX, endX),
    y: Math.min(startY, endY),
    width: Math.abs(endX - startX),
    height: Math.abs(endY - startY),
  })

  const startRedaction = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (tool !== 'redact' || event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    const point = pointOnPage(event)
    redactionGesture.current = { pointerId: event.pointerId, x: point.x, y: point.y }
    event.currentTarget.setPointerCapture(event.pointerId)
    setRedactionPreview({ x: point.x, y: point.y, width: 0, height: 0 })
  }

  const moveRedaction = (event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = redactionGesture.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    event.preventDefault()
    event.stopPropagation()
    const point = pointOnPage(event)
    setRedactionPreview(areaFrom(gesture.x, gesture.y, point.x, point.y))
  }

  const finishRedaction = (event: ReactPointerEvent<HTMLDivElement>, cancelled = false) => {
    const gesture = redactionGesture.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    event.preventDefault()
    event.stopPropagation()
    redactionGesture.current = null
    setRedactionPreview(null)
    if (cancelled) return

    const point = pointOnPage(event)
    const area = areaFrom(gesture.x, gesture.y, point.x, point.y)
    if (area.width < 4 || area.height < 4) {
      showToast('Drag across an area to redact it.')
      return
    }
    applyRedaction(page.id, area.x, area.y, area.width, area.height)
  }

  return (
    <div className="page-wrap" data-raised={raised || undefined} style={display.wrap}>
      <div
        className="page"
        data-page-id={page.id}
        data-rotation={page.rotation}
        style={display.page}
        onPointerDownCapture={startRedaction}
        onPointerMoveCapture={moveRedaction}
        onPointerUpCapture={finishRedaction}
        onPointerCancelCapture={(event) => finishRedaction(event, true)}
      >
        {page.background && (
          <img
            className="page-background"
            src={page.background}
            style={{ height: page.backgroundHeight ?? page.height }}
            alt=""
            draggable={false}
          />
        )}
        <PageContext.Provider value={context}>
          {objects.map((object) => (
            <LiveObject key={object.id} object={object} />
          ))}
          {guides && (
            <svg
              className="alignment-guides"
              viewBox={`0 0 ${PAGE_WIDTH} ${page.height}`}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {guides.map((guide, index) => (
                <line
                  key={index}
                  className="alignment-guide"
                  x1={guide.x1}
                  y1={guide.y1}
                  x2={guide.x2}
                  y2={guide.y2}
                />
              ))}
            </svg>
          )}
          {redactionPreview && (
            <div
              className="redaction-preview"
              style={{
                left: redactionPreview.x,
                top: redactionPreview.y,
                width: redactionPreview.width,
                height: redactionPreview.height,
              }}
              aria-hidden="true"
            />
          )}
        </PageContext.Provider>
      </div>
    </div>
  )
}

function LiveObject({ object }: { object: DocObject }) {
  switch (object.type) {
    case 'text':
      return <TextBox object={object} />
    case 'field':
      return <FieldBox object={object} />
    case 'signatureRequest':
      return <SignatureRequestBox object={object} />
    case 'signature':
    case 'photo':
      return <ImageBox object={object} />
    case 'line':
      return <LineBox object={object} />
    case 'redaction':
      return (
        <div
          className="obj obj-redaction"
          style={{ left: object.x, top: object.y, width: object.width, height: object.height }}
          aria-hidden="true"
        />
      )
  }
}

interface RedactionArea {
  x: number
  y: number
  width: number
  height: number
}

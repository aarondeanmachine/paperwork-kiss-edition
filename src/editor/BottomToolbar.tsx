import { useLayoutEffect, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Image,
  MousePointer2,
  Pencil,
  Plus,
  Redo2,
  ScanSearch,
  Shapes,
  Send,
  Signature,
  Table,
  TextCursorInput,
  Type,
  Undo2,
} from 'lucide-react'
import { MenuDivider, MenuItem, Popover } from '../components/Popover'
import { insertField, insertPhoto } from '../lib/insert'
import { useStore } from '../store'

function FormFieldSubmenu({ onManualAdd, onDetect }: { onManualAdd: () => void; onDetect: () => void }) {
  const [open, setOpen] = useState(false)
  const [left, setLeft] = useState<number | null>(null)
  const [side, setSide] = useState<'left' | 'right'>('left')
  const wrapperRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!open) {
      setLeft(null)
      return
    }

    const positionPanel = () => {
      const wrapper = wrapperRef.current
      const trigger = triggerRef.current
      const panel = panelRef.current
      const frame = trigger?.closest<HTMLElement>('.frame')
      if (!wrapper || !trigger || !panel || !frame) return

      const frameRect = frame.getBoundingClientRect()
      const triggerRect = trigger.getBoundingClientRect()
      const wrapperRect = wrapper.getBoundingClientRect()
      const panelWidth = panel.getBoundingClientRect().width
      const minLeft = frameRect.left + 8
      const maxLeft = Math.max(minLeft, frameRect.right - panelWidth - 8)
      const desiredLeft = triggerRect.left - panelWidth
      const desiredRight = triggerRect.right
      const leftAligned = Math.min(Math.max(desiredLeft, minLeft), maxLeft)
      const rightAligned = Math.min(Math.max(desiredRight, minLeft), maxLeft)
      const opensLeft = Math.abs(desiredLeft - leftAligned) <= Math.abs(desiredRight - rightAligned)
      const panelLeft = opensLeft ? leftAligned : rightAligned

      setLeft(panelLeft - wrapperRect.left)
      setSide(opensLeft ? 'left' : 'right')
    }

    positionPanel()
    window.addEventListener('resize', positionPanel)
    return () => window.removeEventListener('resize', positionPanel)
  }, [open])

  return (
    <div
      ref={wrapperRef}
      className="insert-submenu"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        ref={triggerRef}
        type="button"
        className="menu-item insert-submenu-trigger"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <TextCursorInput size={16} strokeWidth={1.5} aria-hidden />
        <span className="menu-item-label">Fill it out</span>
        {side === 'left' ? (
          <ChevronLeft className="insert-submenu-chevron" size={14} strokeWidth={1.5} aria-hidden />
        ) : (
          <ChevronRight className="insert-submenu-chevron" size={14} strokeWidth={1.5} aria-hidden />
        )}
      </button>
      {open && (
        <div
          ref={panelRef}
          className="menu insert-submenu-panel"
          role="menu"
          aria-label="Fill it out options"
          style={{ left: left ?? undefined, right: left === null ? '100%' : 'auto' }}
        >
          <MenuItem icon={TextCursorInput} label="Manual add" onSelect={onManualAdd} />
          <MenuItem icon={ScanSearch} label="Detect form fields" onSelect={onDetect} />
        </div>
      )}
    </div>
  )
}

/**
 * Cursor, Text, Undo, Redo and + (Exhibit C). Undo and redo are actions, not tools,
 * so they never take the selected background. The + opens the insert menu.
 */
export function BottomToolbar() {
  const tool = useStore((state) => state.tool)
  const setTool = useStore((state) => state.setTool)
  const undo = useStore((state) => state.undo)
  const redo = useStore((state) => state.redo)
  const canUndo = useStore((state) => state.canUndo)
  const canRedo = useStore((state) => state.canRedo)
  const setDialog = useStore((state) => state.setDialog)
  const [insertOpen, setInsertOpen] = useState(false)

  const close = () => setInsertOpen(false)
  const pick = (action: () => void) => () => {
    close()
    action()
  }
  const addManualField = () => {
    insertField()
  }

  return (
    <div className="toolbar-dock">
      <div className="toolbar" role="toolbar" aria-label="Tools">
        <button
          type="button"
          className="tool-btn"
          aria-label="Select"
          aria-pressed={tool === 'select'}
          onClick={() => setTool('select')}
        >
          <MousePointer2 size={18} strokeWidth={1.5} aria-hidden />
        </button>
        <button
          type="button"
          className="tool-btn"
          aria-label="Text"
          aria-pressed={tool === 'text'}
          onClick={() => setTool('text')}
        >
          <Type size={18} strokeWidth={1.5} aria-hidden />
        </button>
        <button type="button" className="tool-btn" aria-label="Undo" aria-disabled={!canUndo} onClick={undo}>
          <Undo2 size={18} strokeWidth={1.5} aria-hidden />
        </button>
        <button type="button" className="tool-btn" aria-label="Redo" aria-disabled={!canRedo} onClick={redo}>
          <Redo2 size={18} strokeWidth={1.5} aria-hidden />
        </button>

        <Popover
          open={insertOpen}
          onClose={close}
          label="Insert"
          placement="top-end"
          className="insert-menu"
          trigger={
            <button
              type="button"
              className="tool-btn"
              aria-label="Insert"
              aria-haspopup="menu"
              aria-expanded={insertOpen}
              onClick={() => (insertOpen ? close() : setInsertOpen(true))}
            >
              <span className="plus-dot">
                <Plus size={16} strokeWidth={1.5} aria-hidden />
              </span>
            </button>
          }
        >
          <FormFieldSubmenu
            onManualAdd={pick(addManualField)}
            onDetect={pick(() => setDialog('field-detector'))}
          />
          <MenuItem icon={Send} label="Send it out" onSelect={pick(() => setDialog('send'))} />
          <MenuDivider />
          <MenuItem icon={Signature} label="Signature" onSelect={pick(() => setDialog('signature'))} />
          <MenuDivider />
          {/* Shape, drawing and table are not built in the mockup: they just close the menu. */}
          <MenuItem icon={EyeOff} label="Redaction" onSelect={pick(() => setTool('redact'))} />
          <MenuItem icon={Shapes} label="Shape" onSelect={close} />
          <MenuItem icon={Pencil} label="Drawing" onSelect={close} />
          <MenuItem icon={Table} label="Table" onSelect={close} />
          <MenuItem icon={Image} label="Photo" onSelect={pick(() => void insertPhoto())} />
        </Popover>
      </div>
    </div>
  )
}

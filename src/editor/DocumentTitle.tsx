import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'

/**
 * The document's name in the top bar. Tap it to rename the document in place:
 * Enter or tapping away saves, Escape cancels, and an empty name keeps the old one.
 */
export function DocumentTitle({ fileId, name }: { fileId: string; name: string }) {
  const renameFile = useStore((state) => state.renameFile)
  const [editing, setEditing] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  /** Set by Escape, so the blur that follows does not save. */
  const cancelled = useRef(false)

  useEffect(() => {
    if (!editing) return
    inputRef.current?.focus({ preventScroll: true })
    inputRef.current?.select()
  }, [editing])

  const finish = (value: string) => {
    if (!cancelled.current) renameFile(fileId, value)
    cancelled.current = false
    setEditing(false)
  }

  return (
    <div className="topbar-center">
      {editing ? (
        <input
          ref={inputRef}
          className="topbar-title-input"
          defaultValue={name}
          aria-label="Document name"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="done"
          onBlur={(event) => finish(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
            if (event.key === 'Escape') {
              // Stays in the input's hands: the editor's own Escape (deselect) should not run.
              event.stopPropagation()
              cancelled.current = true
              event.currentTarget.blur()
            }
          }}
        />
      ) : (
        <button type="button" className="topbar-title" title="Rename" onClick={() => setEditing(true)}>
          {name}
        </button>
      )}
    </div>
  )
}

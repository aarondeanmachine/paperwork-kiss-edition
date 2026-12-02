import { useEffect } from 'react'
import { AgentChat } from '../editor/AgentChat'
import { BottomToolbar } from '../editor/BottomToolbar'
import { Canvas } from '../editor/Canvas'
import { CompressDialog } from '../editor/CompressDialog'
import { FormatBar } from '../editor/FormatBar'
import { FormatsDialog } from '../editor/FormatsDialog'
import { Organizer } from '../editor/Organizer'
import { SequenceDialog } from '../editor/SequenceDialog'
import { PersonDialog, SignatureDialog } from '../editor/SignatureDialog'
import { Sidebar } from '../editor/Sidebar'
import { TopBar } from '../editor/TopBar'
import { recipientsOf } from '../lib/signers'
import { useActiveFile, useStore } from '../store'

export function EditorScreen() {
  const file = useActiveFile()
  const editingId = useStore((state) => state.editingId)
  const dialog = useStore((state) => state.dialog)
  const sidebar = useStore((state) => state.sidebar)
  const setDialog = useStore((state) => state.setDialog)
  const sequenceFirstId = useStore((state) => state.sequenceFirstId)
  const agentBarOpen = useStore((state) => state.agentBarOpen)
  const setAgentBar = useStore((state) => state.setAgentBar)

  useEffect(() => {
    // Pressing anywhere outside the canvas and the two toolbars commits and deselects.
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element
      if (target.closest('.canvas, .toolbar, .format-anchor, .editor-chat')) return
      const state = useStore.getState()
      if (state.selectedId) state.deselect()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const state = useStore.getState()
      if (event.key === 'Escape') {
        if (state.selectedId) state.deselect()
        return
      }
      // While typing, every other key belongs to the text box. A dialog takes the keyboard too.
      const target = event.target as HTMLElement
      if (state.editingId || target.isContentEditable || /^(INPUT|TEXTAREA)$/.test(target.tagName)) return
      if (document.querySelector('[role="dialog"]')) return

      const mod = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()
      if (mod && key === 'z') {
        event.preventDefault()
        if (event.shiftKey) state.redo()
        else state.undo()
      } else if (mod && key === 'y') {
        event.preventDefault()
        state.redo()
      } else if ((event.key === 'Backspace' || event.key === 'Delete') && state.selectedId) {
        event.preventDefault()
        state.deleteSelected()
      } else if (!mod && !event.altKey && (key === 'v' || key === 't')) {
        // preventDefault keeps the letter out of a box that T has just put into editing.
        event.preventDefault()
        state.setTool(key === 'v' ? 'select' : 'text')
      }
    }

    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  if (!file) return null
  // The formatting toolbar belongs to the Text tool: it shows for the box being edited only.
  const editingObject = file.objects.find((object) => object.id === editingId)

  return (
    <div className="screen editor">
      <TopBar title={file.name} />
      <Canvas file={file} />
      {/* Keyed by box, so open rows and the agent chat reset when another box is edited. */}
      {editingObject?.type === 'text' && <FormatBar key={editingObject.id} object={editingObject} />}
      {/* Opened from the + menu: the same agent chat as the text toolbar's, resting above the tools. */}
      {agentBarOpen && (
        <div className="editor-chat">
          <AgentChat onClose={() => setAgentBar(false)} />
        </div>
      )}
      <BottomToolbar />
      {sidebar === 'list' && <Sidebar file={file} />}
      {sidebar === 'organize' && <Organizer file={file} />}
      {dialog === 'signature' && <SignatureDialog onClose={() => setDialog(null)} />}
      {dialog === 'person' && <PersonDialog onClose={() => setDialog(null)} />}
      {dialog === 'compress' && <CompressDialog onClose={() => setDialog(null)} />}
      {dialog === 'formats' && <FormatsDialog onClose={() => setDialog(null)} />}
      {dialog === 'sequence' && (
        <SequenceDialog recipients={recipientsOf(file)} firstId={sequenceFirstId} onClose={() => setDialog(null)} />
      )}
    </div>
  )
}

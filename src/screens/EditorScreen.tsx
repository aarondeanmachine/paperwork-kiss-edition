import { useEffect } from 'react'
import { BottomToolbar } from '../editor/BottomToolbar'
import { Canvas } from '../editor/Canvas'
import { CompressDialog } from '../editor/CompressDialog'
import { FormatBar } from '../editor/FormatBar'
import { FormatsDialog } from '../editor/FormatsDialog'
import { FieldDetectorDialog } from '../editor/FieldDetectorDialog'
import { FieldFillPanel, nextUnfilledField } from '../editor/FieldFillPanel'
import { Organizer } from '../editor/Organizer'
import { SendDocumentDialog } from '../editor/SendDocumentDialog'
import { PersonDialog, SignatureDialog } from '../editor/SignatureDialog'
import { Sidebar } from '../editor/Sidebar'
import { TopBar } from '../editor/TopBar'
import { detectFormFields } from '../lib/fieldDetection'
import { useActiveFile, useStore } from '../store'
import type { NewObject } from '../types'

export function EditorScreen() {
  const file = useActiveFile()
  const editingId = useStore((state) => state.editingId)
  const dialog = useStore((state) => state.dialog)
  const fieldFillId = useStore((state) => state.fieldFillId)
  const signatureTargetFieldId = useStore((state) => state.signatureTargetFieldId)
  const sidebar = useStore((state) => state.sidebar)
  const setDialog = useStore((state) => state.setDialog)
  const setSignatureTargetFieldId = useStore((state) => state.setSignatureTargetFieldId)
  const fileId = file?.id

  useEffect(() => {
    // Pressing anywhere outside the canvas and the two toolbars commits and deselects.
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element
      if (target.closest('.canvas, .toolbar, .format-anchor')) return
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

  useEffect(() => {
    if (!fileId) return
    const state = useStore.getState()
    if (state.activeFileId !== fileId) return
    const currentFile = state.files.find((item) => item.id === fileId)
    if (!currentFile) return
    const suggestions = detectFormFields(currentFile)
    if (suggestions.length === 0) return

    const additions: NewObject[] = suggestions.map((field) => ({
      type: 'field',
      pageId: field.pageId,
      x: field.x,
      y: field.y,
      width: field.width,
      height: field.height,
      label: field.label,
      value: '',
      showPlaceholder: !currentFile.pages.find((page) => page.id === field.pageId)?.pdfText?.length,
      ...(field.type === 'choice' && field.choiceOptions
        ? { control: 'choice' as const, choiceOptions: field.choiceOptions }
        : {}),
    }))
    state.addObjects(additions)
  }, [fileId])

  if (!file) return null
  // The formatting toolbar belongs to the Text tool: it shows for the box being edited only.
  const editingObject = file.objects.find((object) => object.id === editingId)

  return (
    <div className="screen editor">
      <TopBar title={file.name} />
      <Canvas file={file} />
      {/* Keyed by box, so open rows and the agent chat reset when another box is edited. */}
      {editingObject?.type === 'text' && <FormatBar key={editingObject.id} object={editingObject} />}
      <BottomToolbar />
      {sidebar === 'list' && <Sidebar file={file} />}
      {sidebar === 'organize' && <Organizer file={file} />}
      {dialog === 'signature' && (
        <SignatureDialog
          targetFieldId={signatureTargetFieldId}
          onClose={() => {
            if (signatureTargetFieldId) {
              setSignatureTargetFieldId(null)
              setDialog('field-fill')
            } else {
              setDialog(null)
            }
          }}
          onSignatureApplied={() => {
            const state = useStore.getState()
            const currentFile = state.files.find((item) => item.id === state.activeFileId)
            if (signatureTargetFieldId && currentFile) {
              const nextField = nextUnfilledField(currentFile, signatureTargetFieldId, state.skippedFieldIds)
              state.setFieldFillId(nextField?.id ?? signatureTargetFieldId)
            }
            state.setSignatureTargetFieldId(null)
            setDialog('field-fill')
          }}
        />
      )}
      {dialog === 'person' && <PersonDialog onClose={() => setDialog(null)} />}
      {dialog === 'compress' && <CompressDialog onClose={() => setDialog(null)} />}
      {dialog === 'formats' && <FormatsDialog fileName={file.name} onClose={() => setDialog(null)} />}
      {dialog === 'field-detector' && <FieldDetectorDialog file={file} onClose={() => setDialog(null)} />}
      {dialog === 'field-fill' && (
        <FieldFillPanel
          key={fieldFillId}
          file={file}
          fieldId={fieldFillId}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'send' && <SendDocumentDialog file={file} onClose={() => setDialog(null)} />}
    </div>
  )
}

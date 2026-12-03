import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { importLocalFile } from '../lib/fileImport'
import { useStore } from '../store'
import type { ImportedDocument } from '../types'

/** Shared local-file chooser and drop target for the Start and Home screens. */
export function useLocalFileImport(folderId?: string) {
  const addImportedFiles = useStore((state) => state.addImportedFiles)
  const showToast = useStore((state) => state.showToast)
  const inputRef = useRef<HTMLInputElement>(null)
  const [dropActive, setDropActive] = useState(false)
  const [importing, setImporting] = useState(false)

  const importFiles = async (files: File[]) => {
    if (files.length === 0) return
    setImporting(true)
    const imported: ImportedDocument[] = []
    const errors: string[] = []
    try {
      for (const file of files) {
        try {
          imported.push(await importLocalFile(file))
        } catch (error) {
          errors.push(`${file.name}: ${error instanceof Error ? error.message : 'Could not read this file.'}`)
        }
      }
      addImportedFiles(imported, folderId)
    } finally {
      setImporting(false)
    }

    const successMessage = `Added ${imported.length} file${imported.length === 1 ? '' : 's'}.`
    showToast(errors.length > 0 ? `${imported.length > 0 ? `${successMessage} ` : ''}${errors.join(' ')}` : successMessage)
  }

  const runImport = (files: File[]) => {
    void importFiles(files).catch((error) =>
      showToast(error instanceof Error ? error.message : 'Could not add these files.'),
    )
  }

  const openFilePicker = () => inputRef.current?.click()
  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''
    runImport(files)
  }

  const containsFiles = (event: DragEvent<HTMLDivElement>) => Array.from(event.dataTransfer.types).includes('Files')
  const onDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (!containsFiles(event)) return
    event.preventDefault()
    setDropActive(true)
  }
  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!containsFiles(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }
  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!containsFiles(event)) return
    const nextTarget = event.relatedTarget
    if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) setDropActive(false)
  }
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!containsFiles(event)) return
    event.preventDefault()
    setDropActive(false)
    runImport(Array.from(event.dataTransfer.files))
  }

  return {
    inputRef,
    dropActive,
    importing,
    openFilePicker,
    onInputChange,
    onDragEnter,
    onDragOver,
    onDragLeave,
    onDrop,
  }
}

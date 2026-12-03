import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { detectFormFields, type DetectedFieldType, type FieldSuggestion } from '../lib/fieldDetection'
import { useStore } from '../store'
import type { DocFile, NewObject } from '../types'

interface ReviewField extends FieldSuggestion {
  excluded: boolean
}

const ONE_BY_ONE_FIELD_LIMIT = 25

function FieldReviewPreview({ field, active }: { field: FieldSuggestion; active: boolean }) {
  const [page, setPage] = useState<HTMLElement | null>(null)

  useEffect(() => {
    const target = Array.from(document.querySelectorAll<HTMLElement>('.page')).find(
      (element) => element.dataset.pageId === field.pageId,
    )
    setPage(target ?? null)
  }, [field.pageId])

  if (!page) return null
  return createPortal(
    <div
      className="field-review-preview"
      data-field-id={field.id}
      data-active={active || undefined}
      style={{ left: field.x, top: field.y, width: field.width, height: field.height }}
      aria-hidden="true"
    >
      <span>{field.label || 'Field'}</span>
    </div>,
    page,
    field.id,
  )
}

const FIELD_TYPES: { value: DetectedFieldType; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'email', label: 'Email' },
  { value: 'date', label: 'Date' },
  { value: 'signature', label: 'Signature' },
  { value: 'choice', label: 'Choice' },
]

export function FieldDetectorDialog({ file, onClose }: { file: DocFile; onClose: () => void }) {
  const [reviewFields, setReviewFields] = useState<ReviewField[]>(() =>
    detectFormFields(file).map((field) => ({ ...field, excluded: false })),
  )
  const [reviewIndex, setReviewIndex] = useState(0)
  const [activeReviewId, setActiveReviewId] = useState<string | null>(reviewFields[0]?.id ?? null)
  const [reviewedIds, setReviewedIds] = useState<Set<string>>(() => new Set())

  const oneByOne = reviewFields.length <= ONE_BY_ONE_FIELD_LIMIT
  const activeReviewField = oneByOne
    ? reviewFields[reviewIndex]
    : reviewFields.find((field) => field.id === activeReviewId)
  const selectedReviewFields = reviewFields.filter((field) => !field.excluded)
  const previewFields = oneByOne
    ? reviewFields.filter(
        (field) => field.id === activeReviewField?.id || (!field.excluded && reviewedIds.has(field.id)),
      )
    : selectedReviewFields

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  useEffect(() => {
    if (!activeReviewField) return
    const target = Array.from(document.querySelectorAll<HTMLElement>('.field-review-preview')).find(
      (element) => element.dataset.fieldId === activeReviewField.id,
    )
    const canvas = document.querySelector<HTMLElement>('.canvas')
    if (!target || !canvas) return
    const targetRect = target.getBoundingClientRect()
    const canvasRect = canvas.getBoundingClientRect()
    const panelTop = document.querySelector('.field-review-panel')?.getBoundingClientRect().top ?? canvasRect.bottom
    const visibleTop = canvasRect.top + 12
    const visibleBottom = Math.min(canvasRect.bottom - 24, panelTop - 12)
    if (targetRect.top < visibleTop) canvas.scrollTop += targetRect.top - visibleTop
    else if (targetRect.bottom > visibleBottom) canvas.scrollTop += targetRect.bottom - visibleBottom
  }, [activeReviewField?.id, activeReviewField?.pageId])

  const addSelectedFields = (selected: ReviewField[]) => {
    const additions: NewObject[] = selected.map((field) => ({
      type: 'field',
      pageId: field.pageId,
      x: field.x,
      y: field.y,
      width: field.width,
      height: field.height,
      label: field.label,
      value: '',
      showPlaceholder: !file.pages.find((page) => page.id === field.pageId)?.pdfText?.length,
      ...(field.type === 'choice' && field.choiceOptions
        ? { control: 'choice' as const, choiceOptions: field.choiceOptions }
        : {}),
    }))
    if (additions.length > 0) useStore.getState().addObjects(additions)
    onClose()
  }

  const acceptReviewField = () => {
    if (!activeReviewField) return
    const selected = reviewFields
      .map((field) => (field.id === activeReviewField.id ? { ...field, excluded: false } : field))
      .filter((field) => !field.excluded)
    setReviewFields((current) =>
      current.map((field) => (field.id === activeReviewField.id ? { ...field, excluded: false } : field)),
    )
    setReviewedIds((current) => new Set(current).add(activeReviewField.id))
    if (reviewIndex < reviewFields.length - 1) setReviewIndex((index) => index + 1)
    else addSelectedFields(selected)
  }

  const skipReviewField = () => {
    if (!activeReviewField) return
    const selected = reviewFields.filter((field) => field.id !== activeReviewField.id && !field.excluded)
    setReviewFields((current) =>
      current.map((field) => (field.id === activeReviewField.id ? { ...field, excluded: true } : field)),
    )
    setReviewedIds((current) => {
      const next = new Set(current)
      next.delete(activeReviewField.id)
      return next
    })
    if (reviewIndex < reviewFields.length - 1) setReviewIndex((index) => index + 1)
    else addSelectedFields(selected)
  }

  const toggleReviewField = (id: string) => {
    setReviewFields((current) =>
      current.map((field) => (field.id === id ? { ...field, excluded: !field.excluded } : field)),
    )
  }

  return (
    <>
      {previewFields.map((field) => (
        <FieldReviewPreview key={field.id} field={field} active={field.id === activeReviewField?.id} />
      ))}
      <div className="field-review-layer" data-reviewing>
        <section
          className="field-review-panel"
          role="dialog"
          aria-modal="false"
          aria-label={oneByOne ? 'Review field' : 'Review detected fields'}
        >
          <header className="field-review-head">
            <div>
              <h2 className="field-review-title">{oneByOne ? 'Review field' : 'Review fields'}</h2>
              {reviewFields.length > 0 && (
                <p className="field-detection-progress" role="status">
                  {oneByOne
                    ? `${reviewIndex + 1} of ${reviewFields.length}`
                    : `${selectedReviewFields.length} of ${reviewFields.length} selected`}
                </p>
              )}
            </div>
            <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
              <X size={16} strokeWidth={1.5} aria-hidden />
            </button>
          </header>
          {reviewFields.length > 0 ? (
            oneByOne && activeReviewField ? (
              <>
                <div className="field-review-options">
                  <select
                    className="input field-review-type"
                    value={activeReviewField.type}
                    aria-label="Field type"
                    onChange={(event) => {
                      const type = event.target.value as DetectedFieldType
                      setReviewFields((current) =>
                        current.map((item, index) => (index === reviewIndex ? { ...item, type } : item)),
                      )
                    }}
                  >
                    {FIELD_TYPES.filter((option) => option.value !== 'choice' || activeReviewField.choiceOptions).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <footer className="field-review-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={reviewIndex === 0}
                    onClick={() => setReviewIndex((index) => Math.max(0, index - 1))}
                  >
                    Back
                  </button>
                  <div className="field-review-next-actions">
                    <button type="button" className="btn-secondary" onClick={skipReviewField}>
                      Skip
                    </button>
                    <button type="button" className="btn-primary" onClick={acceptReviewField}>
                      Add
                    </button>
                  </div>
                </footer>
              </>
            ) : (
              <>
                <div className="field-review-list">
                  {reviewFields.map((field, index) => (
                    <div
                      key={field.id}
                      className="field-review-row"
                      data-active={field.id === activeReviewField?.id || undefined}
                    >
                      <button
                        type="button"
                        className="field-review-focus"
                        aria-label={`Show ${field.label || `field ${index + 1}`} on document`}
                        onClick={() => setActiveReviewId(field.id)}
                      >
                        <span className="field-review-index">{index + 1}</span>
                        <span className="field-review-label">{field.label || 'Field'}</span>
                      </button>
                      <select
                        className="input field-review-type"
                        value={field.type}
                        aria-label={`${field.label || `Field ${index + 1}`} type`}
                        onChange={(event) => {
                          const type = event.target.value as DetectedFieldType
                          setReviewFields((current) =>
                            current.map((item) => (item.id === field.id ? { ...item, type } : item)),
                          )
                        }}
                      >
                        {FIELD_TYPES.filter((option) => option.value !== 'choice' || field.choiceOptions).map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="field-review-toggle"
                        aria-pressed={!field.excluded}
                        onClick={() => toggleReviewField(field.id)}
                      >
                        {field.excluded ? 'Add' : 'Remove'}
                      </button>
                    </div>
                  ))}
                </div>
                <footer className="field-review-actions">
                  <button type="button" className="btn-secondary" onClick={onClose}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={selectedReviewFields.length === 0}
                    onClick={() => addSelectedFields(selectedReviewFields)}
                  >
                    Add
                  </button>
                </footer>
              </>
            )
          ) : (
            <>
              <p className="dialog-note">No fields found.</p>
              <footer className="field-review-actions">
                <button type="button" className="btn-primary" onClick={onClose}>
                  Done
                </button>
              </footer>
            </>
          )}
        </section>
      </div>
    </>
  )
}

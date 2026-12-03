import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { isSignedDateLabel, todayLocalDate } from '../lib/formFields'
import type { DocFile, FieldObject } from '../types'
import { useStore } from '../store'

const FIELD_FILL_ZOOM = 1.6

function fieldInputType(field: FieldObject | undefined): 'text' | 'email' | 'date' | 'signature' | 'choice' {
  if (!field) return 'text'
  if (field.control === 'choice') return 'choice'
  if (/\bdate\b/i.test(field.label)) return 'date'
  if (/\bemail\b/i.test(field.label)) return 'email'
  if (/\bsignature\b|\bsign\s+here\b|\bsigned\s+by\b/i.test(field.label)) return 'signature'
  return 'text'
}

function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

function isFilled(field: FieldObject): boolean {
  return Boolean(field.value.trim() || field.signatureSrc)
}

/** Fields in the order they are asked: page by page, a few identity fields first, then top to bottom. */
function orderedFields(file: DocFile): FieldObject[] {
  const pageOrder = new Map(file.pages.map((page, index) => [page.id, index]))
  return file.objects
    .filter((object): object is FieldObject => object.type === 'field')
    .sort(
      (a, b) =>
        (pageOrder.get(a.pageId) ?? 0) - (pageOrder.get(b.pageId) ?? 0) ||
        fieldFillPriority(a.label) - fieldFillPriority(b.label) ||
        a.y - b.y ||
        a.x - b.x,
    )
}

/** The next empty field after this one, wrapping around; fields skipped on purpose are passed over. */
export function nextUnfilledField(
  file: DocFile,
  currentId: string,
  skippedIds: readonly string[] = [],
): FieldObject | undefined {
  const fields = orderedFields(file)
  const currentIndex = fields.findIndex((item) => item.id === currentId)
  if (currentIndex < 0) return undefined

  const candidates = [...fields.slice(currentIndex + 1), ...fields.slice(0, currentIndex)]
  return candidates.find((item) => !isFilled(item) && !skippedIds.includes(item.id))
}

/** Skipped fields that are still empty, in the order they are asked. */
export function skippedEmptyFields(file: DocFile, skippedIds: readonly string[]): FieldObject[] {
  return orderedFields(file).filter((item) => skippedIds.includes(item.id) && !isFilled(item))
}

function fieldFillPriority(label: string): number {
  const normalized = label.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (normalized.includes('firstname')) return 0
  if (normalized.includes('lastname')) return 1
  if (normalized.includes('dateofbirth') || normalized === 'dob' || normalized === 'birthday') return 2
  if (normalized === 'sex' || normalized === 'gender') return 3
  if (normalized.includes('maritalstatus')) return 4
  return 5
}

export function FieldFillPanel({
  file,
  fieldId,
  onClose,
}: {
  file: DocFile
  fieldId: string | null
  onClose: () => void
}) {
  const field = file.objects.find((object): object is FieldObject => object.id === fieldId && object.type === 'field')
  const panelRef = useRef<HTMLElement>(null)
  const setDialog = useStore((state) => state.setDialog)
  const setSignatureTargetFieldId = useStore((state) => state.setSignatureTargetFieldId)
  const showToast = useStore((state) => state.showToast)
  const skippedFieldIds = useStore((state) => state.skippedFieldIds)
  const [step, setStep] = useState<'fill' | 'skipped' | 'complete'>(() => {
    if (!field?.signatureSrc) return 'fill'
    // Back from signing the last field: bring up anything skipped before finishing.
    return skippedEmptyFields(file, useStore.getState().skippedFieldIds).length > 0 ? 'skipped' : 'complete'
  })
  const [value, setValue] = useState(() => {
    if (!field) return ''
    const type = fieldInputType(field)
    return field.value || (type === 'date' && isSignedDateLabel(field.label) ? todayLocalDate() : '')
  })
  const [warning, setWarning] = useState('')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  useEffect(() => {
    if (!field || field.value.trim() || !isSignedDateLabel(field.label)) return

    const state = useStore.getState()
    const before = state.snapshot()
    state.updateObject(field.id, { value: todayLocalDate() })
    state.record(before)

    const currentFile = state.files.find((item) => item.id === file.id) ?? file
    const nextField = nextUnfilledField(currentFile, field.id, state.skippedFieldIds)
    if (nextField) state.setFieldFillId(nextField.id)
    else setStep(skippedEmptyFields(currentFile, state.skippedFieldIds).length > 0 ? 'skipped' : 'complete')
  }, [field, file])

  useLayoutEffect(() => {
    if (!fieldId) return
    const canvas = document.querySelector<HTMLElement>('.canvas')
    const target = Array.from(canvas?.querySelectorAll<HTMLElement>('.obj-live') ?? []).find(
      (element) => element.dataset.objId === fieldId,
    )
    if (!canvas || !target) return

    canvas.dataset.fieldZoom = 'true'
    canvas.style.setProperty('--field-fill-zoom', String(FIELD_FILL_ZOOM))
    target.dataset.guided = 'true'
    const canvasRect = canvas.getBoundingClientRect()
    const targetRect = target.getBoundingClientRect()
    const panelTop = panelRef.current?.getBoundingClientRect().top ?? canvasRect.bottom
    const visibleTop = canvasRect.top + 24
    const visibleBottom = Math.min(canvasRect.bottom - 24, panelTop - 12)
    const targetCenterX = targetRect.left + targetRect.width / 2
    const targetCenterY = targetRect.top + targetRect.height / 2
    canvas.scrollLeft += targetCenterX - (canvasRect.left + canvas.clientWidth / 2)
    canvas.scrollTop += targetCenterY - (visibleTop + visibleBottom) / 2

    return () => {
      delete target.dataset.guided
      const state = useStore.getState()
      if (state.dialog !== 'field-fill' || !state.fieldFillId) {
        delete canvas.dataset.fieldZoom
        canvas.style.removeProperty('--field-fill-zoom')
        canvas.scrollLeft /= FIELD_FILL_ZOOM
        canvas.scrollTop /= FIELD_FILL_ZOOM
      }
    }
  }, [fieldId])

  if (!field) return null

  const inputType = fieldInputType(field)
  const leftBlank = skippedEmptyFields(file, skippedFieldIds)

  /** On to the next empty field; at the end, bring up anything skipped before finishing. */
  const advance = () => {
    const state = useStore.getState()
    const currentFile = state.files.find((item) => item.id === file.id) ?? file
    const nextField = nextUnfilledField(currentFile, field.id, state.skippedFieldIds)
    if (nextField) {
      state.setFieldFillId(nextField.id)
      return
    }
    setStep(skippedEmptyFields(currentFile, state.skippedFieldIds).length > 0 ? 'skipped' : 'complete')
  }

  const skip = () => {
    useStore.getState().skipField(field.id)
    advance()
  }

  /** Walks back through the skipped fields from the first; skipping one again keeps it on the list. */
  const goBackTo = (target: FieldObject) => {
    const state = useStore.getState()
    state.clearSkippedFields()
    if (target.id === field.id) setStep('fill')
    else state.setFieldFillId(target.id)
  }

  const skipButton = (
    <div className="field-fill-skip">
      <button
        type="button"
        className="field-fill-skip-btn"
        // Keeps the text box from blurring first, which would save and move on by itself.
        onMouseDown={(event) => event.preventDefault()}
        onClick={skip}
      >
        Skip for now
      </button>
    </div>
  )

  const addSignature = () => {
    setSignatureTargetFieldId(field.id)
    setDialog('signature')
  }

  const saveAndAdvance = (nextValue = value) => {
    const state = useStore.getState()
    const changed = field.value !== nextValue
    if (changed) {
      const before = state.snapshot()
      state.updateObject(field.id, { value: nextValue })
      state.record(before)
    }

    if (!nextValue.trim()) return
    if (inputType === 'email' && !validEmail(nextValue)) {
      setWarning('Add @ and a domain to continue.')
      return
    }

    advance()
  }

  const sendOut = () => {
    onClose()
    setDialog('send')
  }

  const downloadPdf = () => {
    onClose()
    showToast('Downloading PDF')
  }

  return (
    <div className="field-fill-layer">
      <section
        ref={panelRef}
        className="field-fill-panel"
        role="dialog"
        aria-modal="false"
        aria-label={`Fill ${field.label}`}
      >
        <header className="field-review-head">
          <div>
            <h2 className="field-review-title">
              {step === 'skipped'
                ? `You skipped ${leftBlank.length} ${leftBlank.length === 1 ? 'field' : 'fields'}`
                : step === 'complete'
                  ? leftBlank.length > 0
                    ? 'All done'
                    : 'Field saved'
                  : 'Fill this field'}
            </h2>
            <p className="field-fill-question">
              {step === 'skipped'
                ? 'Want to go back to them? Leaving them blank is fine too.'
                : step === 'complete' && leftBlank.length > 0
                  ? `${leftBlank.length} left blank. You can tap a field any time to fill it in.`
                  : field.label || 'Field'}
            </p>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={16} strokeWidth={1.5} aria-hidden />
          </button>
        </header>
        {step === 'skipped' ? (
          <>
            <ul className="field-skipped-list" aria-label="Skipped fields">
              {leftBlank.map((item) => (
                <li key={item.id}>
                  <button type="button" className="field-skipped-item" onClick={() => goBackTo(item)}>
                    {item.label || 'Field'}
                  </button>
                </li>
              ))}
            </ul>
            <div className="dialog-actions">
              <button type="button" className="btn-secondary" onClick={() => setStep('complete')}>
                That's fine, leave blank
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={leftBlank.length === 0}
                onClick={() => leftBlank[0] && goBackTo(leftBlank[0])}
              >
                Go back
              </button>
            </div>
          </>
        ) : step === 'complete' ? (
          <>
            <div className="dialog-actions">
              <button type="button" className="btn-secondary" onClick={sendOut}>
                Send it out
              </button>
              <button type="button" className="btn-primary" onClick={downloadPdf}>
                Download as PDF
              </button>
            </div>
            {inputType === 'signature' && (
              <div className="dialog-actions">
                <button type="button" className="btn-secondary" onClick={addSignature}>
                  Update signature
                </button>
              </div>
            )}
          </>
        ) : inputType === 'signature' ? (
          <div className="field-fill-form">
            <p className="field-fill-question">Choose a signature method to sign this field.</p>
            <div className="dialog-actions">
              <button type="button" className="btn-primary" onClick={addSignature}>
                Add my signature
              </button>
            </div>
            {skipButton}
          </div>
        ) : inputType === 'choice' ? (
          <div className="field-fill-form">
            <p className="field-fill-question">Choose an option to continue.</p>
            <div className="field-choice-options" role="radiogroup" aria-label={field.label}>
              {field.choiceOptions?.map((option) => (
                <label key={option.label} className="field-choice-option">
                  <input
                    type="radio"
                    name={`field-choice-${field.id}`}
                    value={option.label}
                    checked={value === option.label}
                    onChange={(event) => {
                      if (event.currentTarget.checked) saveAndAdvance(option.label)
                    }}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
            {skipButton}
          </div>
        ) : (
          <div className="field-fill-form">
            <input
              className="input"
              type={inputType}
              inputMode={inputType === 'email' ? 'email' : undefined}
              value={value}
              autoComplete="off"
              autoFocus
              aria-label={field.label}
              onBlur={() => saveAndAdvance()}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  saveAndAdvance()
                }
              }}
              onChange={(event) => {
                setValue(event.target.value)
                setWarning('')
              }}
            />
            {warning && (
              <p className="field-detection-warning" role="alert">
                {warning}
              </p>
            )}
            {skipButton}
          </div>
        )}
      </section>
    </div>
  )
}

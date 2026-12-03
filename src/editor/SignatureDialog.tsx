import { useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { PenLine, Pencil, Send, TextCursorInput, type LucideIcon } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import {
  attachSignatureToField,
  createSigner,
  insertField,
  insertSignature,
  insertSignatureRequest,
} from '../lib/insert'
import {
  newSavedSignature,
  readSavedSignatures,
  writeSavedSignatures,
} from '../lib/savedSignatures'

type Step = 'choose' | 'mine' | 'draw' | 'request'
type StartWith = 'signature' | 'field'

const STARTS: { value: StartWith; label: string; icon: LucideIcon }[] = [
  { value: 'signature', label: 'Signature', icon: PenLine },
  { value: 'field', label: 'Form field', icon: TextCursorInput },
]

/** Places the first box for a new person: where they sign, or a field for them to fill in. */
function startPerson(name: string, email: string, startWith: StartWith): void {
  const signer = createSigner(name, email)
  if (startWith === 'signature') insertSignatureRequest(signer)
  else insertField(signer)
}

interface SignerFormProps {
  /** Lets the sender pick what this person starts with. Without it, they start with a signature. */
  chooseStart?: boolean
  onDone: () => void
}

/** Name and email of the person, and optionally whether they start with a signature or a form field. */
function SignerForm({ chooseStart = false, onDone }: SignerFormProps) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [startWith, setStartWith] = useState<StartWith>('signature')
  const valid = name.trim() !== '' && /^\S+@\S+\.\S+$/.test(email.trim())

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (!valid) return
    startPerson(name.trim(), email.trim(), startWith)
    onDone()
  }

  return (
    <form className="dialog-form" onSubmit={save}>
      <label className="form-row">
        <span className="form-label">Name</span>
        <input
          className="input"
          value={name}
          placeholder="Jane Doe"
          autoComplete="off"
          autoFocus
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="form-row">
        <span className="form-label">Email</span>
        <input
          className="input"
          type="email"
          inputMode="email"
          value={email}
          placeholder="jane@example.com"
          autoComplete="off"
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      {chooseStart && (
        <div className="form-row">
          <span className="form-label" id="start-with">
            Start with
          </span>
          <div className="choice-row" role="radiogroup" aria-labelledby="start-with">
            {STARTS.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                className="choice"
                role="radio"
                aria-checked={startWith === value}
                onClick={() => setStartWith(value)}
              >
                <Icon size={15} strokeWidth={1.5} aria-hidden />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="dialog-note">You can add more fields and details in the next step.</p>
      <div className="dialog-actions">
        <button type="button" className="btn-secondary" onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className="btn-primary" disabled={!valid}>
          Next
        </button>
      </div>
    </form>
  )
}

function SignaturePad({
  updatingName,
  saveError,
  onClose,
  onBack,
  onUse,
  onSave,
}: {
  updatingName: string | null
  saveError: string
  onClose: () => void
  onBack: () => void
  onUse: (dataUrl: string) => void
  onSave: (dataUrl: string) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingPointer = useRef<number | null>(null)
  const [hasInk, setHasInk] = useState(false)
  const [error, setError] = useState('')

  const point = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    const bounds = canvas?.getBoundingClientRect()
    if (!canvas || !bounds) return null
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * canvas.width,
      y: ((event.clientY - bounds.top) / bounds.height) * canvas.height,
    }
  }

  const startStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return
    const canvas = canvasRef.current
    const position = point(event)
    const context = canvas?.getContext('2d')
    if (!canvas || !position || !context) {
      setError('Drawing is not available in this browser.')
      return
    }
    event.preventDefault()
    canvas.setPointerCapture(event.pointerId)
    drawingPointer.current = event.pointerId
    context.beginPath()
    context.moveTo(position.x, position.y)
    context.lineTo(position.x + 0.1, position.y + 0.1)
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.lineWidth = 7
    context.strokeStyle = '#171717'
    context.stroke()
    setHasInk(true)
    setError('')
  }

  const continueStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (drawingPointer.current !== event.pointerId) return
    const context = canvasRef.current?.getContext('2d')
    const position = point(event)
    if (!context || !position) return
    event.preventDefault()
    context.lineTo(position.x, position.y)
    context.stroke()
  }

  const endStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (drawingPointer.current !== event.pointerId) return
    drawingPointer.current = null
    if (canvasRef.current?.hasPointerCapture(event.pointerId)) {
      canvasRef.current.releasePointerCapture(event.pointerId)
    }
  }

  const clear = () => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) {
      setError('Drawing is not available in this browser.')
      return
    }
    context.clearRect(0, 0, canvas.width, canvas.height)
    setHasInk(false)
    setError('')
  }

  const getDataUrl = () => canvasRef.current?.toDataURL('image/png') ?? ''

  return (
    <Dialog
      title={updatingName ? `Update ${updatingName}` : 'Draw your signature'}
      onClose={onClose}
      onBack={onBack}
      className="signature-dialog"
    >
      <div className="signature-pad-wrap">
        <canvas
          ref={canvasRef}
          className="signature-pad"
          width={900}
          height={360}
          aria-label="Draw your signature here"
          onPointerDown={startStroke}
          onPointerMove={continueStroke}
          onPointerUp={endStroke}
          onPointerCancel={endStroke}
        />
        <div className="signature-pad-actions">
          <span className="dialog-note">Draw with your finger or mouse.</span>
          <button type="button" className="btn-secondary" onClick={clear}>
            Clear
          </button>
        </div>
      </div>
      {error && (
        <p className="field-detection-warning" role="alert">
          {error}
        </p>
      )}
      {saveError && (
        <p className="field-detection-warning" role="alert">
          {saveError}
        </p>
      )}
      {!hasInk && <p className="dialog-note">Sign above to continue.</p>}
      {updatingName ? (
        <div className="dialog-actions">
          <button type="button" className="btn-primary" disabled={!hasInk} onClick={() => onSave(getDataUrl())}>
            Save changes
          </button>
        </div>
      ) : (
        <div className="signature-draw-actions">
          <button type="button" className="btn-secondary" disabled={!hasInk} onClick={() => onUse(getDataUrl())}>
            Use once
          </button>
          <button type="button" className="btn-primary" disabled={!hasInk} onClick={() => onSave(getDataUrl())}>
            Save &amp; use
          </button>
        </div>
      )}
    </Dialog>
  )
}

/** Signature flow: add my own signature, or request one from someone else. */
export function SignatureDialog({
  onClose,
  targetFieldId = null,
  onSignatureApplied,
}: {
  onClose: () => void
  targetFieldId?: string | null
  onSignatureApplied?: () => void
}) {
  const [step, setStep] = useState<Step>(targetFieldId ? 'mine' : 'choose')
  const [stored, setStored] = useState(() => readSavedSignatures())
  const [signatureError, setSignatureError] = useState(stored.error ?? '')
  const [updatingSignatureId, setUpdatingSignatureId] = useState<string | null>(null)

  const useSignature = (dataUrl: string) => {
    if (targetFieldId) {
      if (attachSignatureToField(targetFieldId, dataUrl)) onSignatureApplied?.()
      return
    }
    void insertSignature(dataUrl)
    onClose()
  }

  const saveSignature = (dataUrl: string) => {
    const existing = updatingSignatureId
      ? stored.signatures.find((signature) => signature.id === updatingSignatureId)
      : undefined
    if (updatingSignatureId && !existing) {
      setSignatureError('That saved signature could not be found.')
      return
    }

    const updated = existing
      ? stored.signatures.map((signature) =>
          signature.id === existing.id ? { ...signature, dataUrl } : signature,
        )
      : [...stored.signatures, newSavedSignature(dataUrl, stored.signatures.length)]
    const error = writeSavedSignatures(updated)
    if (error) {
      setSignatureError(error)
      return
    }

    setStored({ signatures: updated, error: null })
    setSignatureError('')
    if (!updatingSignatureId || targetFieldId) {
      useSignature(dataUrl)
      return
    }
    setUpdatingSignatureId(null)
    setStep('mine')
  }

  if (step === 'draw') {
    const updatingName =
      stored.signatures.find((signature) => signature.id === updatingSignatureId)?.name ?? null
    return (
      <SignaturePad
        updatingName={updatingName}
        saveError={signatureError}
        onClose={onClose}
        onBack={() => {
          setUpdatingSignatureId(null)
          setStep('mine')
        }}
        onUse={useSignature}
        onSave={saveSignature}
      />
    )
  }

  if (step === 'mine') {
    return (
      <Dialog
        title="My signatures"
        onClose={onClose}
        onBack={targetFieldId ? undefined : () => setStep('choose')}
        className="signature-dialog"
      >
        {signatureError && (
          <p className="field-detection-warning" role="alert">
            {signatureError}
          </p>
        )}
        {stored.signatures.length > 0 ? (
          <div className="saved-signature-list">
            {stored.signatures.map((signature) => (
              <div className="saved-signature" key={signature.id}>
                <button
                  type="button"
                  className="saved-signature-use"
                  aria-label={`Use ${signature.name}`}
                  onClick={() => useSignature(signature.dataUrl)}
                >
                  <img src={signature.dataUrl} alt="" draggable={false} />
                  <span>{signature.name}</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary saved-signature-update"
                  aria-label={`Update ${signature.name}`}
                  onClick={() => {
                    setUpdatingSignatureId(signature.id)
                    setStep('draw')
                  }}
                >
                  Update
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="dialog-note">No saved signatures yet. Draw one to save it for next time.</p>
        )}
        <button
          type="button"
          className="btn-primary signature-draw-new"
          onClick={() => {
            setUpdatingSignatureId(null)
            setSignatureError('')
            setStep('draw')
          }}
        >
          <Pencil size={16} strokeWidth={1.5} aria-hidden />
          Draw a new signature
        </button>
      </Dialog>
    )
  }

  if (step === 'request') {
    return (
      <Dialog title="Request a signature" onClose={onClose} onBack={() => setStep('choose')}>
        <SignerForm onDone={onClose} />
      </Dialog>
    )
  }

  return (
    <Dialog title="Signature" onClose={onClose}>
      <div className="option-list">
        <button type="button" className="option" onClick={() => setStep('mine')}>
          <span className="option-icon">
            <PenLine size={16} strokeWidth={1.5} aria-hidden />
          </span>
          <span className="option-text">
            <span className="option-title">Add my signature</span>
            <span className="option-sub">Draw a new one or choose a saved signature</span>
          </span>
        </button>
        <button type="button" className="option" onClick={() => setStep('request')}>
          <span className="option-icon">
            <Send size={16} strokeWidth={1.5} aria-hidden />
          </span>
          <span className="option-text">
            <span className="option-title">Request a signature</span>
            <span className="option-sub">Mark where someone else signs</span>
          </span>
        </button>
      </div>
    </Dialog>
  )
}

/** Opened from "Add additional person" on a signer's +: a new person, starting with a signature or a field. */
export function PersonDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="Add additional person" onClose={onClose}>
      <SignerForm chooseStart onDone={onClose} />
    </Dialog>
  )
}

import { useState, type FormEvent } from 'react'
import { Dialog } from '../components/Dialog'
import { createSigner } from '../lib/insert'
import { useStore } from '../store'
import type { DocFile, FieldObject, Signer } from '../types'

function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

function displayName(email: string): string {
  return email
    .split('@')[0]
    .replace(/[._+-]+/g, ' ')
    .replace(/(^|\s)[a-z]/g, (letter) => letter.toUpperCase())
}

function incompleteAssignedSigners(file: DocFile): Signer[] {
  const signers = new Map<string, Signer>()
  for (const object of file.objects) {
    const signer =
      object.type === 'signatureRequest'
        ? object.signer
        : object.type === 'field' && !object.value.trim() && !object.signatureSrc
          ? object.signer
          : undefined
    if (signer) signers.set(signer.email.trim().toLowerCase(), signer)
  }
  return [...signers.values()]
}

export function SendDocumentDialog({ file, onClose }: { file: DocFile; onClose: () => void }) {
  const showToast = useStore((state) => state.showToast)
  const [email, setEmail] = useState('')
  const fields = file.objects.filter(
    (object): object is FieldObject =>
      object.type === 'field' && !object.value.trim() && !object.signatureSrc && !object.signer,
  )
  const assignedRecipients = incompleteAssignedSigners(file)
  const invalidAssignedRecipients = assignedRecipients.filter((signer) => !validEmail(signer.email))
  const valid = (fields.length === 0 || validEmail(email)) && invalidAssignedRecipients.length === 0
  const requiresEmail = fields.length > 0 || assignedRecipients.length === 0

  const send = (event: FormEvent) => {
    event.preventDefault()
    if (!valid || (requiresEmail && !validEmail(email))) return

    const recipients = new Map(assignedRecipients.map((signer) => [signer.email.trim().toLowerCase(), signer]))
    if (fields.length > 0) {
      const state = useStore.getState()
      const before = state.snapshot()
      const normalizedEmail = email.trim().toLowerCase()
      const existingSigner = file.objects
        .flatMap((object) => (object.type === 'field' || object.type === 'signatureRequest' ? [object.signer] : []))
        .find((signer) => signer?.email.trim().toLowerCase() === normalizedEmail)
      const signer = existingSigner ?? createSigner(displayName(email.trim()), email.trim())
      for (const field of fields) {
        state.updateObject(field.id, { signer, showSigner: /^(form field|text)$/i.test(field.label) })
      }
      state.record(before)
      recipients.set(normalizedEmail, signer)
    } else if (assignedRecipients.length === 0) {
      const signer = createSigner(displayName(email.trim()), email.trim())
      recipients.set(email.trim().toLowerCase(), signer)
    }

    onClose()
    if (recipients.size === 1) {
      showToast(`Email draft opened for ${[...recipients.values()][0].email}`)
    } else {
      showToast(`Email drafts opened for ${recipients.size} assigned people`)
    }
  }

  const description =
    assignedRecipients.length > 0
      ? fields.length > 0
        ? `Send to the assigned people below, and assign the ${fields.length} unassigned ${fields.length === 1 ? 'field' : 'fields'} to someone else.`
        : 'Send this document to the people assigned to its incomplete fields.'
      : fields.length > 0
        ? `Send the ${fields.length} unassigned ${fields.length === 1 ? 'field' : 'fields'} to someone to fill out.`
        : 'No blank fields remain. Enter an email to send the document as it is.'

  return (
    <Dialog title="Send it out" onClose={onClose}>
      <form className="dialog-form" noValidate onSubmit={send}>
        <p className="dialog-note">{description}</p>
        {assignedRecipients.length > 0 && (
          <div className="send-recipient-list" aria-label="Assigned recipients">
            {assignedRecipients.map((signer) => (
              <div className="send-recipient" key={signer.id}>
                <span>{signer.name}</span>
                <span>{signer.email}</span>
              </div>
            ))}
          </div>
        )}
        {requiresEmail && (
          <label className="form-row">
            <span className="form-label">
              {assignedRecipients.length > 0 ? 'Also assign unassigned fields to' : 'To'}
            </span>
            <input
              className="input"
              type="email"
              inputMode="email"
              value={email}
              placeholder="name@example.com"
              autoComplete="email"
              autoFocus
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
        )}
        {invalidAssignedRecipients.length > 0 && (
          <p className="field-detection-warning" role="alert">
            Fix the email address for each assigned person before sending.
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!valid || (requiresEmail && !validEmail(email))}>
            {assignedRecipients.length > 0
              ? fields.length > 0
                ? 'Send to everyone'
                : 'Send to assigned people'
              : 'Send'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

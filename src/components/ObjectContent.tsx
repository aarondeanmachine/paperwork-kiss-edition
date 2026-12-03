import type { ReactNode } from 'react'
import { PenLine } from 'lucide-react'
import type { FieldObject, ImageObject, SignatureRequestObject } from '../types'

/** How each non-text object looks. Shared by the editor and the thumbnails. */

export function ImageContent({ object }: { object: ImageObject }) {
  return <img className="obj-img" data-kind={object.type} src={object.src} alt="" draggable={false} />
}

export function LineContent() {
  return <div className="doc-line" />
}

export function SignatureRequestContent({ object }: { object: SignatureRequestObject }) {
  return (
    <div className="sig-request" data-tone={object.signer.tone}>
      <div className="sig-request-title">
        <PenLine size={12} strokeWidth={1.75} aria-hidden />
        <span>Signature</span>
      </div>
      <div className="sig-request-name">{object.signer.name}</div>
    </div>
  )
}

/**
 * The field's box. Generic fields that belong to a person ("Text", "Form field") carry
 * that person's name on the right, after a divider, styled like the signature block's name.
 */
export function FieldShell({ object, children }: { object: FieldObject; children: ReactNode }) {
  const content = object.value || (object.showPlaceholder === false ? '' : object.label)
  const horizontalPadding = Math.min(12, object.width * 0.2)
  const fontSize = Math.min(
    14,
    Math.max(1, object.height - 2),
    (object.width - horizontalPadding) / (Math.max(1, content.length) * 0.62),
  )
  return (
    <div
      className="field"
      data-control={object.control}
      data-empty={!object.value && !object.signatureSrc || undefined}
      data-tone={object.signer?.tone}
      style={{ fontSize, padding: `0 ${Math.min(6, fontSize * 0.35)}px` }}
    >
      {children}
      {object.signer && object.showSigner && (
        <>
          <span className="field-divider" />
          <span className="field-signer">{object.signer.name}</span>
        </>
      )}
    </div>
  )
}

export function FieldContent({ object }: { object: FieldObject }) {
  return (
    <FieldShell object={object}>
      {object.control === 'choice' ? (
        object.choiceOptions?.map((option) => (
          <span
            key={option.label}
            className="field-choice-mark"
            style={{
              left: `${option.x * 100}%`,
              top: `${option.y * 100}%`,
              width: `${option.width * 100}%`,
              height: `${option.height * 100}%`,
            }}
            aria-hidden="true"
          >
            {object.value === option.label ? '✓' : ''}
          </span>
        ))
      ) : object.signatureSrc ? (
        <img className="field-signature" src={object.signatureSrc} alt="Signature" draggable={false} />
      ) : (
        <span className="field-text">
          {object.value || (object.showPlaceholder === false ? '' : object.label)}
        </span>
      )}
    </FieldShell>
  )
}

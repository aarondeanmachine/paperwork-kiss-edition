import { useState, type FormEvent } from 'react'
import { Calendar, Ellipsis, Mail, Plus, Type, User, UserPlus, type LucideIcon } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import {
  FieldContent,
  ImageContent,
  LineContent,
  SignatureRequestContent,
} from '../components/ObjectContent'
import { MenuDivider, MenuItem, MenuLabel, Popover, type Placement } from '../components/Popover'
import { createSigner } from '../lib/insert'
import { FIELD_GAP, FIELD_HEIGHT } from '../lib/layout'
import { useStore } from '../store'
import type { FieldObject, ImageObject, LineObject, SignatureRequestObject, Signer } from '../types'
import { ObjectFrame } from './ObjectFrame'

const select = (id: string) => useStore.getState().select(id)

/* ---------- Signature image and photo ---------- */

export function ImageBox({ object }: { object: ImageObject }) {
  return (
    <ObjectFrame
      object={object}
      resize="aspect"
      minWidth={32}
      className="obj-image"
      onTap={() => select(object.id)}
    >
      <ImageContent object={object} />
    </ObjectFrame>
  )
}

/* ---------- Line ---------- */

/** A drawn line: it can be selected, moved, made longer or shorter, and deleted. */
export function LineBox({ object }: { object: LineObject }) {
  return (
    <ObjectFrame object={object} resize="width" minWidth={16} className="obj-line" onTap={() => select(object.id)}>
      <LineContent />
    </ObjectFrame>
  )
}

/* ---------- The + attached to a signer's boxes ---------- */

interface SignerField {
  label: string
  icon: LucideIcon
  /** What the field starts with: details the sender already knows are filled in. */
  value: (signer: Signer) => string
  /** Generic fields show the person's name in the box, since the label does not say whose it is. */
  showSigner?: boolean
}

const SIGNER_FIELDS: SignerField[] = [
  { label: 'Name', icon: User, value: (signer) => signer.name },
  { label: 'Email', icon: Mail, value: (signer) => signer.email },
  { label: 'Date signed', icon: Calendar, value: () => '', showSigner: true },
  { label: 'Text', icon: Type, value: () => '', showSigner: true },
]

type SignerBox = (SignatureRequestObject | FieldObject) & { signer: Signer }

/**
 * Shown on any selected box that belongs to a signer: the signature placeholder
 * and every field added for that person. Adds more fields for the same person,
 * or starts a new person.
 */
function SignerAttachment({ object }: { object: SignerBox }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [placement, setPlacement] = useState<Placement>('bottom-end')
  const { signer } = object

  /** Each new field stacks under everything this person already has on the page. */
  const addField = (field: SignerField) => {
    setMenuOpen(false)
    const state = useStore.getState()
    const theirs = state
      .snapshot()
      .objects.filter(
        (item) =>
          item.pageId === object.pageId &&
          (item.type === 'field' || item.type === 'signatureRequest') &&
          item.signer?.id === signer.id,
      )
    const lowest = Math.max(object.y + object.height, ...theirs.map((item) => item.y + item.height))
    state.addObject(
      {
        type: 'field',
        pageId: object.pageId,
        x: object.x,
        y: lowest + FIELD_GAP,
        width: object.width,
        height: FIELD_HEIGHT,
        label: field.label,
        value: field.value(signer),
        signer,
        showSigner: field.showSigner,
      },
      // The box stays selected, so several fields can be added in a row. Near the
      // bottom of a page the page grows, so the fields never pile up on each other.
      { select: false, growPage: true },
    )
  }

  return (
    <Popover
      className="signer-add"
      open={menuOpen}
      onClose={() => setMenuOpen(false)}
      label={`Add a field for ${signer.name}`}
      placement={placement}
      trigger={
        <button
          type="button"
          className="attach-btn"
          aria-label={`Add a field for ${signer.name}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={(event) => {
            // Open toward whichever side of the frame has more room.
            const frame = event.currentTarget.closest('.frame')?.getBoundingClientRect()
            const button = event.currentTarget.getBoundingClientRect()
            const onRightHalf = frame ? button.left + button.width / 2 > frame.left + frame.width / 2 : true
            setPlacement(onRightHalf ? 'bottom-end' : 'bottom-start')
            setMenuOpen((open) => !open)
          }}
        >
          <Plus size={14} strokeWidth={1.75} aria-hidden />
        </button>
      }
    >
      <MenuLabel>Fields for {signer.name}</MenuLabel>
      {SIGNER_FIELDS.map((field) => (
        <MenuItem key={field.label} icon={field.icon} label={field.label} onSelect={() => addField(field)} />
      ))}
      <MenuDivider />
      <MenuItem
        icon={UserPlus}
        label="Add additional person"
        onSelect={() => {
          setMenuOpen(false)
          useStore.getState().setDialog('person')
        }}
      />
    </Popover>
  )
}

/* ---------- Form field ---------- */

function FieldActions({
  open,
  placement,
  onClose,
  onToggle,
  onFill,
  onAssign,
}: {
  open: boolean
  placement: Placement
  onClose: () => void
  onToggle: () => void
  onFill: () => void
  onAssign: () => void
}) {
  return (
    <Popover
      className="field-actions"
      open={open}
      onClose={onClose}
      label="Field actions"
      placement={placement}
      trigger={
        <button
          type="button"
          className="attach-btn"
          aria-label="Field actions"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={onToggle}
        >
          <Ellipsis size={15} strokeWidth={1.75} aria-hidden />
        </button>
      }
    >
      <MenuItem
        icon={Type}
        label="Fill this field"
        onSelect={() => {
          onClose()
          onFill()
        }}
      />
      <MenuItem
        icon={UserPlus}
        label="Assign to someone else"
        onSelect={() => {
          onClose()
          onAssign()
        }}
      />
    </Popover>
  )
}

function FieldAssignmentDialog({ object, onClose }: { object: FieldObject; onClose: () => void }) {
  const [step, setStep] = useState<'choose' | 'new'>('choose')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [signers] = useState(() => {
    const known = new Map<string, Signer>()
    for (const item of useStore.getState().snapshot().objects) {
      if ((item.type === 'field' || item.type === 'signatureRequest') && item.signer) {
        known.set(item.signer.id, item.signer)
      }
    }
    return Array.from(known.values())
  })

  const assign = (signer: Signer) => {
    const state = useStore.getState()
    const before = state.snapshot()
    state.updateObject(object.id, {
      signer,
      showSigner: object.showSigner || /^(form field|text)$/i.test(object.label),
    })
    state.record(before)
    onClose()
  }

  const addPerson = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email.trim())) return
    assign(createSigner(name.trim(), email.trim()))
  }

  if (step === 'new') {
    const valid = name.trim() !== '' && /^\S+@\S+\.\S+$/.test(email.trim())
    return (
      <Dialog title="Add someone" onClose={onClose} onBack={() => setStep('choose')}>
        <form className="dialog-form" onSubmit={addPerson}>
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
          <div className="dialog-actions">
            <button type="submit" className="btn-primary" disabled={!valid}>
              Assign
            </button>
          </div>
        </form>
      </Dialog>
    )
  }

  return (
    <Dialog title="Assign field" onClose={onClose}>
      <div className="option-list">
        {signers.map((signer) => (
          <button key={signer.id} type="button" className="option" onClick={() => assign(signer)}>
            <span className="option-icon">
              <User size={16} strokeWidth={1.5} aria-hidden />
            </span>
            <span className="option-text">
              <span className="option-title">{signer.name}</span>
              <span className="option-sub">{signer.email}</span>
            </span>
          </button>
        ))}
        <button type="button" className="option" onClick={() => setStep('new')}>
          <span className="option-icon">
            <UserPlus size={16} strokeWidth={1.5} aria-hidden />
          </span>
          <span className="option-text">
            <span className="option-title">Add someone new</span>
          </span>
        </button>
      </div>
    </Dialog>
  )
}

/** Placed like any object. Tapping offers a choice to fill it or assign it to a signer. */
export function FieldBox({ object }: { object: FieldObject }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [assignOpen, setAssignOpen] = useState(false)
  const [placement, setPlacement] = useState<Placement>('bottom-end')

  const startFilling = () => {
    setMenuOpen(false)
    const state = useStore.getState()
    state.setFieldFillId(object.id)
    state.setDialog('field-fill')
  }

  return (
    <>
      <ObjectFrame
        object={object}
        resize="free"
        minWidth={16}
        minHeight={6}
        className="obj-field"
        onTap={(event) => {
          select(object.id)
          const state = useStore.getState()
          if (state.dialog === 'field-fill') {
            setMenuOpen(false)
            state.setFieldFillId(object.id)
            return
          }
          const frame = event.currentTarget.closest('.frame')?.getBoundingClientRect()
          const box = event.currentTarget.getBoundingClientRect()
          const onRightHalf = frame ? box.left + box.width / 2 > frame.left + frame.width / 2 : true
          setPlacement(onRightHalf ? 'bottom-end' : 'bottom-start')
          setMenuOpen(true)
        }}
        attachment={
          <>
            <FieldActions
              open={menuOpen}
              placement={placement}
              onClose={() => setMenuOpen(false)}
              onToggle={() => setMenuOpen((open) => !open)}
              onFill={startFilling}
              onAssign={() => setAssignOpen(true)}
            />
            {object.signer && <SignerAttachment object={{ ...object, signer: object.signer }} />}
          </>
        }
      >
        <FieldContent object={object} />
      </ObjectFrame>
      {assignOpen && <FieldAssignmentDialog object={object} onClose={() => setAssignOpen(false)} />}
    </>
  )
}

/* ---------- Signature request ---------- */

/** Where the other person signs. */
export function SignatureRequestBox({ object }: { object: SignatureRequestObject }) {
  return (
    <ObjectFrame
      object={object}
      resize="free"
      minWidth={90}
      minHeight={32}
      className="obj-request"
      onTap={() => select(object.id)}
      attachment={<SignerAttachment object={object} />}
    >
      <SignatureRequestContent object={object} />
    </ObjectFrame>
  )
}

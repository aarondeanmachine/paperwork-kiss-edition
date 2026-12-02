import { useEffect, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { useStore, type Success } from '../store'

/**
 * The full-screen "it worked" message, shown after a download finishes or a file
 * is sent to someone. Closing it returns to wherever the action was started.
 */
export function SuccessScreen({ success }: { success: Success }) {
  const close = useStore((state) => state.closeSuccess)
  const showToast = useStore((state) => state.showToast)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [close])

  let hero: string
  let sub: string
  let footer: ReactNode

  if (success.kind === 'download') {
    hero = 'You saved 12 minutes!'
    sub = 'and $432/year on not having Adobe Acrobat'
    footer = (
      <>
        <p className="savings-share-text">Gift time and money</p>
        {/* Sharing is not part of the mockup. */}
        <button
          type="button"
          className="btn-primary savings-share-btn"
          onClick={() => showToast('Sharing is not part of this mockup')}
        >
          Share
        </button>
      </>
    )
  } else {
    // Nothing is really sent in the mockup.
    const [first, ...rest] = success.names
    if (success.ordered || rest.length === 0) {
      // In order, only the first person has it so far.
      hero = `Sent to ${first}!`
      sub =
        rest.length > 0
          ? `Next: ${rest.join(', then ')}, ${rest.length > 1 ? 'each once the one before has signed' : `once ${first} has signed`}`
          : 'They’ll get an email with a link to sign'
    } else {
      // All at once. A long list of names would not fit the headline.
      hero = rest.length === 1 ? `Sent to ${first} and ${rest[0]}!` : `Sent to ${success.names.length} people!`
      sub = 'They’ll each get an email with a link to sign'
    }
    footer = (
      <button type="button" className="btn-primary savings-share-btn" onClick={close}>
        Done
      </button>
    )
  }

  return (
    // role="dialog" also tells the editor to leave the keyboard alone while this is up.
    <div className="savings" role="dialog" aria-modal="true" aria-label={hero} data-kind={success.kind}>
      <button type="button" className="icon-btn savings-close" aria-label="Close" onClick={close}>
        <X size={18} strokeWidth={1.5} aria-hidden />
      </button>

      <div className="savings-main">
        <span className="savings-check">
          <Check size={28} strokeWidth={2.5} aria-hidden />
        </span>
        <h1 className="savings-hero">{hero}</h1>
        <p className="savings-sub">{sub}</p>
      </div>

      <div className="savings-share">{footer}</div>
    </div>
  )
}

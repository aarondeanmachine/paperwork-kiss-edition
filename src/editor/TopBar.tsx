import { useMemo, useState } from 'react'
import { Download, FileDown, House, Lock, Mail, PanelLeft, Send, Shrink } from 'lucide-react'
import { InitialsBadge } from '../components/InitialsBadge'
import { MenuDivider, MenuItem, Popover } from '../components/Popover'
import { firstName, recipientsOf } from '../lib/signers'
import { useActiveFile, useStore } from '../store'
import { DocumentTitle } from './DocumentTitle'
import type { Signer } from '../types'

/** How many initials squares fit on the Share button before the rest collapse into "+N". */
const MAX_BADGES = 3
/** The menu's fixed rows. The widest of them sets the menu's width. */
const LABELS = {
  link: 'Share secure link',
  email: 'Share via email',
  pdf: 'Download as PDF',
  formats: 'Download other format',
  compress: 'Compress file',
}
const ALL_LABEL = 'Share with recipients'
/** An initials square in the menu, the space between two of them, and the gap after a label. */
const BADGE = 18
const BADGE_GAP = 2
const LABEL_GAP = 10

let ruler: CanvasRenderingContext2D | null = null

/** Width of a menu label, in px. */
function labelWidth(text: string): number {
  ruler ??= document.createElement('canvas').getContext('2d')
  if (!ruler) return text.length * 7
  const body = getComputedStyle(document.body)
  const size = getComputedStyle(document.documentElement).getPropertyValue('--text-md').trim()
  ruler.font = `${size} ${body.fontFamily}`
  return ruler.measureText(text).width
}

/**
 * The name to show for a person in the Share menu: their full name if it fits the
 * menu as it is, otherwise just their first name, so a name never widens the menu.
 * @param squares how many squares the "Share with recipients" row shows (0 when there is no such row).
 */
function menuName(signer: Signer, squares: number): string {
  const allRow = squares > 0 ? labelWidth(ALL_LABEL) + LABEL_GAP + squares * BADGE + (squares - 1) * BADGE_GAP : 0
  const widest = Math.max(...Object.values(LABELS).map(labelWidth))
  const room = Math.max(widest, allRow) - LABEL_GAP - BADGE
  const label = squares > 0 ? `Share first with ${signer.name}` : `Share with ${signer.name}`
  return labelWidth(label) <= room ? signer.name : firstName(signer.name)
}

export function TopBar({ title }: { title: string }) {
  const file = useActiveFile()
  const goHome = useStore((state) => state.goHome)
  const showToast = useStore((state) => state.showToast)
  const setDialog = useStore((state) => state.setDialog)
  const openSequence = useStore((state) => state.openSequence)
  const finishDownload = useStore((state) => state.finishDownload)
  const finishSend = useStore((state) => state.finishSend)
  const sidebar = useStore((state) => state.sidebar)
  const setSidebar = useStore((state) => state.setSidebar)
  const [shareOpen, setShareOpen] = useState(false)

  // Everyone with a signature box or a field on the document can be sent it.
  const recipients = useMemo(() => recipientsOf(file), [file])
  const several = recipients.length > 1
  const shown = recipients.slice(0, MAX_BADGES)
  const hidden = recipients.length - shown.length
  /** One square per person, up to the limit, then a "+N" square for the rest. */
  const squares = (
    <>
      {shown.map((signer) => (
        <InitialsBadge key={signer.id} signer={signer} />
      ))}
      {hidden > 0 && (
        <span className="initials" data-more>
          +{hidden}
        </span>
      )}
    </>
  )
  const squareCount = several ? shown.length + (hidden > 0 ? 1 : 0) : 0

  /** Closes the menu, then does what the chosen item is for. */
  const pick = (action: () => void) => () => {
    setShareOpen(false)
    action()
  }

  return (
    <header className="topbar">
      <div className="topbar-group">
        <button type="button" className="icon-btn" aria-label="Home" onClick={goHome}>
          <House size={18} strokeWidth={1.5} aria-hidden />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Pages"
          aria-expanded={sidebar !== 'closed'}
          onClick={() => setSidebar(sidebar === 'closed' ? 'list' : 'closed')}
        >
          <PanelLeft size={18} strokeWidth={1.5} aria-hidden />
        </button>
      </div>

      {/* Tap the name to rename the document. */}
      {file ? <DocumentTitle fileId={file.id} name={title} /> : <div className="topbar-center" />}

      <Popover
        className="share-menu"
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        label="Share"
        placement="bottom-end"
        trigger={
          <button
            type="button"
            className="btn-primary share-btn"
            aria-haspopup="menu"
            aria-expanded={shareOpen}
            onClick={() => setShareOpen((open) => !open)}
          >
            Share
            {/* Like an unread mark: one square per person the file can be sent to. */}
            {recipients.length > 0 && (
              <span className="share-badges" aria-label={`Can be shared with ${recipients.length}`}>
                {squares}
              </span>
            )}
          </button>
        }
      >
        {shareOpen && recipients.length > 0 && (
          <>
            {/* Several people: one row for everyone (it opens the sending sequence), with all their squares. */}
            {several && (
              <button
                type="button"
                className="menu-item"
                role="menuitem"
                data-share="all"
                onClick={pick(() => openSequence(null))}
              >
                <Send size={16} strokeWidth={1.5} aria-hidden />
                <span className="menu-item-label">{ALL_LABEL}</span>
                <span className="menu-squares">{squares}</span>
              </button>
            )}
            {/* Then a row per person: the same popup, with that person at the front. */}
            {several &&
              recipients.map((signer) => (
                <button
                  key={signer.id}
                  type="button"
                  className="menu-item menu-item-fit"
                  role="menuitem"
                  data-sub
                  data-share={signer.id}
                  onClick={pick(() => openSequence(signer.id))}
                >
                  <span className="menu-item-label">Share first with {menuName(signer, squareCount)}</span>
                  <InitialsBadge signer={signer} />
                </button>
              ))}
            {/* One person on the document: there is no order to set, so this sends straight away. */}
            {!several && (
              <button
                type="button"
                className="menu-item menu-item-fit"
                role="menuitem"
                data-share={recipients[0].id}
                onClick={pick(() => finishSend([firstName(recipients[0].name)], false))}
              >
                <Send size={16} strokeWidth={1.5} aria-hidden />
                <span className="menu-item-label">Share with {menuName(recipients[0], 0)}</span>
                <InitialsBadge signer={recipients[0]} />
              </button>
            )}
            <MenuDivider />
          </>
        )}
        <MenuItem icon={Lock} label={LABELS.link} onSelect={pick(() => showToast('Secure link copied'))} />
        <MenuItem icon={Mail} label={LABELS.email} onSelect={pick(() => showToast('Email draft opened'))} />
        <MenuItem icon={Download} label={LABELS.pdf} onSelect={pick(finishDownload)} />
        <MenuItem icon={FileDown} label={LABELS.formats} onSelect={pick(() => setDialog('formats'))} />
        <MenuItem icon={Shrink} label={LABELS.compress} onSelect={pick(() => setDialog('compress'))} />
      </Popover>
    </header>
  )
}

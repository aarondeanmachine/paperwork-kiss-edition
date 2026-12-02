import { Download } from 'lucide-react'
import { Dialog } from '../components/Dialog'
import { useStore } from '../store'

export interface DownloadOption {
  label: string
  detail: string
}

interface DownloadOptionsDialogProps {
  title: string
  options: DownloadOption[]
  onClose: () => void
}

/**
 * A popup of download buttons, one per option. Shared by the Share menu's download choices.
 * Whichever is picked, the download "finishes" on the savings screen.
 */
export function DownloadOptionsDialog({ title, options, onClose }: DownloadOptionsDialogProps) {
  const finishDownload = useStore((state) => state.finishDownload)

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="option-list">
        {options.map((option) => (
          <button
            key={option.label}
            type="button"
            className="option"
            aria-label={`Download: ${option.label}`}
            onClick={finishDownload}
          >
            <span className="option-icon">
              <Download size={16} strokeWidth={1.5} aria-hidden />
            </span>
            <span className="option-text">
              <span className="option-title">{option.label}</span>
              <span className="option-sub">{option.detail}</span>
            </span>
          </button>
        ))}
      </div>
    </Dialog>
  )
}

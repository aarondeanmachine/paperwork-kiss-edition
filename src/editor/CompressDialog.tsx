import { DownloadOptionsDialog, type DownloadOption } from './DownloadOptionsDialog'

const LEVELS: DownloadOption[] = [
  { label: 'Recommended compression', detail: 'Smaller file, good quality' },
  { label: 'Very small', detail: 'Much smaller, lower image quality' },
  { label: 'Ultra compressed', detail: 'Smallest file, lowest quality' },
]

/** Opened from Share: three download buttons, one per compression level. */
export function CompressDialog({ onClose }: { onClose: () => void }) {
  return <DownloadOptionsDialog title="Compress file" options={LEVELS} onClose={onClose} />
}

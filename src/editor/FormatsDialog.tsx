import { DownloadOptionsDialog, type DownloadOption } from './DownloadOptionsDialog'

const FORMATS: DownloadOption[] = [
  { label: '.pdf', detail: 'PDF document' },
  { label: '.docx', detail: 'Word document' },
  { label: '.rtf', detail: 'Rich Text Format' },
  { label: '.md', detail: 'Markdown' },
]

/** Opened from Share: a download button per file format. */
export function FormatsDialog({ onClose }: { onClose: () => void }) {
  return <DownloadOptionsDialog title="Download as" options={FORMATS} onClose={onClose} />
}

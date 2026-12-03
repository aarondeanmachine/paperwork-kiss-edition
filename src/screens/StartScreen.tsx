import { useState } from 'react'
import { FileText, FolderOpen, Plus } from 'lucide-react'
import { MenuItem, Popover } from '../components/Popover'
import { useStore } from '../store'
import { useLocalFileImport } from './useLocalFileImport'

export function StartScreen() {
  const openSample = useStore((state) => state.openSample)
  const [menuOpen, setMenuOpen] = useState(false)
  const localFileImport = useLocalFileImport()

  const openFilePicker = () => {
    setMenuOpen(false)
    localFileImport.openFilePicker()
  }

  return (
    <div
      className="screen start"
      onDragEnter={localFileImport.onDragEnter}
      onDragOver={localFileImport.onDragOver}
      onDragLeave={localFileImport.onDragLeave}
      onDrop={localFileImport.onDrop}
    >
      <input
        ref={localFileImport.inputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
        multiple
        hidden
        onChange={localFileImport.onInputChange}
        aria-label="Choose files to add"
      />
      {localFileImport.dropActive && <div className="home-file-drop-overlay">Drop PDFs or images to add them</div>}
      {localFileImport.importing && <div className="home-import-status" role="status">Importing files…</div>}
      <h1 className="start-wordmark">paperwork.com</h1>
      <p className="start-tagline">let’s get to work</p>

      <Popover
        className="start-add"
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        label="Add a document"
        placement="bottom"
        trigger={
          <button
            type="button"
            className="add-tile"
            aria-label="Add a document"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="plus-dot">
              <Plus size={16} strokeWidth={1.5} aria-hidden />
            </span>
          </button>
        }
      >
        <MenuItem icon={FolderOpen} label="Add from files" onSelect={openFilePicker} />
        <MenuItem icon={FileText} label="Open sample file" onSelect={openSample} />
      </Popover>
    </div>
  )
}

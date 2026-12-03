import { uid } from './id'

export interface SavedSignature {
  id: string
  name: string
  dataUrl: string
}

const STORAGE_KEY = 'paperwork.saved-signatures'

function isSavedSignature(value: unknown): value is SavedSignature {
  if (!value || typeof value !== 'object') return false
  const signature = value as Record<string, unknown>
  return (
    typeof signature.id === 'string' &&
    typeof signature.name === 'string' &&
    typeof signature.dataUrl === 'string' &&
    signature.dataUrl.startsWith('data:image/')
  )
}

export function readSavedSignatures(): { signatures: SavedSignature[]; error: string | null } {
  let stored: string | null
  try {
    stored = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return { signatures: [], error: 'Saved signatures are unavailable in this browser.' }
  }
  if (!stored) return { signatures: [], error: null }

  let parsed: unknown
  try {
    parsed = JSON.parse(stored)
  } catch {
    return { signatures: [], error: 'Saved signatures could not be read from this browser.' }
  }
  if (!Array.isArray(parsed) || !parsed.every(isSavedSignature)) {
    return { signatures: [], error: 'Saved signatures could not be read from this browser.' }
  }
  return { signatures: parsed, error: null }
}

export function writeSavedSignatures(signatures: SavedSignature[]): string | null {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(signatures))
    return null
  } catch {
    return 'Could not save signatures in this browser. You can still use this signature once.'
  }
}

export function newSavedSignature(dataUrl: string, count: number): SavedSignature {
  return { id: uid('signature'), name: `Signature ${count + 1}`, dataUrl }
}

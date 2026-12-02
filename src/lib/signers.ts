import type { DocFile, Signer } from '../types'

/**
 * The people a document can be shared with: everyone who has a signature box or
 * a field on it, in the order they were first added.
 */
export function recipientsOf(file: DocFile | undefined): Signer[] {
  const seen = new Map<string, Signer>()
  for (const object of file?.objects ?? []) {
    if ((object.type === 'field' || object.type === 'signatureRequest') && object.signer) {
      if (!seen.has(object.signer.id)) seen.set(object.signer.id, object.signer)
    }
  }
  return [...seen.values()]
}

/** "Jane Doe" -> "JD", "Mary Ann Smith" -> "MS", "Jane" -> "J". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  const letters = words.length === 1 ? [words[0]] : [words[0], words[words.length - 1]]
  return letters.map((word) => word[0].toUpperCase()).join('')
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name
}

/** "Jane", "Jane and Sam", "Jane, Sam and Kim". */
export function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

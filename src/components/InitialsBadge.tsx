import { initials } from '../lib/signers'
import type { Signer } from '../types'

/** A small square with a person's initials, in that person's color. */
export function InitialsBadge({ signer }: { signer: Signer }) {
  return (
    <span className="initials" data-tone={signer.tone} title={signer.name}>
      {initials(signer.name)}
    </span>
  )
}

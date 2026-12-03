import { createContext } from 'react'
import type { AlignableObject, AlignmentGuide } from '../lib/alignment'
import { PAGE_HEIGHT } from '../lib/layout'

/** How the page an object sits on is drawn: needed to turn pointer movement into page units. */
export const PageContext = createContext<{
  scale: number
  rotation: number
  pageHeight: number
  alignableObjects: AlignableObject[]
  setGuides: (guides: AlignmentGuide[] | null) => void
}>({
  scale: 1,
  rotation: 0,
  pageHeight: PAGE_HEIGHT,
  alignableObjects: [],
  setGuides: () => {},
})

import { Camera, Folder } from 'lucide-react'

/** How much of the icon's box each of the two small icons takes. */
const PART = 0.7
/** Lines this close together read heavier, so they are drawn a little finer than a full-size icon's. */
const FINER = 0.8

/**
 * "From this device": a small folder with a small camera overlapping its corner,
 * for a menu item that covers both picking a file and taking a photo.
 * It fills the same box as any other menu icon, so labels stay lined up.
 */
export function DeviceIcon({ size = 16, strokeWidth = 1.5 }: { size?: number; strokeWidth?: number }) {
  const part = Math.round(size * PART)
  const stroke = strokeWidth * FINER
  return (
    <span className="duo-icon" style={{ width: size, height: size }} aria-hidden>
      {/* absoluteStrokeWidth sets the line weight in px, whatever size the icon is drawn at. */}
      <Folder className="duo-icon-back" size={part} strokeWidth={stroke} absoluteStrokeWidth />
      <Camera className="duo-icon-front" size={part} strokeWidth={stroke} absoluteStrokeWidth />
    </span>
  )
}

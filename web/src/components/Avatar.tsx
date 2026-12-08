import type { PhotoCrop } from '../api/types'
import { cropOf } from '../lib/crop'
import { FocusImage } from './FocusImage'

// Foto da pessoa (não do personagem); sem foto, a inicial do nome.
// Decorativa: o nome sempre aparece escrito ao lado.
export function Avatar({ name, photo, crop, large }: { name: string; photo: string; crop?: PhotoCrop; large?: boolean }) {
  return (
    <span className={`user-photo ${large ? 'large' : ''}`} aria-hidden>
      {photo ? <FocusImage src={photo} focus={cropOf(crop, 'square')} /> : name.trim()[0]?.toUpperCase()}
    </span>
  )
}

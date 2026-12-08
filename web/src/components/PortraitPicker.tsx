import { Undo2 } from 'lucide-react'
import type { PhotoChange, PhotoCrop } from '../api/types'
import { cropOf } from '../lib/crop'
import { FocusImage } from './FocusImage'
import { PhotoEditor } from './PhotoEditor'

// Retrato no criador, em moldura 4:5. Nada é enviado aqui: `draft` (imagem e recorte
// escolhidos) vai junto quando a ficha é salva. `src`/`crop`: o retrato já salvo.
export type PortraitDraft = PhotoChange & { url: string }
export function PortraitPicker({ src, crop, draft, name, onPick, onReset }: {
  src?: string; crop?: PhotoCrop; draft: PortraitDraft | null; name: string
  onPick: (v: PhotoChange) => void; onReset: () => void
}) {
  const shown = draft?.url ?? src
  const shownCrop = draft?.crop ?? crop
  return (
    <div className="portrait">
      <div className="portrait-frame">
        {shown ? <FocusImage src={shown} focus={cropOf(shownCrop, 'tall')} alt={`Retrato de ${name || 'personagem'}`} /> : (
          <span className="portrait-empty" aria-hidden>{name.trim()[0]?.toUpperCase() || '?'}</span>
        )}
      </div>
      <div className="portrait-actions">
        <PhotoEditor kind="hero" noun="retrato" name={name} photo={shown} crop={shownCrop} saveLabel="Usar assim" onSave={onPick} />
        {draft && (
          <button type="button" className="ghost" onClick={onReset}><Undo2 size={16} aria-hidden />{src ? 'Voltar ao salvo' : 'Tirar retrato'}</button>
        )}
      </div>
    </div>
  )
}

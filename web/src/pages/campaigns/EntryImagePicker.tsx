import type { ImageFocus, WorldInput } from '../../api/types'
import { FocusImage } from '../../components/FocusImage'
import { FocusPicker } from '../../components/FocusPicker'
import { BannerFace } from './parts'

// Imagem de uma entrada do mundo: as prévias são o banner e os cartões de verdade (ADR 0036).
export function EntryImagePicker({ url, entry, file, onFile, onFocus }: {
  url?: string; entry: WorldInput; file: File | null
  onFile: (f: File | null) => void; onFocus: (f: ImageFocus) => void
}) {
  const npc = entry.kind === 'npc'
  return (
    <FocusPicker url={url} file={file} onFile={onFile} focus={entry.focus} onFocus={onFocus}
      hint={npc ? 'até 5 MB; na página do personagem ela aparece inteira' : 'até 5 MB; vira o banner da página'}
      previews={(src) => {
        const card = { ...entry, title: entry.title || 'Título', imageUrl: src }
        return (
          <>
            {!npc && (
              <div className="wide">
                <span className="label">Página</span>
                <div className="entry-banner">
                  <FocusImage src={src} focus={entry.focus} />
                  <span className="entry-banner-shade" aria-hidden />
                  <div className="entry-banner-info"><strong>{card.title}</strong></div>
                </div>
              </div>
            )}
            <div><span className="label">Cartão</span><div className="world-banner"><BannerFace e={card} size="md" /></div></div>
            <div><span className="label">Miniatura</span><div className="world-banner sm"><BannerFace e={card} size="sm" /></div></div>
          </>
        )
      }} />
  )
}

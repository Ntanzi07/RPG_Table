import { Undo2 } from 'lucide-react'
import type { PhotoChange, WorldInput } from '../../api/types'
import { FocusImage } from '../../components/FocusImage'
import { PhotoEditor } from '../../components/PhotoEditor'
import { cropOf } from '../../lib/crop'
import { BannerFace, EntryPortrait } from './parts'

// Imagem de uma entrada do mundo: deitada vira banner, em pé vira retrato (ADR 0047).
// As prévias são as peças de verdade. Nada é enviado aqui: vai no "Salvar" do formulário.
export function EntryImagePicker({ src, saved, entry, onPick, onReset }: {
  src?: string; saved: boolean; entry: WorldInput; onPick: (v: PhotoChange) => void
  onReset?: () => void // só quando há mudança não salva
}) {
  const card = { ...entry, title: entry.title || 'Título', imageUrl: src }
  return (
    <section className="entry-image" aria-label="Imagem">
      <span className="label">Imagem</span>
      <div className="entry-image-actions">
        <PhotoEditor kind="world" noun="imagem" name={entry.title} photo={src} crop={entry.crop} layout={entry.layout} saveLabel="Usar assim" onSave={onPick} />
        {onReset && <button type="button" className="ghost" onClick={onReset}><Undo2 size={16} aria-hidden />{saved ? 'Voltar à imagem salva' : 'Tirar imagem'}</button>}
      </div>
      {!src && <p className="muted">Até 5 MB. Deitada, vira o banner da página; em pé, o retrato ao lado do texto.</p>}
      {src && (
        <div className={`entry-image-previews ${entry.layout}`}>
          <div>
            <span className="label">Página: {entry.layout === 'wide' ? 'banner' : 'retrato'}</span>
            {entry.layout === 'tall' ? <EntryPortrait src={src} crop={entry.crop} alt="" /> : (
              <div className="entry-banner">
                <FocusImage src={src} focus={cropOf(entry.crop, 'wide')} />
                <span className="entry-banner-shade" aria-hidden />
                <div className="entry-banner-info"><strong>{card.title}</strong></div>
              </div>
            )}
          </div>
          <div><span className="label">Cartão</span><div className="world-banner"><BannerFace e={card} size="md" /></div></div>
        </div>
      )}
    </section>
  )
}

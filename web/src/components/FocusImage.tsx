import { useState, type CSSProperties } from 'react'

import type { ImageFocus } from '../api/types'
import { CENTER } from '../lib/focus'

// Imagem que cobre a moldura com o ponto escolhido no centro (ADR 0036). A moldura
// (o elemento pai) precisa de position: relative e tamanho próprio. A conta fica no
// CSS (.focus-image); daqui só vai a proporção da imagem, conhecida quando ela carrega.
export function FocusImage({ src, focus = CENTER, alt = '' }: { src: string; focus?: ImageFocus; alt?: string }) {
  const [ratio, setRatio] = useState(0)
  const vars = { '--r': ratio || 1, '--x': focus.x / 100, '--y': focus.y / 100, '--zoom': focus.zoom / 100, opacity: ratio ? 1 : 0 }
  return (
    <span className="focus-image">
      <img src={src} alt={alt} loading="lazy" draggable={false} style={vars as CSSProperties}
        onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight || 1)} />
    </span>
  )
}

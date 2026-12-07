import { useEffect, useState, type KeyboardEvent, type PointerEvent } from 'react'

import type { ImageFocus, WorldInput } from '../../api/types'
import { Field } from '../../components/common'
import { FocusImage } from '../../components/FocusImage'
import { CENTER } from '../../lib/focus'
import { BannerFace } from './parts'

// os mesmos limites do servidor (internal/uploads)
const MAX = 5 << 20
const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

const clamp = (n: number) => Math.round(Math.min(100, Math.max(0, n)))

// Imagem de uma entrada do mundo (ADR 0036): escolher o arquivo, o ponto que fica no
// centro e o zoom, vendo os cortes de verdade. Nada é enviado aqui: vai no "Salvar".
export function FocusPicker({ url, entry, file, onFile, onFocus }: {
  url?: string; entry: WorldInput; file: File | null
  onFile: (f: File | null) => void; onFocus: (f: ImageFocus) => void
}) {
  const [local, setLocal] = useState('')
  const [error, setError] = useState('')
  useEffect(() => () => { if (local) URL.revokeObjectURL(local) }, [local])
  const src = file ? local : url
  const { focus } = entry
  const npc = entry.kind === 'npc'
  const card = { ...entry, title: entry.title || 'Título', imageUrl: src }

  function pick(f?: File) {
    if (!f) return
    const problem = !TYPES.includes(f.type) ? 'Use uma imagem PNG, JPG, WEBP ou GIF.' : f.size > MAX ? 'A imagem passa de 5 MB.' : ''
    setError(problem)
    if (problem) return
    setLocal(URL.createObjectURL(f))
    onFile(f)
  }
  function point(stage: Element, clientX: number, clientY: number) {
    const r = stage.getBoundingClientRect()
    onFocus({ ...focus, x: clamp(((clientX - r.left) / r.width) * 100), y: clamp(((clientY - r.top) / r.height) * 100) })
  }
  // No toque, só a bolinha arrasta: assim o dedo na imagem ainda rola a página (e um toque marca o ponto).
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || (e.pointerType !== 'mouse' && !(e.target as Element).closest('.focus-point'))) return
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function keys(e: KeyboardEvent) {
    const step = e.shiftKey ? 10 : 2
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (!d) return
    e.preventDefault()
    onFocus({ ...focus, x: clamp(focus.x + d[0]), y: clamp(focus.y + d[1]) })
  }

  return (
    <section className="focus-picker" aria-label="Imagem">
      <Field label="Imagem" hint={npc ? 'até 5 MB; na página do personagem ela aparece inteira' : 'até 5 MB; vira o banner da página'}>
        <input type="file" accept={TYPES.join(',')} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
      </Field>
      {error && <p className="error" role="alert">{error}</p>}
      {src && (
        <div className="focus-body">
          <div className="focus-controls">
            <small className="muted">Clique na imagem ou arraste a bolinha até o que deve ficar no centro.</small>
            <div className="focus-stage" onPointerDown={down}
              onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && point(e.currentTarget, e.clientX, e.clientY)}
              onClick={(e) => e.detail > 0 && point(e.currentTarget, e.clientX, e.clientY)}>
              <img src={src} alt="Imagem inteira" draggable={false}
                onError={() => { if (file) { setError('Não consegui abrir essa imagem. Tente outra.'); onFile(null) } }} />
              <button type="button" className="focus-point" style={{ left: `${focus.x}%`, top: `${focus.y}%` }} onKeyDown={keys}
                aria-label={`Centro da imagem: ${focus.x}% na horizontal, ${focus.y}% na vertical. Use as setas para mover.`} />
            </div>
            <label className="field focus-zoom">
              <span>Zoom: {focus.zoom}%</span>
              <input type="range" min={100} max={300} step={5} value={focus.zoom} onChange={(e) => onFocus({ ...focus, zoom: Number(e.target.value) })} />
            </label>
            <div className="row compact">
              <button type="button" className="ghost small" onClick={() => onFocus(CENTER)}>Centralizar</button>
              {file && <button type="button" className="ghost small" onClick={() => onFile(null)}>{url ? 'Voltar à imagem salva' : 'Tirar imagem'}</button>}
            </div>
          </div>
          <div className="focus-previews">
            {!npc && (
              <div className="wide">
                <span className="label">Página</span>
                <div className="entry-banner">
                  <FocusImage src={src} focus={focus} />
                  <span className="entry-banner-shade" aria-hidden />
                  <div className="entry-banner-info"><strong>{card.title}</strong></div>
                </div>
              </div>
            )}
            <div><span className="label">Cartão</span><div className="world-banner"><BannerFace e={card} size="md" /></div></div>
            <div><span className="label">Miniatura</span><div className="world-banner sm"><BannerFace e={card} size="sm" /></div></div>
          </div>
        </div>
      )}
    </section>
  )
}

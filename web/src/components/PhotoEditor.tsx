import { Crop, ImagePlus, RectangleHorizontal, RectangleVertical } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { errorMessage } from '../api/client'
import type { ImageFocus, ImageLayout, PhotoChange, PhotoCrop } from '../api/types'
import { cropFrame, cropOf, FACE, MAX_ZOOM, placeCrop, type CropShape } from '../lib/crop'
import { IMAGE_ACCEPT, imageProblem } from '../lib/image'
import { FocusImage } from './FocusImage'
import { InfoDialog } from './InfoDialog'

type ShapeInfo = { shape: CropShape; label: string; where: string; round?: boolean }
// Onde o retrato do herói e a foto da conta aparecem, e em que formato.
const KINDS: Record<'hero' | 'user', ShapeInfo[]> = {
  hero: [
    { shape: 'tall', label: 'Vertical', where: 'Na ficha, na lista de fichas e no painel do mestre.' },
    { shape: 'square', label: 'Redondo', where: 'No token do mapa.', round: true },
  ],
  user: [{ shape: 'square', label: 'Quadrado', where: 'No topo do site e nos participantes da campanha.' }],
}
// Mundo (ADR 0047): o formato escolhido decide como a página fica; o cartão tem recorte próprio.
const PAGE: Record<ImageLayout, ShapeInfo> = {
  wide: { shape: 'wide', label: 'Página', where: 'Banner no alto da página; no celular ele fica mais alto.' },
  tall: { shape: 'tall', label: 'Página', where: 'Retrato ao lado do texto, como um personagem.' },
}
const CARD: ShapeInfo = { shape: 'card', label: 'Cartão', where: 'Nas listas da campanha e nos cenários do mestre.' }

type Open = { src: string; file: File | null; crop: PhotoCrop }

// Os botões de escolher e ajustar a imagem, com a janela de recorte (ADR 0046).
// onSave recebe o arquivo (null = só o recorte mudou); se a promessa falhar, o erro aparece na janela.
export function PhotoEditor({ kind, photo, crop, layout, noun, name, saveLabel = 'Salvar', onSave }: {
  kind: 'hero' | 'user' | 'world'; photo?: string; crop?: PhotoCrop; layout?: ImageLayout; noun: 'foto' | 'retrato' | 'imagem'; name: string; saveLabel?: string
  onSave: (v: PhotoChange) => Promise<unknown> | void
}) {
  const inputId = useId()
  const [open, setOpen] = useState<Open | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const close = () => {
    if (open?.file) URL.revokeObjectURL(open.src)
    setOpen(null)
  }
  function pick(f?: File) {
    if (!f) return
    const p = imageProblem(f)
    setProblem(p)
    if (!p) setOpen({ src: URL.createObjectURL(f), file: f, crop: {} })
  }
  return (
    <>
      <input id={inputId} className="sr-only" type="file" accept={IMAGE_ACCEPT} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
      <label htmlFor={inputId} className="button"><ImagePlus size={16} aria-hidden />{photo ? `Trocar ${noun}` : `Pôr ${noun}`}</label>
      {photo && (
        <button type="button" aria-label={`Ajustar o recorte: ${noun}`} onClick={() => { setProblem(null); setOpen({ src: photo, file: open?.file ?? null, crop: crop ?? {} }) }}>
          <Crop size={16} aria-hidden />Ajustar
        </button>
      )}
      {problem && <p className="error photo-problem" role="alert">{problem}</p>}
      <InfoDialog open={!!open} onClose={close} keepOpen kicker={`Ajustar ${noun}`} title={name || 'Sem nome'} icon={<Crop aria-hidden />}>
        {open && (
          <CropForm {...open} fixed={kind === 'world' ? undefined : KINDS[kind]} layout={layout} name={name} saveLabel={saveLabel} onCancel={close}
            onSave={async (c, l) => { await onSave({ file: open.file, crop: c, layout: l }); close() }}
            onBroken={() => { close(); setProblem('Não consegui abrir essa imagem. Tente outra.') }} />
        )}
      </InfoDialog>
    </>
  )
}

// fixed: os formatos do herói e da conta. Sem ele é o mundo, que escolhe entre deitado e em pé.
function CropForm({ src, file, crop: initial, fixed, layout: initialLayout = 'wide', name, saveLabel, onSave, onCancel, onBroken }: {
  src: string; file: File | null; crop: PhotoCrop; fixed?: ShapeInfo[]; layout?: ImageLayout; name: string; saveLabel: string
  onSave: (c: PhotoCrop, layout?: ImageLayout) => Promise<void>; onCancel: () => void; onBroken: () => void
}) {
  const [crop, setCrop] = useState(initial)
  const [layout, setLayout] = useState(initialLayout)
  const shapes = fixed ?? [PAGE[layout], CARD]
  const [tab, setTab] = useState(0)
  const info = shapes[tab]
  const [ratio, setRatio] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const focus = cropOf(crop, info.shape)
  const setFocus = (f: ImageFocus) => setCrop({ ...crop, [info.shape]: f })
  const zoomTo = (z: number) => {
    const f = cropFrame(focus, info.shape, ratio)
    setFocus(placeCrop(info.shape, ratio, f.cx, f.cy, z))
  }

  function loaded(r: number) {
    setRatio(r)
    if (fixed || !file) return
    // imagem nova do mundo: o formato dela já sugere o da página
    setLayout(r > 1 ? 'wide' : 'tall')
    if (r <= 1) setCrop((c) => ({ ...c, card: FACE }))
  }

  async function save() {
    setBusy(true)
    setError('')
    try {
      // grava todos os formatos, mesmo os que ficaram no padrão
      await onSave({ ...crop, ...Object.fromEntries(shapes.map((x) => [x.shape, cropOf(crop, x.shape)])) }, fixed ? undefined : layout)
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <>
      {!fixed && (
        <div className="crop-layouts" role="group" aria-label="Como aparece na página">
          {LAYOUTS.map(({ id, name: label, text, Icon }) => (
            <button key={id} type="button" aria-pressed={id === layout} className={`option-card ${id === layout ? 'active' : ''}`} onClick={() => { setLayout(id); setTab(0) }}>
              <Icon size={22} aria-hidden /><span><strong>{label}</strong><small className="muted">{text}</small></span>
            </button>
          ))}
        </div>
      )}
      {shapes.length > 1 && (
        <div className="chips crop-shapes" role="group" aria-label={fixed ? 'Formato' : 'Recorte'}>
          {shapes.map((x, i) => (
            <button key={x.shape} type="button" aria-pressed={x === info} className={x === info ? 'active' : ''} onClick={() => setTab(i)}>{x.label}</button>
          ))}
        </div>
      )}
      <p className="muted crop-where">{info.where} Arraste a moldura até o que deve aparecer.</p>
      <div className={`crop-body ${fixed ? '' : 'world'}`}>
        <div className="crop-main">
          <CropStage src={src} info={info} focus={focus} ratio={ratio} onRatio={loaded} onFocus={setFocus} onZoom={zoomTo} onBroken={onBroken} />
          <label className="field crop-zoom">
            <span>Zoom: {focus.zoom}%</span>
            <input type="range" min={100} max={MAX_ZOOM} step={5} value={focus.zoom} disabled={!ratio} onChange={(e) => zoomTo(Number(e.target.value))} />
          </label>
        </div>
        <div className="crop-previews" aria-hidden>
          {shapes.map((x) => (
            <Preview key={x.shape} label={x.label} current={x === info && shapes.length > 1}>
              <span className={`crop-preview shape-${x.shape} ${x.round ? 'round' : ''}`}>
                <FocusImage src={src} focus={cropOf(crop, x.shape)} />
                {(fixed ? x.shape === 'tall' : x.shape !== 'tall') && <><span className="hero-tile-shade" /><strong>{name || 'Sem nome'}</strong></>}
              </span>
            </Preview>
          ))}
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions">
        <button type="button" className="ghost" onClick={onCancel}>Cancelar</button>
        <button type="button" className="primary" disabled={busy || !ratio} onClick={save}>{busy ? 'Salvando…' : saveLabel}</button>
      </div>
    </>
  )
}

const LAYOUTS = [
  { id: 'wide', name: 'Deitado', text: 'Banner no alto da página', Icon: RectangleHorizontal },
  { id: 'tall', name: 'Em pé', text: 'Retrato ao lado do texto', Icon: RectangleVertical },
] as const

function Preview({ label, current, children }: { label: string; current: boolean; children: ReactNode }) {
  return <div className={current ? 'current' : ''}><span className="label">{label}</span>{children}</div>
}

// A imagem inteira com a moldura marcada: arrastar move, os cantos e a roda do mouse dão zoom.
function CropStage({ src, info, focus, ratio, onRatio, onFocus, onZoom, onBroken }: {
  src: string; info: ShapeInfo; focus: ImageFocus; ratio: number
  onRatio: (r: number) => void; onFocus: (f: ImageFocus) => void; onZoom: (z: number) => void; onBroken: () => void
}) {
  const stage = useRef<HTMLDivElement>(null)
  const drag = useRef<{ corner: boolean; dx: number; dy: number } | null>(null)
  const f = cropFrame(focus, info.shape, ratio || 1)

  // não passivo: senão a roda rolaria a janela junto com o zoom
  useEffect(() => {
    const el = stage.current
    if (!el || !ratio) return
    const wheel = (e: WheelEvent) => { e.preventDefault(); onZoom(focus.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)) }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  })

  function at(e: PointerEvent) {
    const r = stage.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }
  }
  function down(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return
    const p = at(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { corner: !!(e.target as Element).closest('i'), dx: p.x - f.cx, dy: p.y - f.cy }
  }
  function move(e: PointerEvent) {
    const d = drag.current
    if (!d) return
    const p = at(e)
    if (!d.corner) return onFocus(placeCrop(info.shape, ratio, p.x - d.dx, p.y - d.dy, focus.zoom))
    // canto: a moldura cresce ou encolhe em volta do centro
    const half = Math.max(Math.abs(p.x - f.cx), Math.abs(p.y - f.cy) * (f.w / f.h), 0.01)
    onZoom(focus.zoom * (f.w / (half * 2)))
  }
  function keys(e: KeyboardEvent) {
    const s = e.shiftKey ? 0.1 : 0.02
    const d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]
    if (!d && e.key !== '+' && e.key !== '-') return
    e.preventDefault()
    if (d) onFocus(placeCrop(info.shape, ratio, f.cx + d[0], f.cy + d[1], focus.zoom))
    else onZoom(focus.zoom + (e.key === '+' ? 10 : -10))
  }

  return (
    <div ref={stage} className="crop-stage">
      <img src={src} alt="Imagem inteira" draggable={false} onError={onBroken}
        onLoad={(e) => onRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight || 1)} />
      {ratio > 0 && (
        <button type="button" className={`crop-frame ${info.round ? 'round' : ''}`}
          style={{ left: `${f.left * 100}%`, top: `${f.top * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%` }}
          aria-label={`Moldura (${info.label}). Setas movem; mais e menos mudam o zoom.`}
          onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }} onKeyDown={keys}>
          <i /><i /><i /><i />
        </button>
      )}
    </div>
  )
}

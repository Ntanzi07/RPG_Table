import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useMapActions, useMaps } from '../../../api/hooks'
import type { MapKind } from '../../../api/types'
import { ErrorBox, Field, Loading, Page } from '../../../components/common'

// /mestre/mapas — enviar, listar, escolher o da mesa, apagar.
export function MapsPage() {
  const { data, isLoading, error } = useMaps()
  const actions = useMapActions()

  return (
    <Page title="Mapas">
      <UploadForm />
      {isLoading && <Loading />}
      <ErrorBox error={error ?? actions.setActive.error ?? actions.remove.error} />
      {data && data.length === 0 && <p className="muted">Nenhum mapa ainda. Envie a imagem do primeiro (ex.: Nysara Hell).</p>}
      <div className="grid">
        {data?.map((m) => (
          <div key={m.id} className={`card map-card ${m.active ? 'active-map' : ''}`}>
            {m.kind === 'scene'
              ? <img src={m.imageUrl} alt={m.name} />
              : <Link to={`/mestre/mapas/${m.id}`}><img src={m.imageUrl} alt={m.name} /></Link>}
            <strong>{m.name}</strong> {m.active && <span className="badge">na mesa</span>}
            <span className="badge">{m.kind === 'scene' ? 'imagem do lugar' : 'mapa de mesa'}</span>
            <small className="muted"> {m.width}×{m.height}px</small>
            <div className="actions">
              {m.kind === 'battle' && <Link to={`/mestre/mapas/${m.id}`} className="button">Abrir</Link>}
              {m.active
                ? <button onClick={() => actions.setActive.mutate(null)}>Tirar da mesa</button>
                : <button onClick={() => actions.setActive.mutate(m.id)}>Mostrar na mesa</button>}
              <button className="danger" onClick={() => confirm(`Apagar o mapa "${m.name}"?`) && actions.remove.mutate(m.id)}>Apagar</button>
            </div>
          </div>
        ))}
      </div>
    </Page>
  )
}

function UploadForm() {
  const { create } = useMapActions()
  const [name, setName] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [kind, setKind] = useState<MapKind>('battle')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!file) return
    // O servidor lê as dimensões do arquivo; estas só valem se ele não conseguir (WEBP).
    const dims = await imageSize(file)
    const fd = new FormData()
    fd.append('name', name || file.name.replace(/\.[^.]+$/, ''))
    fd.append('image', file)
    fd.append('kind', kind)
    fd.append('width', String(dims.w))
    fd.append('height', String(dims.h))
    create.mutate(fd, { onSuccess: () => { setName(''); setFile(null) } })
  }

  return (
    <form className="card row" onSubmit={onSubmit}>
      <Field label="Nome do mapa"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="A Fenda" /></Field>
      <Field label="Tipo" hint={kind === 'battle' ? 'grid, tokens e névoa: para combate' : 'fundo de roleplay: a mesa mostra a imagem inteira'}>
        <select value={kind} onChange={(e) => setKind(e.target.value as MapKind)}>
          <option value="battle">Mapa de mesa (batalha)</option>
          <option value="scene">Imagem do lugar</option>
        </select>
      </Field>
      <Field label="Imagem (até 25 MB)"><input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Field>
      <div className="actions"><button disabled={!file || create.isPending}>{create.isPending ? 'Enviando…' : 'Enviar mapa'}</button></div>
      <ErrorBox error={create.error} />
    </form>
  )
}

function imageSize(file: File): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { resolve({ w: img.naturalWidth, h: img.naturalHeight }); URL.revokeObjectURL(url) }
    img.onerror = () => resolve({ w: 0, h: 0 })
    img.src = url
  })
}

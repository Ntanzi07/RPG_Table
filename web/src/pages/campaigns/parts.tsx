import { ChevronDown, ChevronUp, Eye, EyeOff, Lock, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { useWorldActions } from '../../api/hooks'
import type { PhotoCrop, WorldItem } from '../../api/types'
import { FocusImage } from '../../components/FocusImage'
import { cropOf } from '../../lib/crop'
import { entryPath, kindInfo, newEntryPath } from '../world/kinds'

// Peças das telas de campanha (ADR 0029): banner de entrada, menções e linha do tempo.

// Banner: a imagem da entrada de fundo, com o nome sobre um degradê (mesmo
// estilo do cartão de herói). Sem imagem, o ícone do tipo bem apagado.
export function WorldBanner({ e, cid, size = 'md', extra }: {
  e: WorldItem; cid: string; size?: 'lg' | 'md' | 'sm'; extra?: ReactNode
}) {
  return (
    <Link to={entryPath(cid, e.slug)} className={`world-banner ${size} ${e.imageUrl ? '' : 'no-image'} ${e.revealed ? '' : 'secret'}`}>
      <BannerFace e={e} size={size} extra={extra} />
    </Link>
  )
}

// O conteúdo do banner, sem o link (o editor de imagem usa como prévia).
export function BannerFace({ e, size, extra }: {
  e: Pick<WorldItem, 'kind' | 'title' | 'summary' | 'imageUrl' | 'layout' | 'crop' | 'revealed'>; size: 'lg' | 'md' | 'sm'; extra?: ReactNode
}) {
  const { Icon, label } = kindInfo(e.kind)
  return (
    <>
      {e.imageUrl ? <FocusImage src={e.imageUrl} focus={cropOf(e.crop, size === 'lg' && e.layout === 'wide' ? 'wide' : 'card')} /> : <Icon className="world-banner-icon" aria-hidden />}
      <span className="world-banner-shade" aria-hidden />
      <span className="world-banner-info">
        <span className="label">
          {label}
          {!e.revealed && <span className="secret-tag"><Lock aria-hidden />secreta</span>}
        </span>
        <strong>{e.title}</strong>
        {size !== 'sm' && e.summary && <span className="world-banner-summary">{e.summary}</span>}
        {extra}
      </span>
    </>
  )
}

// Retrato da página (ADR 0047). Sem recorte salvo (entradas antigas), a imagem inteira.
export function EntryPortrait({ src, crop, alt }: { src: string; crop: PhotoCrop; alt: string }) {
  if (!crop.tall) return <img className="entry-portrait" src={src} alt={alt} />
  return <div className="entry-portrait cropped"><FocusImage src={src} focus={crop.tall} alt={alt} /></div>
}

// "Quem e onde": as entradas citadas no texto com [[...]], como chips.
// O servidor só manda os links que quem lê pode ver.
export function Mentions({ e, bySlug, cid }: { e: WorldItem; bySlug: Map<string, WorldItem>; cid: string }) {
  const refs = (e.links ?? []).map((s) => bySlug.get(s)).filter((x): x is WorldItem => !!x)
  if (!refs.length) return null
  return (
    <ul className="mentions" aria-label="Citados">
      {refs.map((r) => {
        const { Icon } = kindInfo(r.kind)
        return <li key={r.slug}><Link to={entryPath(cid, r.slug)}><Icon aria-hidden />{r.title}</Link></li>
      })}
    </ul>
  )
}

// Controles do mestre num item da linha do tempo: revelar e mudar a ordem.
export function MasterControls({ e, cid, first, last }: { e: WorldItem; cid: string; first: boolean; last: boolean }) {
  const { reveal, move } = useWorldActions(cid)
  const busy = reveal.isPending || move.isPending
  return (
    <span className="master-controls">
      <button type="button" className="ghost icon" disabled={busy} aria-pressed={e.revealed}
        title={e.revealed ? 'Revelada aos jogadores — clique para esconder' : 'Secreta — clique para revelar'}
        aria-label={e.revealed ? `Esconder ${e.title} dos jogadores` : `Revelar ${e.title} aos jogadores`}
        onClick={() => reveal.mutate({ slug: e.slug, revealed: !e.revealed })}>
        {e.revealed ? <Eye size={16} aria-hidden /> : <EyeOff size={16} aria-hidden />}
      </button>
      <button type="button" className="ghost icon" disabled={busy || first} aria-label={`Subir ${e.title}`} title="Mais cedo na linha do tempo"
        onClick={() => move.mutate({ slug: e.slug, dir: -1 })}><ChevronUp size={16} aria-hidden /></button>
      <button type="button" className="ghost icon" disabled={busy || last} aria-label={`Descer ${e.title}`} title="Mais tarde na linha do tempo"
        onClick={() => move.mutate({ slug: e.slug, dir: 1 })}><ChevronDown size={16} aria-hidden /></button>
    </span>
  )
}

// Linha do tempo: capítulos (lore) com os eventos dentro, em ordem.
// `chapters` vazio + `loose` = só uma lista de eventos.
export function Timeline({ items, cid, master, bySlug, nested }: {
  items: WorldItem[]; cid: string; master: boolean; bySlug: Map<string, WorldItem>
  nested?: (e: WorldItem) => WorldItem[]
}) {
  return (
    <ol className="timeline">
      {items.map((e, i) => {
        const inner = nested?.(e) ?? []
        return (
          <li key={e.id} className={`timeline-node ${e.kind} ${e.revealed ? '' : 'secret'}`}>
            <span className="timeline-dot" aria-hidden />
            <div className="timeline-body">
              <div className="timeline-head">
                {e.period && <span className="label">{e.period}</span>}
                {!e.revealed && <span className="secret-tag"><Lock aria-hidden />secreta</span>}
                {master && <MasterControls e={e} cid={cid} first={i === 0} last={i === items.length - 1} />}
              </div>
              <h3><Link to={entryPath(cid, e.slug)}>{e.title}</Link></h3>
              {e.summary && <p>{e.summary}</p>}
              <Mentions e={e} bySlug={bySlug} cid={cid} />
              {nested && (inner.length > 0 || master) && (
                <div className="timeline-inner">
                  {inner.length > 0 && <Timeline items={inner} cid={cid} master={master} bySlug={bySlug} />}
                  {master && (
                    <Link className="button ghost small" to={newEntryPath(cid, 'event', e.id)}>
                      <Plus size={15} aria-hidden />Evento neste capítulo
                    </Link>
                  )}
                </div>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

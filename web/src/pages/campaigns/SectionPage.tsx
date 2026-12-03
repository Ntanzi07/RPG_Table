import { Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'

import type { WorldItem, WorldKind } from '../../api/types'
import { Page } from '../../components/common'
import { normalize } from '../../lib/slug'
import { byPosition, campaignPath, entryPath, indexBySlug, kindBySection, newEntryPath } from '../world/kinds'
import { useCampaignCtx } from './ctx'
import { Timeline, WorldBanner } from './parts'

// /campanhas/:cid/:secao — uma seção do mundo da campanha (ADR 0029).
//   lugares      → banners, com os lugares de dentro logo abaixo de cada um
//   facções/personagens → grade de banners
//   eventos      → linha do tempo, agrupada pelo capítulo da lore
//   lore         → linha do tempo dos capítulos, com os eventos dentro
export function SectionPage() {
  const { secao = '' } = useParams()
  const { campaign, world, master } = useCampaignCtx()
  const info = kindBySection(secao)
  const [q, setQ] = useState('')
  if (!info) return <Navigate to={campaignPath(campaign.id)} replace />

  const cid = campaign.id
  const own = world.filter((e) => e.kind === info.kind)
  const needle = normalize(q.trim())
  const filtered = needle ? own.filter((e) => normalize(`${e.title} ${e.summary}`).includes(needle)) : null

  return (
    <Page title={info.plural} back={{ to: campaignPath(cid), label: campaign.name }} actions={master && (
      <Link className="button primary" to={newEntryPath(cid, info.kind)}>
        <Plus size={18} aria-hidden />{NEW_LABEL[info.kind]}
      </Link>
    )}>
      {own.length > 6 && (
        <div className="search-box">
          <Search size={18} aria-hidden />
          <input className="search" type="search" aria-label={`Buscar em ${info.plural}`} placeholder={`Buscar em ${info.plural.toLowerCase()}…`}
            value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      )}
      {own.length === 0 && <p className="muted">{master ? EMPTY_MASTER[info.kind] : 'O mestre ainda não revelou nada aqui. Explore o mundo para descobrir!'}</p>}
      {filtered ? (
        filtered.length ? <div className="world-grid">{filtered.map((e) => <WorldBanner key={e.id} e={e} cid={cid} />)}</div>
          : <p className="muted">Nada encontrado.</p>
      ) : (
        <>
          {info.kind === 'place' && <Places places={own} cid={cid} />}
          {(info.kind === 'faction' || info.kind === 'npc') && (
            <div className="world-grid">{[...own].sort((a, b) => a.title.localeCompare(b.title)).map((e) => <WorldBanner key={e.id} e={e} cid={cid} />)}</div>
          )}
          {info.kind === 'event' && <Events world={world} cid={cid} master={master} />}
          {info.kind === 'lore' && <Lore world={world} cid={cid} master={master} />}
        </>
      )}
    </Page>
  )
}

const NEW_LABEL: Record<WorldKind, string> = {
  place: 'Novo lugar', faction: 'Nova facção', npc: 'Novo personagem', event: 'Novo evento', lore: 'Novo capítulo',
}
const EMPTY_MASTER: Record<WorldKind, string> = {
  place: 'Nenhum lugar ainda. Comece pelo maior (o mundo, um reino) e coloque os outros "dentro" dele.',
  faction: 'Nenhuma facção ainda.',
  npc: 'Nenhum personagem ainda.',
  event: 'Nenhum evento ainda. Eventos ficam dentro dos capítulos da lore.',
  lore: 'Nenhum capítulo ainda. A lore é a história da campanha, em capítulos, com os eventos dentro.',
}

// Lugares: os de cima (sem "dentro de" visível) em banner grande; os de dentro
// em banners menores logo abaixo. Os de terceiro nível aparecem na página do lugar.
function Places({ places, cid }: { places: WorldItem[]; cid: string }) {
  const ids = new Set(places.map((p) => p.id))
  const kids = (id: string) => places.filter((p) => p.parentId === id).sort((a, b) => a.title.localeCompare(b.title))
  const roots = places.filter((p) => !p.parentId || !ids.has(p.parentId)).sort((a, b) => a.title.localeCompare(b.title))
  return (
    <div className="place-tree">
      {roots.map((r) => {
        const inner = kids(r.id)
        return (
          <section key={r.id} className="place-group">
            <WorldBanner e={r} cid={cid} size="lg" />
            {inner.length > 0 && (
              <div className="place-children" aria-label={`Dentro de ${r.title}`}>
                {inner.map((c) => {
                  const deeper = kids(c.id).length
                  return <WorldBanner key={c.id} e={c} cid={cid} size="sm"
                    extra={deeper > 0 && <small className="muted">{deeper} {deeper === 1 ? 'lugar' : 'lugares'} dentro</small>} />
                })}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}

// Eventos: agrupados pelo capítulo da lore em que estão, na ordem da história.
function Events({ world, cid, master }: { world: WorldItem[]; cid: string; master: boolean }) {
  const bySlug = indexBySlug(world)
  const events = world.filter((e) => e.kind === 'event').sort(byPosition)
  const chapters = world.filter((e) => e.kind === 'lore').sort(byPosition)
  const chapterIds = new Set(chapters.map((c) => c.id))
  const loose = events.filter((e) => !e.parentId || !chapterIds.has(e.parentId))
  return (
    <div className="timeline-groups">
      {chapters.map((c) => {
        const inner = events.filter((e) => e.parentId === c.id)
        if (!inner.length) return null
        return (
          <section key={c.id}>
            <h2 className="timeline-group-title"><span className="label">{c.period || 'Capítulo'}</span><Link to={entryPath(cid, c.slug)}>{c.title}</Link></h2>
            <Timeline items={inner} cid={cid} master={master} bySlug={bySlug} />
          </section>
        )
      })}
      {loose.length > 0 && (
        <section>
          <h2 className="timeline-group-title"><span className="label">Sem capítulo</span>Fora da lore</h2>
          <Timeline items={loose} cid={cid} master={master} bySlug={bySlug} />
        </section>
      )}
    </div>
  )
}

// Lore: a história contada em capítulos, com os eventos de cada um dentro.
function Lore({ world, cid, master }: { world: WorldItem[]; cid: string; master: boolean }) {
  const bySlug = indexBySlug(world)
  const chapters = world.filter((e) => e.kind === 'lore').sort(byPosition)
  const events = world.filter((e) => e.kind === 'event').sort(byPosition)
  return (
    <Timeline items={chapters} cid={cid} master={master} bySlug={bySlug}
      nested={(c) => events.filter((e) => e.parentId === c.id)} />
  )
}

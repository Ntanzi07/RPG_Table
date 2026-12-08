import { Eye, EyeOff, MapPin, ScrollText, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { GiSpikedDragonHead } from 'react-icons/gi'
import { useCompendiumSearch, type useTokenActions } from '../../../api/hooks'
import type { Token, TokenSeed } from '../../../api/types'
import { ErrorBox, Field, Loading } from '../../../components/common'
import { formatCR } from '../../../lib/compendiumFilters'

// Aba "Criaturas": buscar monstro no compêndio da campanha e pôr no mapa, marcadores
// (baú, armadilha) e a lista do que já está no mapa.
type Props = {
  tokens: Token[]
  selectedId: string | null
  actions: ReturnType<typeof useTokenActions>
  onPlace: (label: string, seed: TokenSeed) => void
  onFocus: (t: Token) => void
  onSheet: (slug: string) => void // abre a ficha do monstro sem sair da tela
}

export function CreaturesPanel({ tokens, selectedId, actions, onPlace, onFocus, onSheet }: Props) {
  const [q, setQ] = useState('')
  const [marker, setMarker] = useState('')
  const term = q.trim()
  const { data, isLoading, error } = useCompendiumSearch({ kind: 'monsters', q: term, limit: 12 })
  const placed = tokens.filter((t) => t.kind !== 'character')

  return (
    <>
      <section className="panel-section">
        <Field label="Pôr um monstro">
          <span className="search-box compact">
            <Search size={16} aria-hidden />
            <input type="search" className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="goblin, wolf, dragon…" />
          </span>
        </Field>
        {term === '' && <p className="muted small-note">Busca nos pacotes ligados nesta campanha. Os nomes estão em inglês.</p>}
        {term !== '' && isLoading && <Loading />}
        <ErrorBox error={error} />
        {term !== '' && data?.items.length === 0 && <p className="muted">Nenhum monstro com “{term}”.</p>}
        {term !== '' && (
          <ul className="creature-list">
            {data?.items.map((e) => (
              <li key={e.id}>
                <span className="creature-name"><strong>{e.name}</strong>
                  <small className="muted">{String(e.meta.size ?? '')} · ND {e.meta.cr == null ? '?' : formatCR(String(e.meta.cr))}</small></span>
                <button type="button" className="ghost icon" aria-label={`Ficha de ${e.name}`} title="Ver a ficha" onClick={() => onSheet(e.slug)}><ScrollText size={16} aria-hidden /></button>
                <button type="button" className="small-btn" aria-label={`Pôr ${e.name} no mapa`}
                  onClick={() => onPlace(e.name, { kind: 'monster', monsterSlug: e.slug, monsterSource: e.source })}>Pôr</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form className="panel-section marker-form" onSubmit={(e) => {
        e.preventDefault()
        if (!marker.trim()) return
        onPlace(marker.trim(), { kind: 'marker', label: marker.trim() })
        setMarker('')
      }}>
        <Field label="Pôr um marcador"><input value={marker} maxLength={60} onChange={(e) => setMarker(e.target.value)} placeholder="baú, armadilha, porta…" /></Field>
        <button type="submit" className="ghost" disabled={!marker.trim()}>Pôr</button>
      </form>

      <section className="panel-section">
        <h3 className="label">No mapa · {placed.length}</h3>
        {placed.length === 0 && <p className="muted">Nenhuma criatura nem marcador ainda.</p>}
        <ul className="creature-list">
          {placed.map((t) => (
            <li key={t.id} className={t.id === selectedId ? 'active' : ''}>
              <button type="button" className="creature-pick" aria-pressed={t.id === selectedId} onClick={() => onFocus(t)}>
                {t.kind === 'monster' ? <GiSpikedDragonHead size={18} aria-hidden /> : <MapPin size={16} aria-hidden />}
                <span>{t.label}</span>{t.hidden && <small className="muted">oculto</small>}
              </button>
              <button type="button" className="ghost icon" aria-label={t.hidden ? `Mostrar ${t.label} na mesa` : `Ocultar ${t.label}`}
                title={t.hidden ? 'Mostrar na mesa' : 'Ocultar da mesa'} onClick={() => actions.update.mutate({ id: t.id, patch: { hidden: !t.hidden } })}>
                {t.hidden ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
              </button>
              <button type="button" className="ghost icon" aria-label={`Tirar ${t.label} do mapa`} title="Tirar do mapa" onClick={() => actions.remove.mutate(t.id)}>
                <Trash2 size={16} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

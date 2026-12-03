import { useState } from 'react'
import { Link } from 'react-router'

import { useCharacters, useCompendiumSearch, useTokenActions } from '../../../api/hooks'
import type { Cell, Token } from '../../../api/types'
import { ErrorBox, Field } from '../../../components/common'

// Painel de tokens do controle do mapa (ADR 0020): colocar personagens,
// monstros do compêndio e marcadores; editar/ocultar/remover o selecionado.
// Novos tokens nascem no centro da visão atual do mestre (`place`).

type Props = {
  mapId: string
  tokens: Token[]
  selected: Token | null
  onSelect: (id: string | null) => void
  place: Cell
  limit: boolean // arraste para no deslocamento
  onLimit: (v: boolean) => void
}

export function TokenPanel({ mapId, tokens, selected, onSelect, place, limit, onLimit }: Props) {
  const actions = useTokenActions(mapId)
  const [hidden, setHidden] = useState(false)
  const busy = actions.create.isPending

  return (
    <fieldset>
      <legend>Tokens ({tokens.length})</legend>
      {selected
        ? <Selected key={selected.id} t={selected} actions={actions} onClose={() => onSelect(null)} />
        : <p className="muted">Clique num token para editar. Arraste para mover — a régua mostra a distância.</p>}
      {/* No toque não há Alt: esta caixa é o jeito de mover livre. */}
      <label className="inline" title="segure Alt durante o arraste para mover livre só daquela vez">
        <input type="checkbox" checked={limit} onChange={(e) => onLimit(e.target.checked)} />
        🧲 parar no deslocamento <small className="muted">(Alt = livre)</small>
      </label>

      <details open={tokens.length === 0}>
        <summary>➕ Colocar no mapa</summary>
        <label className="inline">
          <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
          👁 entra oculto (a mesa não vê)
        </label>
        <AddCharacter disabled={busy} onAdd={(characterId) => actions.create.mutate({ kind: 'character', characterId, ...place, hidden })}
          placed={new Set(tokens.filter((t) => t.characterId).map((t) => t.characterId!))} />
        <AddMonster disabled={busy} onAdd={(monsterSlug, monsterSource) => actions.create.mutate({ kind: 'monster', monsterSlug, monsterSource, ...place, hidden })} />
        <AddMarker disabled={busy} onAdd={(label) => actions.create.mutate({ kind: 'marker', label, ...place, hidden })} />
        <ErrorBox error={actions.create.error} />
      </details>

      {tokens.length > 0 && (
        <ul className="token-list">
          {tokens.map((t) => (
            <li key={t.id}>
              <button type="button" className={`link ${selected?.id === t.id ? 'active' : ''}`} onClick={() => onSelect(t.id)}>
                {ICON[t.kind]} {t.label}
              </button>
              {t.hidden && <small className="muted"> (oculto)</small>}
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  )
}

const ICON: Record<Token['kind'], string> = { character: '🧝', monster: '👹', marker: '📍' }

function Selected({ t, actions, onClose }: { t: Token; actions: ReturnType<typeof useTokenActions>; onClose: () => void }) {
  const [label, setLabel] = useState(t.label)
  const patch = (p: Parameters<typeof actions.update.mutate>[0]['patch']) => actions.update.mutate({ id: t.id, patch: p })
  return (
    <div className="token-selected">
      <p><strong>{ICON[t.kind]} {t.label}</strong> <small className="muted">quadrado {t.col},{t.row}
        {' · '}{t.speed ? `desloc. ${t.speed} pés` : 'sem deslocamento (livre)'}</small></p>
      {t.kind !== 'character' && (
        <div className="row compact">
          <Field label="Nome"><input value={label} onChange={(e) => setLabel(e.target.value)} /></Field>
          <button disabled={label === t.label || !label.trim()} onClick={() => patch({ label })}>Renomear</button>
        </div>
      )}
      <Field label={`Tamanho: ${t.size} quadrado${t.size > 1 ? 's' : ''}`} hint="1 Médio · 2 Grande · 3 Enorme · 4 Colossal">
        <input type="range" min={1} max={4} value={t.size} onChange={(e) => patch({ size: Number(e.target.value) })} />
      </Field>
      <label className="inline">
        <input type="checkbox" checked={t.hidden} onChange={(e) => patch({ hidden: e.target.checked })} />
        👁 oculto (só o mestre vê)
      </label>
      <div className="row compact">
        {t.kind === 'character' && <Link className="button" to={`/fichas/${t.characterId}`}>Ver ficha</Link>}
        {t.kind === 'monster' && <Link className="button" to={`/compendio/monsters/${t.monsterSlug}`}>Ver no compêndio</Link>}
        <button className="danger" onClick={() => { actions.remove.mutate(t.id); onClose() }}>Remover</button>
        <button onClick={onClose}>Fechar</button>
      </div>
      <ErrorBox error={actions.update.error ?? actions.remove.error} />
    </div>
  )
}

function AddCharacter({ onAdd, disabled, placed }: { onAdd: (id: string) => void; disabled: boolean; placed: Set<string> }) {
  const { data } = useCharacters()
  const [id, setId] = useState('')
  const free = (data ?? []).filter((c) => !placed.has(c.id))
  return (
    <div className="row compact">
      <Field label="Personagem">
        <select value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">— escolha —</option>
          {free.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.ownerName})</option>)}
        </select>
      </Field>
      <button disabled={!id || disabled} onClick={() => { onAdd(id); setId('') }}>Colocar</button>
    </div>
  )
}

function AddMonster({ onAdd, disabled }: { onAdd: (slug: string, source: string) => void; disabled: boolean }) {
  const [q, setQ] = useState('')
  const { data } = useCompendiumSearch({ kind: 'monsters', q, limit: 8 })
  return (
    <div>
      <Field label="Monstro" hint="busca no compêndio; o tamanho vem da ficha do monstro">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="goblin, lobo, dragão…" />
      </Field>
      {q.trim() && (
        <ul className="pick-list">
          {data?.items.map((e) => (
            <li key={e.id}>
              <button type="button" disabled={disabled} onClick={() => onAdd(e.slug, e.source)}>+ {e.name}</button>
              <small className="muted"> {String(e.meta.size ?? '')} · ND {String(e.meta.cr ?? '?')}</small>
            </li>
          ))}
          {data?.items.length === 0 && <li className="muted">nada encontrado</li>}
        </ul>
      )}
    </div>
  )
}

function AddMarker({ onAdd, disabled }: { onAdd: (label: string) => void; disabled: boolean }) {
  const [label, setLabel] = useState('')
  return (
    <div className="row compact">
      <Field label="Marcador"><input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="baú, armadilha, porta…" /></Field>
      <button disabled={!label.trim() || disabled} onClick={() => { onAdd(label.trim()); setLabel('') }}>Colocar</button>
    </div>
  )
}

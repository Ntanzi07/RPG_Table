import { ArrowRight, Check, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { useCampaignActions, useCampaigns, useMe } from '../../api/hooks'
import type { Campaign } from '../../api/types'
import { ErrorBox, Field, Loading, Page } from '../../components/common'
import { campaignPath } from '../world/kinds'

// /campanhas (ADR 0028/0029): todas as campanhas. Clicar abre a campanha, com
// o mundo dela separado por seção. O mestre cria, edita, apaga e escolhe a
// ATIVA — a que a mesa, os mapas e a tela de jogo usam agora.
export function CampaignListPage() {
  const { data: me } = useMe()
  const master = !!me?.isMaster
  const { data, isLoading, error } = useCampaigns()
  const act = useCampaignActions()
  const [creating, setCreating] = useState(false)
  const busyError = act.create.error ?? act.update.error ?? act.remove.error ?? act.activate.error

  return (
    <Page title="Campanhas" actions={master && !creating && (
      <button type="button" className="primary" onClick={() => setCreating(true)}><Plus size={18} aria-hidden />Nova campanha</button>
    )}>
      <p className="muted">
        Cada campanha tem o próprio mundo (lugares, facções, personagens, eventos e lore), os próprios mapas e os heróis que jogam nela.
        {master && <> A <strong>ativa</strong> é a que a mesa e a tela de jogo usam agora.</>}
      </p>
      {isLoading && <Loading />}
      <ErrorBox error={error ?? busyError} />
      {creating && (
        <CampaignForm submit="Criar campanha" busy={act.create.isPending} onCancel={() => setCreating(false)}
          onSubmit={(c) => act.create.mutate(c, { onSuccess: () => setCreating(false) })} />
      )}
      <div className="campaign-list">
        {data?.map((c) => <CampaignRow key={c.id} c={c} master={master} />)}
      </div>
    </Page>
  )
}

function CampaignRow({ c, master }: { c: Campaign; master: boolean }) {
  const act = useCampaignActions()
  const [editing, setEditing] = useState(false)
  const empty = c.worldEntries === 0 && c.maps === 0

  if (editing) {
    return (
      <CampaignForm initial={c} submit="Salvar" busy={act.update.isPending} onCancel={() => setEditing(false)}
        onSubmit={(v) => act.update.mutate({ id: c.id, ...v }, { onSuccess: () => setEditing(false) })} />
    )
  }
  return (
    <article className={`card campaign-card ${c.active ? 'is-active' : ''}`}>
      <div className="campaign-head">
        <h2><Link to={campaignPath(c.id)}>{c.name}</Link></h2>
        {c.active && <span className="badge"><Check size={11} aria-hidden />ativa</span>}
      </div>
      {c.summary && <p className="muted">{c.summary}</p>}
      <dl className="spec campaign-counts">
        <div><dt className="label">Heróis</dt><dd><strong>{c.heroes}</strong></dd></div>
        <div><dt className="label">Mundo</dt><dd><strong>{c.worldEntries}</strong></dd></div>
        <div><dt className="label">Mapas</dt><dd><strong>{c.maps}</strong></dd></div>
      </dl>
      <div className="actions">
        <Link className="button primary" to={campaignPath(c.id)}>Abrir<ArrowRight size={16} aria-hidden /></Link>
        {master && !c.active && (
          <button type="button" disabled={act.activate.isPending}
            onClick={() => confirm(`Tornar "${c.name}" a campanha ativa? A mesa, os mapas e a tela de jogo passam a ser os dela.`) && act.activate.mutate(c.id)}>
            Tornar ativa
          </button>
        )}
        {master && <button type="button" className="ghost" onClick={() => setEditing(true)}><Pencil size={15} aria-hidden />Editar</button>}
        {master && !c.active && (
          <button type="button" className="ghost danger" disabled={!empty || act.remove.isPending}
            title={empty ? 'Apagar campanha (as fichas ficam fora de campanha)' : 'Só dá para apagar campanha sem mundo e sem mapas'}
            onClick={() => confirm(`Apagar a campanha "${c.name}"? Os heróis dela ficam fora de campanha.`) && act.remove.mutate(c.id)}>
            <Trash2 size={15} aria-hidden />Apagar
          </button>
        )}
      </div>
    </article>
  )
}

export function CampaignForm({ initial, submit, busy, onSubmit, onCancel }: {
  initial?: Campaign; submit: string; busy: boolean
  onSubmit: (c: { name: string; summary: string }) => void; onCancel: () => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [summary, setSummary] = useState(initial?.summary ?? '')
  const send = (e: FormEvent) => { e.preventDefault(); onSubmit({ name, summary }) }
  return (
    <form className="card campaign-card" onSubmit={send}>
      <Field label="Nome da campanha">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required autoFocus />
      </Field>
      <Field label="Resumo (opcional)">
        <textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={2000} />
      </Field>
      <div className="actions">
        <button type="submit" disabled={busy || !name.trim()}>{submit}</button>
        <button type="button" className="ghost" onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  )
}

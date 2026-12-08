import { Check, Crown, Pencil, Plus, Trash2, UserRound } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'

import { useCampaignActions, useCampaigns, useEnterCampaign, useMe } from '../../api/hooks'
import type { Campaign } from '../../api/types'
import { ErrorBox, Field, Loading, Page } from '../../components/common'
import { useCampaignId } from '../../lib/campaign'

// /campanhas (ADR 0039): a porta do site. Cada pessoa escolhe em qual das SUAS campanhas
// entrar; mesa, mapas, mundo e heróis passam a ser os dela. Quem cria uma é o mestre dela.
export function CampaignListPage() {
  const { data: me } = useMe()
  const { data, isLoading, error } = useCampaigns(true)
  const act = useCampaignActions()
  const enter = useEnterCampaign()
  const nav = useNavigate()
  const [creating, setCreating] = useState(false)
  const none = data?.length === 0

  return (
    <Page title={none ? 'Nenhuma campanha ainda' : 'Escolha a campanha'} actions={!creating && (
      <button type="button" className={none ? 'primary' : ''} onClick={() => setCreating(true)}><Plus size={18} aria-hidden />Nova campanha</button>
    )}>
      {none && (
        <p className="lead">
          Para jogar, peça ao mestre que adicione <strong>{me?.username}</strong> aos participantes: a campanha aparece aqui sozinha.
          Para mestrar, crie a sua.
        </p>
      )}
      {isLoading && <Loading />}
      <ErrorBox error={error ?? act.create.error} />
      {creating && (
        <CampaignForm submit="Criar e entrar" busy={act.create.isPending} onCancel={() => setCreating(false)}
          onSubmit={(v) => act.create.mutate(v, { onSuccess: ({ id }) => { enter(id); nav(`/campanhas/${id}`) } })} />
      )}
      <div className="campaign-list">
        {data?.map((c) => <CampaignRow key={c.id} c={c} onEnter={() => { enter(c.id); nav('/') }} />)}
      </div>
    </Page>
  )
}

function CampaignRow({ c, onEnter }: { c: Campaign; onEnter: () => void }) {
  const act = useCampaignActions()
  const here = useCampaignId() === c.id
  const [editing, setEditing] = useState(false)
  const empty = c.worldEntries === 0 && c.maps === 0

  if (editing) {
    return (
      <CampaignForm initial={c} submit="Salvar" busy={act.update.isPending} error={act.update.error ?? act.remove.error} onCancel={() => setEditing(false)}
        onSubmit={(v) => act.update.mutate({ id: c.id, ...v }, { onSuccess: () => setEditing(false) })}>
        <button type="button" className="ghost danger" disabled={!empty || act.remove.isPending}
          title={empty ? 'Apagar campanha (as fichas ficam fora de campanha)' : 'Só dá para apagar campanha sem mundo e sem mapas'}
          onClick={() => confirm(`Apagar a campanha "${c.name}"? Os heróis dela ficam fora de campanha.`) && act.remove.mutate(c.id)}>
          <Trash2 size={15} aria-hidden />Apagar
        </button>
      </CampaignForm>
    )
  }
  return (
    <article className={`card campaign-card ${here ? 'is-active' : ''}`}>
      <div className="campaign-head">
        <h2>{c.name}</h2>
        {here && <span className="badge"><Check size={11} aria-hidden />você está aqui</span>}
      </div>
      <p className="campaign-role">
        {c.master ? <><Crown size={16} aria-hidden />Você mestra</>
          : <><UserRound size={16} aria-hidden />Você joga · mestre: {c.masterName || 'ninguém'}</>}
      </p>
      {c.summary && <p className="muted">{c.summary}</p>}
      <dl className="spec campaign-counts">
        <div><dt className="label">Jogadores</dt><dd><strong>{c.players}</strong></dd></div>
        <div><dt className="label">Heróis</dt><dd><strong>{c.heroes}</strong></dd></div>
      </dl>
      <div className="actions">
        <button type="button" className="primary" aria-label={`Entrar em ${c.name}`} onClick={onEnter}>Entrar</button>
        {c.master && <button type="button" className="ghost" onClick={() => setEditing(true)}><Pencil size={15} aria-hidden />Editar</button>}
      </div>
    </article>
  )
}

export function CampaignForm({ initial, submit, busy, error, onSubmit, onCancel, children }: {
  initial?: Campaign; submit: string; busy: boolean; error?: unknown
  onSubmit: (c: { name: string; summary: string }) => void; onCancel: () => void; children?: ReactNode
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
      <ErrorBox error={error} />
      <div className="actions">
        <button type="submit" disabled={busy || !name.trim()}>{submit}</button>
        <button type="button" className="ghost" onClick={onCancel}>Cancelar</button>
        {children}
      </div>
    </form>
  )
}

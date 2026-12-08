import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useSaveSessionNotes, useSessionNotes, useStagePlaces } from '../../api/hooks'
import { ErrorBox, Field, Loading } from '../../components/common'
import { Markdown } from '../../components/Markdown'
import { useCampaignId } from '../../lib/campaign'
import { entryPath } from '../world/kinds'

// Aba "Notas" (ADR 0048), só do mestre: as notas secretas do lugar que está no palco
// (escritas no Mundo) e um bloco de notas da campanha, que se salva sozinho.
export function NotesPanel({ mapId, sceneId }: { mapId?: string; sceneId?: string }) {
  const campaign = useCampaignId() ?? ''
  const places = useStagePlaces(mapId, sceneId)
  const notes = useSessionNotes(campaign)
  return (
    <>
      {places.data?.map((p) => (
        <section key={p.slug} className="panel-section">
          <h3 className="label">Segredos do lugar</h3>
          <Link className="stage-place-name" to={entryPath(campaign, p.slug)}>{p.title}</Link>
          {p.masterNotes ? <Markdown text={p.masterNotes} campaign={campaign} /> : <p className="muted">Sem notas secretas ainda.</p>}
        </section>
      ))}
      <ErrorBox error={places.error ?? notes.error} />
      {notes.isLoading && <Loading />}
      {notes.data && <NotePad key={campaign} campaign={campaign} saved={notes.data.text} />}
    </>
  )
}

function NotePad({ campaign, saved }: { campaign: string; saved: string }) {
  const save = useSaveSessionNotes(campaign)
  const { mutate } = save
  const [text, setText] = useState(saved)
  const pending = useRef<string | null>(null) // escrito e ainda não enviado
  const timer = useRef<number | undefined>(undefined)
  const flush = useRef(() => {})
  useEffect(() => {
    flush.current = () => {
      window.clearTimeout(timer.current)
      if (pending.current === null) return
      mutate(pending.current)
      pending.current = null
    }
  }, [mutate])
  // trocou de aba ou saiu da tela: manda o que faltava
  useEffect(() => () => flush.current(), [])
  function change(v: string) {
    setText(v)
    pending.current = v
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => flush.current(), 800)
  }
  return (
    <section className="panel-section note-pad">
      <Field label="Notas da sessão" hint="só você vê">
        <textarea rows={14} value={text} maxLength={100000} onBlur={() => flush.current()} onChange={(e) => change(e.target.value)}
          placeholder="Nomes inventados na hora, pistas que eles acharam, tesouro a entregar…" />
      </Field>
      <ErrorBox error={save.error} />
      {save.error
        ? <button type="button" className="small-btn" onClick={() => mutate(text)}>Salvar de novo</button>
        : <small className="muted" role="status">{text !== saved ? 'Salvando…' : saved && 'Salvo.'}</small>}
    </section>
  )
}

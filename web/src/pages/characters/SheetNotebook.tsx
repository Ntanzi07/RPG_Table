// O "caderno" do jogador, editado direto na ficha (ADR 0031): inventário, moedas, história e notas.
// Tudo pelo PATCH parcial (usePatchCharacter), que nunca mexe em PV, nível ou sessão — o mestre
// pode estar mudando esses ao mesmo tempo pelo painel.
//  · Inventário e moedas: salvam no clique (é coisa de durante o jogo: gastar poção, pagar a taverna).
//  · Textos: editar → Salvar/Cancelar (texto longo não deve salvar letra a letra).
import { alignmentName } from '../../lib/originInfo'
import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { usePatchCharacter } from '../../api/hooks'
import type { CharacterFull } from '../../api/types'
import { ErrorBox, Field } from '../../components/common'
import { InventoryEditor } from './InventoryEditor'

export function InventoryTab({ c }: { c: CharacterFull }) {
  const patch = usePatchCharacter(c.id)
  return (
    <InventoryEditor inventory={c.sheet.inventory} currency={c.sheet.currency} carry={c.computed.carry} error={patch.error}
      editInv={(fn) => patch.apply((sh) => ({ inventory: fn(sh.inventory) }))}
      editCoins={(fn) => patch.apply((sh) => ({ currency: fn(sh.currency) }))} />
  )
}

// História: leitura; "Editar" abre nome, tendência e os textos de uma vez.
export function StoryTab({ c }: { c: CharacterFull }) {
  const [editing, setEditing] = useState(false)
  const s = c.sheet
  if (editing) return <StoryForm c={c} onDone={() => setEditing(false)} />
  return (
    <div className="prose sheet-story">
      <div className="sheet-tab-head">
        <span className="muted">História e aparência todos veem; personalidade é só sua e do mestre.</span>
        <button type="button" className="small-btn" onClick={() => setEditing(true)}><Pencil size={14} aria-hidden />Editar</button>
      </div>
      {s.alignment && <><h3 className="label">Tendência</h3><p>{alignmentName(s.alignment)}</p></>}
      <h3 className="label">História</h3><p className="pre">{s.story || '—'}</p>
      <h3 className="label">Aparência</h3><p className="pre">{s.appearance || '—'}</p>
      <h3 className="label">Personalidade</h3><p className="pre">{s.personality || '—'}</p>
    </div>
  )
}

function StoryForm({ c, onDone }: { c: CharacterFull; onDone: () => void }) {
  const patch = usePatchCharacter(c.id)
  const s = c.sheet
  const [d, setD] = useState({ name: c.name, alignment: alignmentName(s.alignment), story: s.story, appearance: s.appearance, personality: s.personality })
  const set = (k: keyof typeof d) => (e: { target: { value: string } }) => setD({ ...d, [k]: e.target.value })
  const dirty = d.name !== c.name || d.alignment !== alignmentName(s.alignment) || d.story !== s.story || d.appearance !== s.appearance || d.personality !== s.personality
  async function save(e: React.FormEvent) {
    e.preventDefault()
    try {
      await patch.mutateAsync(d)
      onDone()
    } catch { /* ErrorBox mostra */ }
  }
  return (
    <form className="sheet-section sheet-edit" onSubmit={save}>
      <div className="row">
        <Field label="Nome"><input value={d.name} maxLength={60} required onChange={set('name')} /></Field>
        <Field label="Tendência"><input value={d.alignment} maxLength={40} placeholder="ex.: Caótico e bom" onChange={set('alignment')} /></Field>
      </div>
      <Field label="História" hint="todos veem"><textarea rows={8} value={d.story} onChange={set('story')} /></Field>
      <Field label="Aparência" hint="todos veem"><textarea rows={4} value={d.appearance} onChange={set('appearance')} /></Field>
      <Field label="Personalidade" hint="só você e o mestre"><textarea rows={4} value={d.personality} onChange={set('personality')} /></Field>
      <ErrorBox error={patch.error} />
      <div className="form-actions">
        <button type="button" className="ghost" onClick={() => (!dirty || confirm('Descartar as mudanças?')) && onDone()}>Cancelar</button>
        <button type="submit" className="primary" disabled={!dirty || patch.isPending}>{patch.isPending ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  )
}

// Notas: um bloco de notas sempre aberto; Salvar aparece quando muda.
export function NotesTab({ c }: { c: CharacterFull }) {
  // key: se as notas mudarem em outra aba, o rascunho recomeça do salvo
  return <NotesEditor key={c.sheet.notes} c={c} />
}

function NotesEditor({ c }: { c: CharacterFull }) {
  const patch = usePatchCharacter(c.id)
  const [text, setText] = useState(c.sheet.notes)
  const dirty = text !== c.sheet.notes
  return (
    <form className="sheet-section sheet-edit" onSubmit={(e) => { e.preventDefault(); patch.mutate({ notes: text }) }}>
      <Field label="Notas" hint="só você e o mestre veem">
        <textarea rows={12} value={text} placeholder="Nomes, pistas, dívidas, o que o taverneiro falou…" onChange={(e) => setText(e.target.value)} />
      </Field>
      <ErrorBox error={patch.error} />
      <div className="form-actions">
        {dirty ? (
          <>
            <button type="button" className="ghost" onClick={() => setText(c.sheet.notes)}>Desfazer</button>
            <button type="submit" className="primary" disabled={patch.isPending}>{patch.isPending ? 'Salvando…' : 'Salvar notas'}</button>
          </>
        ) : <span className="muted small-note">{c.sheet.notes ? 'Salvo.' : ''}</span>}
      </div>
    </form>
  )
}

import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useCharacter, useCompendiumSearch, useKindList, usePreview, useSaveCharacter } from '../../api/hooks'
import { emptySheet, isFull, type AbilityMethod, type Item, type Sheet } from '../../api/types'
import { ErrorBox, Field, Loading, Page } from '../../components/common'
import { ABILITIES, ABILITY_NAME_PT, ABILITY_PT, displayName, POINT_BUY_COST, STANDARD_ARRAY } from '../../lib/format'
import { Combat, ComputedWarnings, CoreStats } from './ComputedView'

// /fichas/nova/livre e /fichas/:id/editar — "modo livre": tudo editável de uma
// vez, com o cálculo ao vivo ao lado. Para criar do zero, o caminho normal é o
// criador guiado (wizard/WizardPage.tsx).
export function CharacterFormPage() {
  const { id } = useParams()
  if (!id) return <SheetEditor initial={emptySheet()} />
  return <EditLoader id={id} />
}

// Editar: espera a ficha chegar e só então monta o editor com ela como
// estado inicial (o editor passa a ser dono do rascunho).
function EditLoader({ id }: { id: string }) {
  const { data, isLoading, error } = useCharacter(id)
  if (isLoading) return <Loading />
  if (!data) return <ErrorBox error={error} />
  if (!isFull(data)) return <p className="error">Você não pode editar esta ficha.</p>
  return <SheetEditor key={id} id={id} initial={data.sheet} />
}

function SheetEditor({ id, initial }: { id?: string; initial: Sheet }) {
  const [s, setS] = useState<Sheet>(initial)
  const set = <K extends keyof Sheet>(k: K, v: Sheet[K]) => setS((prev) => ({ ...prev, [k]: v }))
  const save = useSaveCharacter(id)
  const nav = useNavigate()

  // Espera o jogador parar de digitar 300 ms antes de pedir o cálculo.
  const debounced = useDebounced(s, 300)
  const preview = usePreview(debounced)

  function onSave() {
    save.mutate(s, {
      onSuccess: (res) => nav(`/fichas/${id ?? res.id}`),
    })
  }

  return (
    <Page
      title={id ? `Editar ${initial.name}` : 'Nova ficha'}
      actions={<button onClick={onSave} disabled={save.isPending}>Salvar</button>}
    >
      <ErrorBox error={save.error} />
      <div className="editor">
        <div className="editor-form">
          <BasicSection s={s} set={set} />
          <ClassSection s={s} set={set} />
          <AbilitySection s={s} set={set} />
          <SkillSection s={s} set={set} />
          <InventorySection s={s} set={set} />
          <CombatExtras s={s} set={set} />
          <TextSection s={s} set={set} />
        </div>
        <aside className="editor-preview">
          <h2>Resultado</h2>
          {preview.data ? (
            <>
              <ComputedWarnings c={preview.data} />
              <CoreStats c={preview.data} />
              <Combat c={preview.data} />
            </>
          ) : <Loading text="Calculando…" />}
        </aside>
      </div>
    </Page>
  )
}

type SectionProps = { s: Sheet; set: <K extends keyof Sheet>(k: K, v: Sheet[K]) => void }

// Select alimentado por um tipo do compêndio.
function CompendiumSelect({ kind, value, onChange, filter, empty = '— escolha —' }: {
  kind: string; value: string; onChange: (v: string) => void
  filter?: (meta: Record<string, unknown>) => boolean; empty?: string
}) {
  const { data } = useKindList(kind)
  const items = (data?.items ?? []).filter((e) => !filter || filter(e.meta))
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {items.map((e) => <option key={e.slug} value={e.slug}>{displayName(e)}</option>)}
    </select>
  )
}

function BasicSection({ s, set }: SectionProps) {
  return (
    <fieldset>
      <legend>Básico</legend>
      <Field label="Nome"><input value={s.name} onChange={(e) => set('name', e.target.value)} /></Field>
      <div className="row">
        <Field label="Raça">
          <CompendiumSelect kind="races" value={s.race} onChange={(v) => { set('race', v); set('subrace', '') }} />
        </Field>
        <Field label="Sub-raça">
          <CompendiumSelect kind="subraces" value={s.subrace} onChange={(v) => set('subrace', v)}
            filter={(m) => m.raceSlug === s.race} empty="— nenhuma —" />
        </Field>
      </div>
      <div className="row">
        <Field label="Antecedente">
          <CompendiumSelect kind="backgrounds" value={s.background} onChange={(v) => set('background', v)} />
        </Field>
        <Field label="Tendência">
          <CompendiumSelect kind="alignments" value={s.alignment} onChange={(v) => set('alignment', v)} />
        </Field>
      </div>
    </fieldset>
  )
}

function ClassSection({ s, set }: SectionProps) {
  const cl = s.classes[0] ?? { class: '', subclass: '', level: 1 }
  const update = (patch: Partial<typeof cl>) => set('classes', [{ ...cl, ...patch }, ...s.classes.slice(1)])
  return (
    <fieldset>
      <legend>Classe</legend>
      <div className="row">
        <Field label="Classe">
          <CompendiumSelect kind="classes" value={cl.class} onChange={(v) => update({ class: v, subclass: '' })} />
        </Field>
        <Field label="Subclasse">
          <CompendiumSelect kind="subclasses" value={cl.subclass} onChange={(v) => update({ subclass: v })}
            filter={(m) => m.classSlug === cl.class} empty="— nenhuma —" />
        </Field>
        <Field label="Nível">
          <input type="number" min={1} max={20} value={cl.level} onChange={(e) => update({ level: Number(e.target.value) })} />
        </Field>
      </div>
      <p className="muted">Multiclasse: o modelo já suporta; a tela entra no criador guiado.</p>
    </fieldset>
  )
}

function AbilitySection({ s, set }: SectionProps) {
  const spent = ABILITIES.reduce((sum, a) => sum + (POINT_BUY_COST[s.abilities[a] ?? 8] ?? 0), 0)
  return (
    <fieldset>
      <legend>Atributos</legend>
      <Field label="Método">
        <select value={s.abilityMethod} onChange={(e) => set('abilityMethod', e.target.value as AbilityMethod)}>
          <option value="rolled">Rolagem com dados físicos (digite os valores)</option>
          <option value="point-buy">Compra de pontos (27)</option>
          <option value="standard-array">Conjunto padrão ({STANDARD_ARRAY.join(', ')})</option>
        </select>
      </Field>
      {s.abilityMethod === 'point-buy' && <p className={spent > 27 ? 'error' : 'muted'}>Pontos usados: {spent} / 27</p>}
      <div className="abilities edit">
        {ABILITIES.map((a) => (
          <label key={a} className="ability" title={ABILITY_NAME_PT[a]}>
            <small>{ABILITY_PT[a]}</small>
            <input type="number" min={1} max={30} value={s.abilities[a] ?? ''}
              onChange={(e) => set('abilities', { ...s.abilities, [a]: Number(e.target.value) })} />
            <input type="number" title="ajuste (aumento de nível, talento, regra da casa)" value={s.abilityAdjust[a] ?? 0}
              onChange={(e) => set('abilityAdjust', { ...s.abilityAdjust, [a]: Number(e.target.value) })} />
          </label>
        ))}
      </div>
      <p className="muted">Linha de cima: valor base (antes da raça). Linha de baixo: ajustes.</p>
    </fieldset>
  )
}

function SkillSection({ s, set }: SectionProps) {
  const { data } = useKindList('skills')
  const toggle = (slug: string) =>
    set('skills', s.skills.includes(slug) ? s.skills.filter((x) => x !== slug) : [...s.skills, slug])
  return (
    <fieldset>
      <legend>Perícias escolhidas</legend>
      <p className="muted">Marque só as que você ESCOLHEU. As de raça e antecedente o sistema já soma.</p>
      <div className="columns">
        {data?.items.map((sk) => (
          <label key={sk.slug} className="inline">
            <input type="checkbox" checked={s.skills.includes(sk.slug)} onChange={() => toggle(sk.slug)} /> {displayName(sk)}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function InventorySection({ s, set }: SectionProps) {
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<Item['kind']>('equipment')
  const results = useCompendiumSearch({ kind, q, limit: 8 })
  const update = (i: number, patch: Partial<Item>) =>
    set('inventory', s.inventory.map((it, j) => (j === i ? { ...it, ...patch } : it)))

  return (
    <fieldset>
      <legend>Inventário</legend>
      <div className="row">
        <select value={kind} onChange={(e) => setKind(e.target.value as Item['kind'])}>
          <option value="equipment">Equipamento</option>
          <option value="magic-items">Item mágico</option>
        </select>
        <input placeholder="buscar item…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {q && (
        <ul className="plain results">
          {results.data?.items.map((e) => (
            <li key={e.slug}>
              <button type="button" className="link"
                onClick={() => { set('inventory', [...s.inventory, { kind, slug: e.slug, name: displayName(e), qty: 1, equipped: false }]); setQ('') }}>
                ＋ {displayName(e)}
              </button>
            </li>
          ))}
        </ul>
      )}
      <table>
        <tbody>
          {s.inventory.map((it, i) => (
            <tr key={i}>
              <td>{it.name ?? it.slug}</td>
              <td><input type="number" min={1} value={it.qty} onChange={(e) => update(i, { qty: Number(e.target.value) })} /></td>
              <td><label className="inline"><input type="checkbox" checked={it.equipped} onChange={(e) => update(i, { equipped: e.target.checked })} /> equipado</label></td>
              <td><button type="button" className="link" onClick={() => set('inventory', s.inventory.filter((_, j) => j !== i))}>remover</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </fieldset>
  )
}

function CombatExtras({ s, set }: SectionProps) {
  const num = (v: string) => (v === '' ? null : Number(v))
  return (
    <fieldset>
      <legend>Combate</legend>
      <div className="row">
        <Field label="PV atuais"><input type="number" value={s.hpCurrent ?? ''} onChange={(e) => set('hpCurrent', num(e.target.value))} /></Field>
        <Field label="PV máximos (manual)" hint="só se rolou na mesa">
          <input type="number" value={s.hpMaxOverride ?? ''} onChange={(e) => set('hpMaxOverride', num(e.target.value))} />
        </Field>
        <Field label="Bônus de CA" hint="efeitos que o sistema ainda não calcula">
          <input type="number" value={s.acBonus} onChange={(e) => set('acBonus', Number(e.target.value))} />
        </Field>
      </div>
    </fieldset>
  )
}

function TextSection({ s, set }: SectionProps) {
  return (
    <fieldset>
      <legend>História e notas</legend>
      <Field label="História (pública)"><textarea rows={5} value={s.story} onChange={(e) => set('story', e.target.value)} /></Field>
      <Field label="Aparência (pública)"><textarea rows={3} value={s.appearance} onChange={(e) => set('appearance', e.target.value)} /></Field>
      <Field label="Personalidade (privada)"><textarea rows={3} value={s.personality} onChange={(e) => set('personality', e.target.value)} /></Field>
      <Field label="Notas (privadas)"><textarea rows={3} value={s.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
    </fieldset>
  )
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

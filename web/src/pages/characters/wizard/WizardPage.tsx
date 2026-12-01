import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useBuilderOptions, usePreview, useSaveCharacter } from '../../../api/hooks'
import { emptySheet, type Sheet } from '../../../api/types'
import { ErrorBox, Loading, Page } from '../../../components/common'
import { Combat, ComputedWarnings, CoreStats, FeaturesAndProfs, SavesAndSkills } from '../ComputedView'
import { buildInventory, pendingEquipment, type Selections } from './equipment'
import {
  AbilityStep, BackgroundStep, ChoicesStep, ClassStep, DetailsStep, EquipmentStep, RaceStep,
} from './steps'

const STEPS = ['Raça', 'Classe', 'Atributos', 'Antecedente', 'Perícias e escolhas', 'Equipamento', 'Detalhes', 'Revisão'] as const

// Rascunho no navegador: fechar a aba no meio não perde o personagem.
// localStorage pode falhar (modo privado, cota) — por isso o try/catch.
const DRAFT_KEY = 'rpg.wizard.draft.v1'
const NO_SELECTION: Selections = {} // constante: um "{}" novo a cada render invalidaria o useMemo
type Draft = { sheet: Sheet; sel: Selections; selFor: string; step: number }

function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    return raw ? (JSON.parse(raw) as Draft) : null
  } catch {
    return null
  }
}

// /fichas/nova — criador guiado (Parte 7).
export function WizardPage() {
  const [initial] = useState(loadDraft)
  const [s, setS] = useState<Sheet>(initial?.sheet ?? emptySheet())
  const [step, setStep] = useState(initial?.step ?? 0)
  const [sel, setSel] = useState<Selections>(initial?.sel ?? {})
  const [selFor, setSelFor] = useState(initial?.selFor ?? '')
  const set = <K extends keyof Sheet>(k: K, v: Sheet[K]) => setS((prev) => ({ ...prev, [k]: v }))

  const cl = s.classes[0]?.class ?? ''
  const opts = useBuilderOptions({ race: s.race, subrace: s.subrace, class: cl, background: s.background })

  // As escolhas de equipamento valem para UMA combinação classe+antecedente;
  // trocou a classe, as escolhas antigas não fazem mais sentido.
  const equipKey = `${cl}|${s.background}`
  const activeSel = selFor === equipKey ? sel : NO_SELECTION
  const updateSel = (next: Selections) => { setSel(next); setSelFor(equipKey) }

  // A ficha "final" = o que o jogador escolheu + inventário montado das escolhas.
  const full = useMemo<Sheet>(() => {
    if (!opts.data) return s
    return {
      ...s,
      inventory: buildInventory(opts.data, activeSel),
      currency: opts.data.background.gold ? { gp: opts.data.background.gold } : {},
    }
  }, [s, opts.data, activeSel])

  const debounced = useDebounced(full, 250)
  const preview = usePreview(debounced)
  // Enquanto o rascunho mudou e o cálculo novo não chegou, avisa que é provisório.
  const stale = debounced !== full || preview.isFetching
  const save = useSaveCharacter()
  const nav = useNavigate()

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ sheet: s, sel, selFor, step }))
    } catch { /* sem armazenamento: segue sem rascunho */ }
  }, [s, sel, selFor, step])

  function finish() {
    save.mutate({ ...full, name: full.name.trim() || 'Sem nome' }, {
      onSuccess: (res) => {
        try { localStorage.removeItem(DRAFT_KEY) } catch { /* ok */ }
        nav(`/fichas/${res.id}`)
      },
    })
  }

  function restart() {
    if (!confirm('Começar do zero? O rascunho atual some.')) return
    setS(emptySheet()); setSel({}); setSelFor(''); setStep(0)
  }

  const status = stepStatus(full, opts.data ? pendingEquipment(opts.data, activeSel) : 0)
  const props = { s, set, opts: opts.data, computed: preview.data }

  return (
    <Page title="Nova ficha" actions={<>
      <button type="button" className="link" onClick={restart}>recomeçar</button>
      <Link to="/fichas/nova/livre">modo livre (avançado)</Link>
    </>}>
      <ol className="steps">
        {STEPS.map((name, i) => (
          <li key={name}>
            <button type="button" className={i === step ? 'active' : ''} onClick={() => setStep(i)}>
              {status[i] ? '✓' : `${i + 1}.`} {name}
            </button>
          </li>
        ))}
      </ol>

      <div className="editor">
        <div>
          <h2>{STEPS[step]}</h2>
          {step === 0 && <RaceStep {...props} />}
          {step === 1 && <ClassStep {...props} />}
          {step === 2 && <AbilityStep {...props} />}
          {step === 3 && <BackgroundStep {...props} />}
          {step === 4 && <ChoicesStep {...props} />}
          {step === 5 && <EquipmentStep {...props} sel={activeSel} setSel={updateSel} gold={opts.data?.background.gold ?? 0} />}
          {step === 6 && <DetailsStep {...props} />}
          {step === 7 && (preview.data ? (
            <>
              <h3>{full.name || 'Sem nome'}</h3>
              <ComputedWarnings c={preview.data} />
              <SavesAndSkills c={preview.data} />
              <Combat c={preview.data} />
              <FeaturesAndProfs c={preview.data} />
              <ErrorBox error={save.error} />
              <button onClick={finish} disabled={save.isPending || stale}>Criar personagem</button>
            </>
          ) : <Loading />)}

          <div className="wizard-nav">
            <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)}>← Voltar</button>
            {step < STEPS.length - 1 && <button type="button" onClick={() => setStep(step + 1)}>Próximo →</button>}
          </div>
        </div>

        <aside className="editor-preview">
          <h2>{full.name || 'Seu personagem'} {stale && <small className="muted">atualizando…</small>}</h2>
          {preview.data ? (
            <>
              <CoreStats c={preview.data} />
              <ComputedWarnings c={preview.data} />
            </>
          ) : <Loading text="Calculando…" />}
        </aside>
      </div>
    </Page>
  )
}

// ✓ nos passos: indicação, não bloqueio (ADR 0013: avisar, não bloquear).
function stepStatus(s: Sheet, pendingEquip: number): boolean[] {
  const abilitiesDone = Object.values(s.abilities).filter((v) => v != null).length === 6
  return [
    !!s.race,
    !!s.classes[0]?.class,
    abilitiesDone,
    !!s.background,
    s.skills.length > 0,
    !!s.classes[0]?.class && pendingEquip === 0,
    !!s.name.trim(),
    false,
  ]
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

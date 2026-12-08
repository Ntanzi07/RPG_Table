import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Check, RotateCcw, Save, Sparkles, UserRound, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useBlocker, useNavigate, useParams } from 'react-router'
import { api, errorMessage } from '../../../api/client'
import { photoForm, useBuilderOptions, useCharacter, usePreview, useProgression, useSaveCharacter } from '../../../api/hooks'
import { emptySheet, isFull, type CharacterFull, type PhotoChange, type Sheet } from '../../../api/types'
import { ErrorBox, Loading, Page } from '../../../components/common'
import { InfoDialog } from '../../../components/InfoDialog'
import type { PortraitDraft } from '../../../components/PortraitPicker'
import { ContentCampaign } from '../../../lib/campaign'
import { Combat, ComputedWarnings, CoreStats, SpellSlots, FeaturesAndProfs, SavesAndSkills } from '../ComputedView'
import { InventoryEditor } from '../InventoryEditor'
import { changedKeys, mergeEdits } from './edit'
import { buildInventory, pendingEquipment, type Selections } from './equipment'
import { draftStep, makeFlow, pendingStep, STEP, STEPS, stepStatus, visibleSteps, type Flow } from './flow'
import {
  AbilityStep, BackgroundStep, ChoicesStep, ClassChoicesStep, ClassLevelStep, ClassStep, DetailsStep, EquipmentStep, RaceStep, SpellsStep,
} from './steps'

// Rascunho no navegador: fechar a aba no meio não perde o personagem.
// localStorage pode falhar (modo privado, cota) — por isso o try/catch.
const DRAFT_KEY = 'rpg.wizard.draft.v1'
const NO_SELECTION: Selections = {} // constante: um "{}" novo a cada render invalidaria o useMemo
type Draft = { sheet: Sheet; sel: Selections; selFor: string; step?: number; stepName?: string; v?: number }

function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (!raw) return null
    const d = JSON.parse(raw) as Draft
    return { ...d, step: draftStep(d) }
  } catch {
    return null
  }
}

// /fichas/nova — criador guiado (Parte 7).
export function WizardPage() {
  return <Wizard />
}

// /fichas/:id/editar — a mesma tela com a ficha pronta dentro (ADR 0033).
export function EditCharacterPage() {
  const { id = '' } = useParams()
  const { data, isLoading, error } = useCharacter(id)
  if (isLoading) return <Loading />
  if (error || !data) return <ErrorBox error={error} />
  if (!isFull(data)) return <Page title={data.name}><p>Só o dono da ficha ou o mestre podem editar.</p></Page>
  return <ContentCampaign value={data.campaignId ?? 'none'}><Wizard key={id} hero={data} /></ContentCampaign>
}

function Wizard({ hero }: { hero?: CharacterFull }) {
  const editing = !!hero
  const [initial] = useState(() => (hero ? null : loadDraft()))
  const [base] = useState<Sheet>(() => hero?.sheet ?? emptySheet()) // como estava ao abrir
  const [s, setS] = useState<Sheet>(initial?.sheet ?? base)
  // ?passo=escolhas: abre onde está a primeira escolha que falta (só dá para saber com o cálculo)
  const [seekChoice, setSeekChoice] = useState(() => editing && new URLSearchParams(location.search).get('passo') === 'escolhas')
  const [wantedStep, setStep] = useState(() => initial?.step ?? (seekChoice ? STEP['Escolhas'] : 0))
  const [sel, setSel] = useState<Selections>(initial?.sel ?? {})
  const [selFor, setSelFor] = useState(initial?.selFor ?? '')
  // Retrato escolhido no criador: fica só na memória (arquivo não cabe no rascunho do
  // navegador) e sobe logo depois que a ficha é criada — a rota de foto precisa do id.
  // A URL de prévia nasce no clique (e é liberada ao trocar/tirar/criar).
  const [portrait, setPortraitState] = useState<PortraitDraft | null>(null)
  const setPortrait = (v: PhotoChange | null) => {
    if (v && !v.file) { // só o recorte: continua a imagem escolhida antes, ou a que já está salva
      setPortraitState({ file: null, url: hero?.photo ?? '', ...portrait, crop: v.crop })
      return
    }
    if (portrait?.file) URL.revokeObjectURL(portrait.url)
    setPortraitState(v?.file ? { ...v, url: URL.createObjectURL(v.file) } : null)
  }
  const set = <K extends keyof Sheet>(k: K, v: Sheet[K]) => setS((prev) => ({ ...prev, [k]: v }))

  const cl = s.classes[0]?.class ?? ''
  const opts = useBuilderOptions({
    race: s.race, subrace: s.subrace, class: cl, background: s.background,
    subclass: s.classes[0]?.subclass ?? '', level: String(s.classes[0]?.level ?? 1),
  })

  // As escolhas de equipamento valem para UMA combinação classe+antecedente;
  // trocou a classe, as escolhas antigas não fazem mais sentido.
  const equipKey = `${cl}|${s.background}`
  const activeSel = selFor === equipKey ? sel : NO_SELECTION
  const updateSel = (next: Selections) => { setSel(next); setSelFor(equipKey) }

  // A ficha "final" = o que o jogador escolheu + inventário montado das escolhas.
  const full = useMemo<Sheet>(() => {
    if (!opts.data || editing) return s // na edição valem os itens e moedas que ele já tem
    return {
      ...s,
      inventory: buildInventory(opts.data, activeSel),
      currency: opts.data.background.gold ? { gp: opts.data.background.gold } : {},
    }
  }, [s, opts.data, activeSel, editing])

  const debounced = useDebounced(full, 250)
  const preview = usePreview(debounced)
  if (seekChoice && preview.data) {
    setSeekChoice(false)
    setStep(pendingStep(preview.data))
  }
  // Enquanto o rascunho mudou e o cálculo novo não chegou, avisa que é provisório.
  const stale = debounced !== full || preview.isFetching
  const save = useSaveCharacter(hero?.id)
  const nav = useNavigate()
  const qc = useQueryClient()

  useEffect(() => {
    if (editing) return // o rascunho é só de ficha nova
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ sheet: s, sel, selFor, stepName: STEPS[wantedStep].name }))
    } catch { /* sem armazenamento: segue sem rascunho */ }
  }, [s, sel, selFor, wantedStep, editing])

  async function uploadPortrait(id: string, done: string) {
    if (!portrait) return
    try {
      await api.post(`/api/characters/${id}/photo`, photoForm(portrait))
      await qc.invalidateQueries({ queryKey: ['characters'] })
    } catch (err) {
      alert(`${done}, mas o retrato não subiu (${errorMessage(err)}). Dá para enviar de novo na ficha.`)
    }
    setPortrait(null)
  }

  // ----- edição -----
  const changed = editing && changedKeys(base, s).length > 0
  const saved = useRef(false) // já salvou: sai sem perguntar
  useLeaveGuard(changed || (editing && !!portrait), saved)
  const [saving, setSaving] = useState(false)
  const [editError, setEditError] = useState<unknown>()
  async function saveEdit(h: CharacterFull) {
    setSaving(true)
    setEditError(undefined)
    try {
      if (changed) {
        const fresh = await api.get<CharacterFull>(`/api/characters/${h.id}`)
        const merged = mergeEdits(base, s, fresh.sheet)
        await save.mutateAsync({ ...merged, name: merged.name.trim() || h.name })
      }
      await uploadPortrait(h.id, 'As mudanças foram salvas')
      saved.current = true
      nav(`/fichas/${h.id}`)
    } catch (err) {
      setEditError(err)
      setSaving(false)
    }
  }

  function finish() {
    save.mutate({ ...full, name: full.name.trim() || 'Sem nome' }, {
      onSuccess: async (res) => {
        try { localStorage.removeItem(DRAFT_KEY) } catch { /* ok */ }
        await uploadPortrait(res.id!, 'A ficha foi criada')
        nav(`/fichas/${res.id}`)
      },
    })
  }

  function restart() {
    if (!confirm('Começar do zero? O rascunho atual some.')) return
    setS(emptySheet()); setSel({}); setSelFor(''); setStep(0)
  }

  const prog = useProgression(cl, s.classes[0]?.subclass ?? '')
  const subLevel = prog.data?.class === cl ? prog.data.subclassLevel : undefined
  const status = stepStatus(full, opts.data && !editing ? pendingEquipment(opts.data, activeSel) : 0, preview.data, subLevel)
  const props = { s, set, opts: opts.data, computed: preview.data, editing }
  // Magias/Truques somem se a classe não tem o que escolher neste nível
  const visibleKey = visibleSteps(preview.data).join()
  const flow = useMemo(() => makeFlow(visibleKey.split(',').map((v) => v === 'true')), [visibleKey])
  // o passo pedido pode ter sumido (ex.: trocou para uma classe sem magias): usa o seguinte
  const step = flow.order.includes(wantedStep) ? wantedStep : flow.next(wantedStep) ?? flow.prev(wantedStep) ?? 0
  const next = flow.next(step)
  const prev = flow.prev(step)
  const last = next === undefined
  const parentName = flow.isSub(step) ? STEPS[step].parent : undefined
  const [peek, setPeek] = useState(false)

  // Trocar de passo: volta ao topo e leva o foco ao título (leitor de tela anuncia o passo).
  const titleRef = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return }
    window.scrollTo({ top: 0, behavior: 'smooth' })
    titleRef.current?.focus({ preventScroll: true })
  }, [step])

  return (
    <Page title={hero ? `Editar ${hero.name}` : 'Nova ficha'} actions={hero
      ? <button type="button" className="ghost" onClick={() => nav(`/fichas/${hero.id}`)}><X size={15} aria-hidden />Cancelar</button>
      : <button type="button" className="ghost wizard-restart" onClick={restart}><RotateCcw size={15} aria-hidden />Recomeçar</button>
    }>
      <WizardTimeline step={step} status={status} flow={flow} onGo={setStep} />

      <div className={`editor wizard-body ${step === STEP['Revisão'] ? 'is-review' : ''}`}>
        <div key={step} className="wizard-step">
          <header className="wizard-step-head">
            <span className="label">Passo {flow.number(step)} de {flow.count}{parentName && ` · ${parentName}`}</span>
            <h2 ref={titleRef} tabIndex={-1}>{STEPS[step].name}</h2>
            <p className="muted">{(editing && STEPS[step].editHint) || STEPS[step].hint}</p>
          </header>
          {step === STEP['Raça'] && <RaceStep {...props} />}
          {step === STEP['Classe'] && <ClassStep {...props} onPicked={() => setStep(STEP['Nível e subclasse'])} />}
          {step === STEP['Nível e subclasse'] && <ClassLevelStep {...props} onChangeClass={() => setStep(STEP['Classe'])} />}
          {step === STEP['Atributos'] && <AbilityStep {...props} />}
          {step === STEP['Antecedente'] && <BackgroundStep {...props} />}
          {step === STEP['Perícias'] && <ChoicesStep {...props} />}
          {step === STEP['Escolhas'] && <ClassChoicesStep {...props} />}
          {step === STEP['Equipamento'] && editing && (
            <InventoryEditor inventory={s.inventory} currency={s.currency} carry={preview.data?.carry}
              editInv={(fn) => setS((p) => ({ ...p, inventory: fn(p.inventory) }))}
              editCoins={(fn) => setS((p) => ({ ...p, currency: fn(p.currency) }))} />
          )}
          {step === STEP['Equipamento'] && !editing && <EquipmentStep {...props} sel={activeSel} setSel={updateSel} gold={opts.data?.background.gold ?? 0} inventory={full.inventory} />}
          {step === STEP['Magias'] && <SpellsStep {...props} scope="leveled" />}
          {step === STEP['Truques'] && <SpellsStep {...props} scope="cantrips" />}
          {step === STEP['Detalhes'] && <DetailsStep {...props} hero={hero} portrait={portrait} setPortrait={setPortrait} />}
          {step === STEP['Revisão'] && (preview.data ? (
            <>
              <h3 className="review-name">{full.name || 'Sem nome'}</h3>
              {/* no celular o painel lateral some na revisão: os números vêm aqui */}
              <div className="review-stats"><CoreStats c={preview.data} /><SpellSlots c={preview.data} /></div>
              <ComputedWarnings c={preview.data} />
              <SavesAndSkills c={preview.data} />
              <Combat c={preview.data} />
              <FeaturesAndProfs c={preview.data} />
              {!editing && <ErrorBox error={save.error} />}
            </>
          ) : <Loading />)}
          <ErrorBox error={editError} />
        </div>

        <aside className="editor-preview">
          <h2>{full.name || 'Seu personagem'} {stale && <small className="muted">atualizando…</small>}</h2>
          <CharacterNumbers c={preview.data} />
        </aside>
      </div>

      {/* Celular: o painel lateral vira um botão flutuante (fora da revisão, que já mostra tudo) */}
      {step !== STEP['Revisão'] && (
        <>
          <button type="button" className="wizard-peek" onClick={() => setPeek(true)} aria-label="Ver os números do personagem">
            <UserRound size={18} aria-hidden />
            {preview.data && <span className="num">CA {preview.data.ac} · PV {preview.data.hpMax}</span>}
          </button>
          <InfoDialog open={peek} onClose={() => setPeek(false)} title={full.name || 'Seu personagem'} kicker="Até agora"
            icon={<UserRound aria-hidden />}>
            <CharacterNumbers c={preview.data} />
            {!editing && (
              <button type="button" className="ghost" onClick={() => { setPeek(false); restart() }}>
                <RotateCcw size={15} aria-hidden />Recomeçar do zero
              </button>
            )}
          </InfoDialog>
        </>
      )}

      {/* Barra fixa embaixo: voltar / avançar sempre à mão; no último passo vira "Criar personagem".
          Na edição, Salvar está em todos os passos (muda uma coisa só e sai). */}
      <nav className="wizard-bar" aria-label="Passos do criador">
        <div className="wizard-bar-inner">
          <button type="button" className="ghost" disabled={prev === undefined} onClick={() => prev !== undefined && setStep(prev)}>
            <ArrowLeft size={18} aria-hidden />Voltar
          </button>
          <div className="wizard-bar-progress" aria-hidden>
            <span className="label">{flow.number(step)}/{flow.count} · {STEPS[step].name}</span>
            <span className="meter"><span style={{ width: `${((flow.order.indexOf(step) + 1) / flow.order.length) * 100}%` }} /></span>
          </div>
          {hero ? (
            <div className="wizard-bar-go">
              {!last && <button type="button" onClick={() => setStep(next)}>Próximo<ArrowRight size={18} aria-hidden /></button>}
              <button type="button" className="primary" onClick={() => saveEdit(hero)} disabled={saving}>
                <Save size={18} aria-hidden />{saving ? 'Salvando…' : 'Salvar'}
              </button>
            </div>
          ) : last ? (
            <button type="button" className="primary" onClick={finish} disabled={save.isPending || stale || !preview.data}>
              <Sparkles size={18} aria-hidden />{save.isPending ? 'Criando…' : 'Criar personagem'}
            </button>
          ) : (
            <button type="button" className="primary" onClick={() => setStep(next)}>
              <span>Próximo<span className="next-name">: {STEPS[next].name}</span></span><ArrowRight size={18} aria-hidden />
            </button>
          )}
        </div>
      </nav>
    </Page>
  )
}

// Edição com mudanças não salvas: pergunta antes de sair (link, voltar, fechar a aba).
function useLeaveGuard(dirty: boolean, saved: RefObject<boolean>) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    dirty && !saved.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (confirm('Sair sem salvar? As mudanças somem.')) blocker.proceed()
    else blocker.reset()
  }, [blocker])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
}

// Os números do personagem até agora (painel lateral e janela do botão flutuante).
function CharacterNumbers({ c }: { c?: Parameters<typeof CoreStats>[0]['c'] }) {
  if (!c) return <Loading text="Calculando…" />
  return (
    <>
      <CoreStats c={c} />
      <SpellSlots c={c} />
      <ComputedWarnings c={c} />
    </>
  )
}

// Linha do tempo dos passos (só os visíveis): o atual aceso, os completos com ✓; clicar
// pula para o passo. Cada passo desenha as duas metades da linha (CSS); subtela tracejada.
function WizardTimeline({ step, status, flow, onGo }: {
  step: number; status: boolean[]; flow: Flow; onGo: (i: number) => void
}) {
  return (
    <ol className="wizard-timeline" style={{ gridTemplateColumns: flow.order.map((i) => (flow.isSub(i) ? '0.7fr' : '1fr')).join(' ') }}>
      {flow.order.map((i) => {
        const x = STEPS[i]
        const sub = flow.isSub(i)
        const state = i === step ? 'current' : status[i] ? 'done' : i < step ? 'seen' : ''
        const label = sub ? `${x.parent}: ${x.name}` : `Passo ${flow.number(i)}: ${x.name}`
        return (
          <li key={x.name} className={[state, sub && 'sub', i <= step && 'lit', i < step && 'past'].filter(Boolean).join(' ')}>
            <button type="button" onClick={() => onGo(i)} aria-current={i === step ? 'step' : undefined}
              aria-label={`${label}${status[i] ? ' (completo)' : ''}`}>
              <span className="wt-dot" aria-hidden>
                {status[i] && i !== step ? <Check size={sub ? 10 : 13} strokeWidth={2.5} /> : sub ? '' : flow.number(i)}
              </span>
              <span className="wt-label">{x.short ?? x.name}</span>
            </button>
          </li>
        )
      })}
    </ol>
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

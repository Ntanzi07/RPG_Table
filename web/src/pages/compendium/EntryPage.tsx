import { BookOpen } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useCampaign, useEntry, useKindList, useProgression, useSourceTitle } from '../../api/hooks'
import type { Entry, Ref } from '../../api/types'
import { Desc, ErrorBox, Loading, Page } from '../../components/common'
import { EntryPeek, RefLink, RefList } from '../../components/compendium'
import { ProgressionTable } from '../../components/ProgressionTable'
import { formatCR } from '../../lib/compendiumFilters'
import { ABILITY_PT, displayName, KIND_PT, signed } from '../../lib/format'

type D = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any -- dados do SRD variam por tipo

// /compendio/:kind/:slug — uma apresentação por tipo; os outros caem no genérico.
export function EntryPage() {
  const { kind = '', slug = '' } = useParams()
  const { data, isLoading, error } = useEntry(kind, slug)
  const campaign = useCampaign()
  const sourceTitle = useSourceTitle()
  if (isLoading) return <Loading />
  if (!data) return <ErrorBox error={error} />

  const View = VIEWS[kind] ?? GenericView
  const pageRef = data.data.page_ref as string | undefined
  const mesa = data.source === 'mesa'
  return (
    <Page title={displayName(data)} actions={mesa && campaign?.master && <Link to={`/mestre/conteudo/${kind}/${slug}/editar`} className="button">Editar</Link>}>
      <p className="muted">
        <Link to={`/compendio?kind=${kind}`}>{KIND_PT[kind] ?? kind}</Link>
        {' '}· fonte: {sourceTitle(data.source)}
        {pageRef && <> · <span className="badge"><BookOpen size={11} aria-hidden />{pageRef}</span></>}
      </p>
      <View e={data} d={data.data as D} />
    </Page>
  )
}

const VIEWS: Record<string, (p: { e: Entry; d: D }) => React.ReactNode> = {
  spells: SpellView,
  monsters: MonsterView,
  equipment: EquipmentView,
  'magic-items': ({ d }) => (
    <div className="card">
      <p><em>{d.rarity?.name} · {d.equipment_category?.name}{d.requires_attunement && ' · requer sintonização'}</em></p>
      <Desc value={d.desc} />
    </div>
  ),
  classes: ClassView,
  races: RaceView,
  subraces: SubraceView,
  subclasses: SubclassView,
}

// Sub-raças/subclasses de TODAS as fontes (SRD, pacotes próprios, mesa) — a lista
// dentro do JSON da raça/classe do SRD só conhece as do próprio SRD.
function Options({ kind, field, parent, title }: { kind: string; field: 'raceSlug' | 'classSlug'; parent: string; title: string }) {
  const { data } = useKindList(kind)
  const sourceTitle = useSourceTitle()
  const items = data?.items.filter((e) => e.meta[field] === parent) ?? []
  if (!items.length) return null
  return (
    <>
      <h3>{title}</h3>
      <ul>
        {items.map((e) => (
          <li key={e.source + e.slug}>
            <Link to={`/compendio/${kind}/${e.slug}`}>{displayName(e)}</Link>
            <small className="muted"> — {sourceTitle(e.source)}</small>
          </li>
        ))}
      </ul>
    </>
  )
}

function SubraceView({ d }: { e: Entry; d: D }) {
  return (
    <div className="card">
      {d.desc && <p>{d.desc}</p>}
      <KV k="Raça">{d.race && <RefLink r={d.race} />}</KV>
      <KV k="Bônus de atributo">{d.ability_bonuses?.length ? d.ability_bonuses.map((b: D) => `${b.ability_score.name} ${signed(b.bonus)}`).join(', ') : 'nenhum (só os da raça)'}</KV>
      {d.racial_traits?.length > 0 && (
        <>
          <h3>Traços</h3>
          {d.racial_traits.map((t: Ref) => <p key={t.index}><EntryPeek kind="traits" slug={t.index} label={t.name} /></p>)}
        </>
      )}
    </div>
  )
}

function SubclassView({ d }: { e: Entry; d: D }) {
  return (
    <div className="card">
      <p><em>{d.subclass_flavor}</em> · classe: {d.class && <RefLink r={d.class} />}</p>
      <Desc value={d.desc} />
      {d.proficiencies?.length > 0 && <KV k="Proficiências"><RefList refs={d.proficiencies} /></KV>}
      {d.spells?.length > 0 && (
        <>
          <h3>{d.class?.index === 'warlock' ? 'Magias que entram na lista do bruxo' : 'Magias da subclasse (sempre preparadas)'}</h3>
          <ul>
            {Object.entries(groupSpells(d.spells)).map(([lvl, list]) => (
              <li key={lvl}><strong>Nível {lvl}:</strong> {list.map((r, i) => <span key={r.index}>{i > 0 && ', '}<RefLink r={r} /></span>)}</li>
            ))}
          </ul>
        </>
      )}
      {d.features?.length > 0 && (
        <>
          <h3>Recursos</h3>
          {d.features.map((f: D, i: number) => <FeatureText key={i} f={f} />)}
        </>
      )}
      {!d.features && <p className="muted">Recursos por nível: <Link to={`/compendio?kind=levels&q=${d.index}`}>ver tabela</Link></p>}
    </div>
  )
}

// O recurso e, quando ele pede uma escolha, as opções com o texto de cada uma.
function FeatureText({ f }: { f: D }) {
  const options: D[] = (f.choices ?? []).flatMap((c: D) => c.options ?? []).filter((o: D) => o.desc)
  return (
    <>
      <p style={{ whiteSpace: 'pre-line' }}><strong>Nível {f.level} — {f.name}.</strong> {f.desc}</p>
      {options.length > 0 && <ul>{options.map((o) => <li key={o.index}><strong>{o.name}.</strong> {o.desc}</li>)}</ul>}
    </>
  )
}

// {prerequisites: [{index: "cleric-3"}], spell} → {3: [spell, ...]}
function groupSpells(spells: D[]): Record<string, Ref[]> {
  const out: Record<string, Ref[]> = {}
  for (const s of spells) {
    const lvl = String(s.prerequisites?.[0]?.index ?? '').split('-').pop() ?? '?'
    ;(out[lvl] ??= []).push(s.spell)
  }
  return out
}

// Par rótulo/valor: rótulo mono em maiúsculas à esquerda, valor à direita
// (no celular, um embaixo do outro). Usado em todas as páginas de entrada.
function KV({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="kv">
      <span className="label">{k}</span>
      <div>{children}</div>
    </div>
  )
}

// Célula da ficha técnica: rótulo pequeno, valor grande, detalhe opcional.
function Cell({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div>
      <span className="label">{label}</span>
      <strong>{value}</strong>
      {sub && <small className="muted">{sub}</small>}
    </div>
  )
}

// Também usada na janela de detalhes da magia (criador e ficha).
export function SpellView({ d }: { e?: Entry; d: D }) {
  const lead = [d.level === 0 ? 'Truque' : `${d.level}º círculo`, d.school?.name, d.ritual && 'ritual', d.concentration && 'concentração']
  const save = d.dc && `${d.dc.dc_type?.name}${d.dc.dc_success === 'half' ? ' · metade' : d.dc.dc_success === 'none' ? ' · nada' : ''}`
  const attack = d.attack_type && (d.attack_type === 'melee' ? 'corpo a corpo' : 'à distância')
  // "damage" vem como lista (um item por tipo de dano) no banco; aceita objeto também.
  const damages = (Array.isArray(d.damage) ? d.damage : d.damage ? [d.damage] : []) as D[]
  return (
    <>
      <p className="lead-line label">{lead.filter(Boolean).join(' · ')}</p>
      <div className="spec">
        <Cell label="Tempo de conjuração" value={d.casting_time} />
        <Cell label="Alcance" value={d.range} sub={d.area_of_effect && `${d.area_of_effect.size} ft · ${d.area_of_effect.type}`} />
        <Cell label="Duração" value={d.duration} sub={d.concentration && 'concentração'} />
        <Cell label="Componentes" value={d.components?.join(' · ')} />
        {save && <Cell label="Salvaguarda" value={save} />}
        {attack && <Cell label="Ataque" value={attack} />}
      </div>
      {d.material && <p className="muted small-note">Material: {d.material}</p>}

      <div className="prose">
        <Desc value={d.desc} />
        {d.higher_level?.length > 0 && <><h3>Em círculos superiores</h3><Desc value={d.higher_level} /></>}
      </div>

      {damages.map((dmg, i) => {
        const bySlot = dmg.damage_at_slot_level as Record<string, string> | undefined
        const byLevel = bySlot ?? (dmg.damage_at_character_level as Record<string, string> | undefined)
        if (!byLevel) return null
        return (
          <section key={i} className="entry-section">
            <h3 className="label">
              Dano{dmg.damage_type && <> · <RefLink r={dmg.damage_type} /></>}{bySlot ? ' · por círculo' : ' · por nível do personagem'}
            </h3>
            <div className="stats dice-grid">
              {Object.entries(byLevel).map(([lvl, dice]) => (
                <div key={lvl} className="stat"><small>{bySlot ? `${lvl}º` : `nív. ${lvl}`}</small><strong>{dice}</strong></div>
              ))}
            </div>
          </section>
        )
      })}

      <section className="entry-section">
        <KV k="Classes">
          <span className="ref-chips">{d.classes?.length ? d.classes.map((r: Ref) => <RefLink key={r.index} r={r} />) : '—'}</span>
        </KV>
      </section>
    </>
  )
}

// "Dirge (1/dia)", "Breath (recarga 5–6)"
function usageText(u?: D) {
  if (u?.type === 'per day') return ` (${u.times}/dia)`
  if (u?.type === 'recharge on roll') return u.min_value === 6 ? ' (recarga 6)' : ` (recarga ${u.min_value}–6)`
  if (u?.type === 'recharge after rest') return ' (volta com descanso)'
  return ''
}

export function MonsterView({ d }: { e: Entry; d: D }) {
  const abil: [string, string][] = [['strength', 'str'], ['dexterity', 'dex'], ['constitution', 'con'], ['intelligence', 'int'], ['wisdom', 'wis'], ['charisma', 'cha']]
  const mod = (v: number) => signed(Math.floor((v - 10) / 2))
  const profs = (d.proficiencies ?? []) as D[]
  const profLine = (prefix: string) => profs
    .filter((p) => p.proficiency?.name?.startsWith(prefix))
    .map((p) => `${p.proficiency.name.slice(prefix.length)} ${signed(p.value)}`).join(', ')
  const saves = profLine('Saving Throw: ')
  const skills = profLine('Skill: ')
  const list = (v?: string[]) => (v?.length ? v.join(', ') : '')
  const ac = (d.armor_class ?? []) as D[]
  // a pé primeiro (sem rótulo, como no livro), depois voo, natação etc.
  const speed = Object.entries(d.speed ?? {})
    .sort(([a], [b]) => Number(b === 'walk') - Number(a === 'walk'))
    .map(([k, v]) => (k === 'walk' ? String(v) : k === 'hover' ? 'hover' : `${k} ${v}`)).join(', ')
  const senses = Object.entries(d.senses ?? {}).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join(', ')
  const actions = (title: string, items?: D[], intro?: string) =>
    items?.length ? (
      <section className="entry-section action-list">
        <h3 className="label">{title}</h3>
        {intro && <p className="muted">{intro}</p>}
        {items.map((a, i) => <p key={i}><strong>{a.name}{usageText(a.usage)}.</strong> {a.desc}</p>)}
      </section>
    ) : null

  return (
    <>
      <p className="lead-line label">{[`${d.size} ${d.type}${d.subtype ? ` (${d.subtype})` : ''}`, d.alignment].filter(Boolean).join(' · ')}</p>
      <div className="spec">
        <Cell label="CA" value={ac[0]?.value ?? '—'} sub={ac.map((a) => a.type).filter(Boolean).join(', ')} />
        <Cell label="PV" value={d.hit_points} sub={d.hit_points_roll ?? d.hit_dice} />
        <Cell label="Deslocamento" value={speed || '—'} />
        <Cell label="ND" value={formatCR(d.challenge_rating)} sub={d.xp != null && `${d.xp.toLocaleString('pt-BR')} XP`} />
        {d.proficiency_bonus != null && <Cell label="Proficiência" value={signed(d.proficiency_bonus)} />}
      </div>
      <div className="abilities">
        {abil.map(([k, a]) => (
          <div key={k} className="ability"><small>{ABILITY_PT[a as 'str']}</small><strong>{d[k]}</strong><span>{mod(d[k])}</span></div>
        ))}
      </div>
      <div className="kv-list">
        {saves && <KV k="Salvaguardas">{saves}</KV>}
        {skills && <KV k="Perícias">{skills}</KV>}
        {list(d.damage_vulnerabilities) && <KV k="Vulnerável a">{list(d.damage_vulnerabilities)}</KV>}
        {list(d.damage_resistances) && <KV k="Resistências">{list(d.damage_resistances)}</KV>}
        {list(d.damage_immunities) && <KV k="Imunidades">{list(d.damage_immunities)}</KV>}
        {d.condition_immunities?.length > 0 && <KV k="Imune a condições"><RefList refs={d.condition_immunities} /></KV>}
        <KV k="Sentidos">{senses || '—'}</KV>
        <KV k="Idiomas">{d.languages || '—'}</KV>
      </div>
      {actions('Habilidades especiais', d.special_abilities)}
      {actions('Ações', d.actions)}
      {actions('Ações bônus', d.bonus_actions)}
      {actions('Reações', d.reactions)}
      {actions('Ações lendárias', d.legendary_actions, d.legendary_desc)}
    </>
  )
}

function EquipmentView({ d }: { e: Entry; d: D }) {
  return (
    <div className="card">
      <p><em>{[d.equipment_category?.name, d.weapon_category && `${d.weapon_category} ${d.weapon_range}`, d.armor_category].filter(Boolean).join(' · ')}</em></p>
      {d.cost && <KV k="Custo">{d.cost.quantity} {d.cost.unit}</KV>}
      {d.weight != null && <KV k="Peso">{d.weight} lb</KV>}
      {d.damage && <KV k="Dano">{d.damage.damage_dice} <RefLink r={d.damage.damage_type} /></KV>}
      {d.two_handed_damage && <KV k="Com duas mãos">{d.two_handed_damage.damage_dice}</KV>}
      {d.range && <KV k="Alcance">{d.range.normal}{d.range.long && `/${d.range.long}`} ft</KV>}
      {d.armor_class && <KV k="CA">{d.armor_class.base}{d.armor_class.dex_bonus && ` + DES${d.armor_class.max_bonus ? ` (máx. ${d.armor_class.max_bonus})` : ''}`}</KV>}
      {d.str_minimum > 0 && <KV k="Força mínima">{d.str_minimum}</KV>}
      {d.stealth_disadvantage && <KV k="Furtividade">desvantagem</KV>}
      {d.properties?.length > 0 && <KV k="Propriedades"><RefList refs={d.properties} /></KV>}
      <Desc value={d.desc} />
    </div>
  )
}

// Classe: ficha técnica com o essencial, proficiências e a tabela 1–20.
// A subclasse escolhida nos chips entra na tabela (fica na URL: ?sub=champion).
function ClassView({ d }: { e: Entry; d: D }) {
  const [params, setParams] = useSearchParams()
  const sub = params.get('sub') ?? ''
  const subs = useKindList('subclasses')
  const sourceTitle = useSourceTitle()
  const prog = useProgression(d.index, '')
  const options = subs.data?.items.filter((e) => e.meta.classSlug === d.index) ?? []
  const pick = (slug: string) => {
    const next = new URLSearchParams(params)
    if (slug) next.set('sub', slug)
    else next.delete('sub')
    setParams(next, { replace: true })
  }

  return (
    <>
      <dl className="spec">
        <div><dt className="label">Dado de vida</dt><dd><strong>d{d.hit_die}</strong></dd></div>
        <div><dt className="label">Salvaguardas</dt><dd><strong>{d.saving_throws?.map((r: Ref) => r.name).join(' · ')}</strong></dd></div>
        <div><dt className="label">Conjuração</dt><dd><strong>{d.spellcasting?.spellcasting_ability?.name ?? '—'}</strong></dd></div>
        <div><dt className="label">Subclasse [nível]</dt><dd><strong>{prog.data?.subclassLevel ?? '—'}</strong></dd></div>
      </dl>

      <div className="card">
        <KV k="Proficiências"><RefList refs={d.proficiencies?.filter((p: Ref) => !p.index.startsWith('saving-throw'))} /></KV>
        {d.proficiency_choices?.map((c: D, i: number) => (
          <KV key={i} k={`Escolha ${c.choose}`}>{c.from?.options?.map((o: D) => o.item?.name).filter(Boolean).join(', ')}</KV>
        ))}
      </div>

      <section className="class-progression">
        <h2>Progressão</h2>
        {options.length > 0 && (
          <div className="subclass-picker" role="group" aria-label="Subclasse na tabela">
            <span className="label">Subclasse na tabela</span>
            <div className="chips">
              <button type="button" className={!sub ? 'active' : ''} aria-pressed={!sub} onClick={() => pick('')}>Só a classe</button>
              {options.map((o) => (
                <button key={o.source + o.slug} type="button" className={sub === o.slug ? 'active' : ''} aria-pressed={sub === o.slug}
                  title={sourceTitle(o.source)} onClick={() => pick(o.slug)}>
                  {displayName(o)}
                </button>
              ))}
            </div>
            {sub && <Link to={`/compendio/subclasses/${sub}`}>Abrir a subclasse →</Link>}
          </div>
        )}
        <ProgressionTable cls={d.index} subclass={sub} />
      </section>
    </>
  )
}

function RaceView({ d }: { e: Entry; d: D }) {
  return (
    <div className="card">
      <KV k="Deslocamento">{d.speed} {typeof d.speed === 'number' && d.speed < 20 ? 'm' : 'ft'}</KV>
      <KV k="Tamanho">{d.size}</KV>
      <KV k="Bônus de atributo">{d.ability_bonuses?.map((b: D) => `${b.ability_score.name} ${signed(b.bonus)}`).join(', ')}</KV>
      <KV k="Traços"><RefList refs={d.traits} /></KV>
      <Options kind="subraces" field="raceSlug" parent={d.index} title="Sub-raças" />
      <KV k="Idiomas"><RefList refs={d.languages} /></KV>
      {d.age && <><h3>Idade</h3><p>{d.age}</p></>}
      {d.alignment && <><h3>Tendência</h3><p>{d.alignment}</p></>}
    </div>
  )
}

// Genérico: descrição + campos simples. Serve para condições, regras, traços...
function GenericView({ d }: { e: Entry; d: D }) {
  const simple = Object.entries(d).filter(([k, v]) =>
    !['index', 'name', 'url', 'desc', 'page_ref'].includes(k) && (typeof v !== 'object' || (v && 'url' in v)))
  return (
    <div className="card">
      <Desc value={d.desc} />
      {simple.map(([k, v]) => (
        <KV key={k} k={k.replace(/_/g, ' ')}>{typeof v === 'object' ? <RefLink r={v as Ref} /> : String(v)}</KV>
      ))}
    </div>
  )
}

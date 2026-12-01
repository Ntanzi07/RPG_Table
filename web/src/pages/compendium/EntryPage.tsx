import { Link, useParams } from 'react-router'
import { useEntry, useKindList, useMe, useSourceTitle } from '../../api/hooks'
import type { Entry, Ref } from '../../api/types'
import { Desc, ErrorBox, Loading, Page } from '../../components/common'
import { EntryPeek, RefLink, RefList } from '../../components/compendium'
import { ABILITY_PT, displayName, KIND_PT, signed } from '../../lib/format'

type D = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any -- dados do SRD variam por tipo

// /compendio/:kind/:slug — uma apresentação por tipo; os outros caem no genérico.
export function EntryPage() {
  const { kind = '', slug = '' } = useParams()
  const { data, isLoading, error } = useEntry(kind, slug)
  const { data: me } = useMe()
  const sourceTitle = useSourceTitle()
  if (isLoading) return <Loading />
  if (!data) return <ErrorBox error={error} />

  const View = VIEWS[kind] ?? GenericView
  const pageRef = data.data.page_ref as string | undefined
  const mesa = data.source === 'mesa'
  return (
    <Page title={displayName(data)} actions={mesa && me?.isMaster && <Link to={`/mestre/conteudo/${kind}/${slug}/editar`} className="button">Editar</Link>}>
      <p className="muted">
        <Link to={`/compendio?kind=${kind}`}>{KIND_PT[kind] ?? kind}</Link>
        {data.namePt && <> · {data.name}</>} · fonte: {sourceTitle(data.source)}
        {pageRef && <> · <span className="badge">📖 {pageRef}</span></>}
      </p>
      <View e={data} d={(data.dataPt ?? data.data) as D} />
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

// Sub-raças/subclasses de TODAS as fontes (SRD, Pacote Nysara, mesa) — a lista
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
          <h3>Magias da subclasse (sempre preparadas)</h3>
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
          {d.features.map((f: D, i: number) => <p key={i}><strong>Nível {f.level} — {f.name}.</strong> {f.desc}</p>)}
        </>
      )}
      {!d.features && <p className="muted">Recursos por nível: <Link to={`/compendio?kind=levels&q=${d.index}`}>ver tabela</Link></p>}
    </div>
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

function KV({ k, children }: { k: string; children: React.ReactNode }) {
  return <p><strong>{k}:</strong> {children}</p>
}

function SpellView({ d }: { e: Entry; d: D }) {
  return (
    <div className="card">
      <p><em>{d.level === 0 ? `Truque de ${d.school?.name}` : `${d.school?.name}, nível ${d.level}`}{d.ritual && ' (ritual)'}</em></p>
      <KV k="Tempo de conjuração">{d.casting_time}</KV>
      <KV k="Alcance">{d.range}</KV>
      <KV k="Componentes">{d.components?.join(', ')}{d.material && ` (${d.material})`}</KV>
      <KV k="Duração">{d.concentration && 'Concentração, '}{d.duration}</KV>
      <Desc value={d.desc} />
      {d.higher_level?.length > 0 && <><h3>Em níveis superiores</h3><Desc value={d.higher_level} /></>}
      <KV k="Classes"><RefList refs={d.classes} /></KV>
    </div>
  )
}

function MonsterView({ d }: { e: Entry; d: D }) {
  const abil: [string, string][] = [['strength', 'str'], ['dexterity', 'dex'], ['constitution', 'con'], ['intelligence', 'int'], ['wisdom', 'wis'], ['charisma', 'cha']]
  const mod = (v: number) => signed(Math.floor((v - 10) / 2))
  const actions = (title: string, list?: D[]) =>
    list?.length ? <><h3>{title}</h3>{list.map((a, i) => <p key={i}><strong>{a.name}.</strong> {a.desc}</p>)}</> : null
  return (
    <div className="card statblock">
      <p><em>{d.size} {d.type}{d.subtype && ` (${d.subtype})`}, {d.alignment}</em></p>
      <KV k="Classe de Armadura">{d.armor_class?.map((a: D) => `${a.value} (${a.type})`).join(', ')}</KV>
      <KV k="Pontos de Vida">{d.hit_points} ({d.hit_points_roll})</KV>
      <KV k="Deslocamento">{Object.entries(d.speed ?? {}).map(([k, v]) => `${k} ${v}`).join(', ')}</KV>
      <div className="abilities">
        {abil.map(([k, a]) => (
          <div key={k} className="ability"><small>{ABILITY_PT[a as 'str']}</small><strong>{d[k]}</strong><span>{mod(d[k])}</span></div>
        ))}
      </div>
      {d.proficiencies?.length > 0 && (
        <KV k="Proficiências">{d.proficiencies.map((p: D) => `${p.proficiency.name.replace(/^(Skill|Saving Throw): /, '')} ${signed(p.value)}`).join(', ')}</KV>
      )}
      {d.damage_resistances?.length > 0 && <KV k="Resistências">{d.damage_resistances.join(', ')}</KV>}
      {d.damage_immunities?.length > 0 && <KV k="Imunidades">{d.damage_immunities.join(', ')}</KV>}
      {d.condition_immunities?.length > 0 && <KV k="Imune a condições"><RefList refs={d.condition_immunities} /></KV>}
      <KV k="Sentidos">{Object.entries(d.senses ?? {}).map(([k, v]) => `${k.replace('_', ' ')} ${v}`).join(', ')}</KV>
      <KV k="Idiomas">{d.languages || '—'}</KV>
      <KV k="Nível de desafio">{d.challenge_rating} ({d.xp} XP)</KV>
      {actions('Habilidades especiais', d.special_abilities)}
      {actions('Ações', d.actions)}
      {actions('Ações bônus', d.bonus_actions)}
      {actions('Reações', d.reactions)}
      {actions('Ações lendárias', d.legendary_actions)}
      <p className="muted">🎯 Na Parte 11, monstros viram tokens no mapa com esses dados.</p>
    </div>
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

function ClassView({ d }: { e: Entry; d: D }) {
  return (
    <div className="card">
      <KV k="Dado de vida">d{d.hit_die}</KV>
      <KV k="Salvaguardas"><RefList refs={d.saving_throws} /></KV>
      <KV k="Proficiências"><RefList refs={d.proficiencies?.filter((p: Ref) => !p.index.startsWith('saving-throw'))} /></KV>
      {d.proficiency_choices?.map((c: D, i: number) => (
        <KV key={i} k={`Escolha ${c.choose}`}>{c.from?.options?.map((o: D) => o.item?.name).filter(Boolean).join(', ')}</KV>
      ))}
      {d.spellcasting && <KV k="Conjuração">atributo <RefLink r={d.spellcasting.spellcasting_ability} /></KV>}
      <Options kind="subclasses" field="classSlug" parent={d.index} title="Subclasses" />
      <p className="muted">Tabela por nível: <Link to={`/compendio?kind=levels&q=${d.index}`}>ver níveis</Link></p>
    </div>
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

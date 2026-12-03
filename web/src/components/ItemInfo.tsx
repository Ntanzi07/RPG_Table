import { createElement, useState } from 'react'
import { Link } from 'react-router'

import { useEntry } from '../api/hooks'
import { dist, itemHeadline, itemIcon, type Attack, type ItemData } from '../lib/itemInfo'
import { signed } from '../lib/format'
import { Desc, Loading } from './common'
import { InfoDialog } from './InfoDialog'

// Item do jogo (equipamento do compêndio): ícone pela categoria, os fatos que
// importam na mesa (dano, CA, propriedades, peso) e a janela com tudo.
// Ícones de item são "coisa do jogo" → Game Icons (DESIGN.md §4).

function facts(d: ItemData, attack?: Attack): [string, string][] {
  const out: [string, string][] = []
  if (attack) out.push(['Seu ataque', `${signed(attack.attackBonus)} para acertar`], ['Seu dano', `${attack.damage} ${attack.damageType}`])
  if (d.damage && !attack) out.push(['Dano', `${d.damage.damage_dice} ${d.damage.damage_type.name}`])
  if (d.two_handed_damage) out.push(['Duas mãos', `${d.two_handed_damage.damage_dice} ${d.two_handed_damage.damage_type.name}`])
  if (d.range && d.weapon_range === 'Ranged') out.push(['Alcance', dist(d.range)!])
  if (d.throw_range) out.push(['Arremesso', dist(d.throw_range)!])
  if (d.armor_class) out.push(['Classe de armadura', itemHeadline({ ...d, damage: undefined })])
  if (d.str_minimum) out.push(['Força mínima', String(d.str_minimum)])
  if (d.stealth_disadvantage) out.push(['Furtividade', 'desvantagem'])
  if (d.weight) out.push(['Peso', `${d.weight} lb`])
  if (d.cost) out.push(['Preço', `${d.cost.quantity} ${d.cost.unit}`])
  return out
}

// O conteúdo da janela de um item (também serve para a ficha).
export function ItemDetails({ d, slug, attack }: { d: ItemData; slug: string; attack?: Attack }) {
  const f = facts(d, attack)
  return (
    <>
      {f.length > 0 && (
        <dl className="spec item-facts">
          {f.map(([k, v]) => <div key={k}><dt className="label">{k}</dt><dd>{v}</dd></div>)}
        </dl>
      )}
      {!!d.properties?.length && (
        <ul className="tag-list" aria-label="Propriedades">{d.properties.map((p) => <li key={p.index}>{p.name}</li>)}</ul>
      )}
      {!!d.contents?.length && (
        <>
          <h3 className="label">Dentro</h3>
          <ul className="item-contents">{d.contents.map((c) => <li key={c.item.index}><span className="num">{c.quantity}×</span>{c.item.name}</li>)}</ul>
        </>
      )}
      <Desc value={d.desc} />
      <Link to={`/compendio/${d.rarity ? 'magic-items' : 'equipment'}/${slug}`} className="small-link">Abrir no compêndio</Link>
    </>
  )
}

// Cartão de item: ícone, nome, quantidade e a linha curta. Clicar abre a janela.
export function ItemTile({ slug, name, qty = 1, attacks, kind = 'equipment', selected }: {
  slug: string; name: string; qty?: number; attacks?: Attack[]; kind?: string; selected?: boolean
}) {
  const [open, setOpen] = useState(false)
  const { data, isLoading } = useEntry(kind, slug)
  const d = data?.data as ItemData | undefined
  const attack = attacks?.find((a) => a.slug === slug)
  const icon = createElement(itemIcon(d))
  const head = itemHeadline(d, attack)
  return (
    <>
      <button type="button" className={`item-tile ${selected ? 'selected' : ''}`} onClick={() => setOpen(true)}
        aria-label={`${qty > 1 ? `${qty} ` : ''}${name}${head ? ` — ${head}` : ''}. Ver detalhes`}>
        <span className="item-tile-icon" aria-hidden>{icon}</span>
        <span className="item-tile-text">
          <strong>{qty > 1 && <span className="num">{qty}× </span>}{name}</strong>
          <small>{isLoading ? '…' : head || ' '}</small>
        </span>
      </button>
      <InfoDialog open={open} onClose={() => setOpen(false)} title={name}
        kicker={d ? [d.equipment_category?.name, d.weapon_range && `${d.weapon_range}`, d.armor_category].filter(Boolean).join(' · ') : 'Item'}
        icon={icon}>
        {d ? <ItemDetails d={d} slug={slug} attack={attack} /> : <Loading />}
      </InfoDialog>
    </>
  )
}

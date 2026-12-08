import { useEffect } from 'react'
import { type FacetOption, useFacets, useKinds } from '../../api/hooks'
import { KindIcon } from '../../components/KindIcon'
import { EQUIP_SUB_ORDER, NAV_GROUPS, SUB_NAV } from '../../lib/compendiumNav'
import { KIND_PT } from '../../lib/format'

// Barra da esquerda do compêndio (ADR 0032), no molde do menu da campanha: os tipos em grupos
// (Jogo / Personagem / Regras); o tipo escolhido abre os subtipos embaixo (árvore), com contagem.
// No celular: uma faixa de tipos que rola para o lado e, abaixo, a faixa dos subtipos.
type Props = { kind: string; sub: string; source: string; set: (param: string, value: string) => void }

export function CompendiumNav({ kind, sub, source, set }: Props) {
  const kinds = useKinds(source)
  const total = (k: string) => kinds.data?.find((x) => x.kind === k)?.total
  const all = kinds.data?.reduce((n, k) => n + k.total, 0)
  const known = new Set(NAV_GROUPS.flatMap((g) => g.kinds))
  // tipo que existe no banco mas não está nos grupos (conteúdo novo) entra em "Outros"
  const groups = [...NAV_GROUPS, { title: 'Outros', kinds: (kinds.data ?? []).map((k) => k.kind).filter((k) => !known.has(k)) }]
    .map((g) => ({ ...g, kinds: g.kinds.filter((k) => total(k)) }))
    .filter((g) => g.kinds.length > 0)
  const pick = (k: string) => set('kind', k === kind ? '' : k)
  // no celular as faixas rolam para o lado: mantém o tipo e o subtipo escolhidos à vista
  // (no computador o item já está visível e "nearest" não mexe em nada)
  useEffect(() => {
    document.querySelector('.compendium-side .side-item.active')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [kind, kinds.data])

  return (
    <aside className="compendium-side">
      <nav aria-label="Tipos do compêndio">
        <button type="button" className={`side-item ${!kind ? 'active' : ''}`} aria-current={!kind ? 'true' : undefined} onClick={() => set('kind', '')}>
          <span>Tudo</span><small>{all?.toLocaleString('pt-BR')}</small>
        </button>
        {groups.map((g) => (
          <div key={g.title} className="side-group">
            <h3 className="label">{g.title}</h3>
            <ul>
              {g.kinds.map((k) => (
                <li key={k}>
                  <button type="button" className={`side-item ${kind === k ? 'active' : ''}`} aria-current={kind === k ? 'true' : undefined}
                    aria-expanded={SUB_NAV[k] ? kind === k : undefined} onClick={() => pick(k)}>
                    <KindIcon kind={k} size={16} /><span>{KIND_PT[k] ?? k}</span><small>{total(k)?.toLocaleString('pt-BR')}</small>
                  </button>
                  {kind === k && SUB_NAV[k] && <SubList kind={k} sub={sub} source={source} set={set} className="sub-tree" />}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      {/* no celular a árvore some e os subtipos viram uma faixa própria */}
      {SUB_NAV[kind] && <SubList kind={kind} sub={sub} source={source} set={set} className="sub-strip" />}
    </aside>
  )
}

function SubList({ kind, sub, source, set, className }: Props & { className: string }) {
  const cfg = SUB_NAV[kind]
  const { data, isLoading } = useFacets(kind, source)
  const shown = sortOptions(kind, data?.[cfg.facet] ?? [], cfg.label)
  // a faixa do celular só tem o subtipo depois que as facetas chegam
  useEffect(() => {
    if (className === 'sub-strip') document.querySelector('.sub-strip .sub-item.active')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [className, sub, data])
  // título do grupo (Armas, Armaduras…) antes do primeiro subtipo de cada grupo
  const headOf = (i: number) => {
    const g = cfg.groups?.(shown[i].value)
    return g && (i === 0 || cfg.groups!(shown[i - 1].value) !== g) ? g : ''
  }

  return (
    <ul className={`sub-nav ${className}`} aria-label={`Subtipos de ${KIND_PT[kind] ?? kind}`}>
      <li>
        <button type="button" className={`sub-item ${!sub ? 'active' : ''}`} aria-current={!sub ? 'true' : undefined} onClick={() => set(cfg.param, '')}>
          <span>Todos</span>
        </button>
      </li>
      {isLoading && <li className="muted sub-loading">…</li>}
      {shown.map((o, i) => {
        const head = headOf(i)
        return (
          <li key={o.value}>
            {head && <span className="sub-group label">{head}</span>}
            <button type="button" className={`sub-item ${sub === o.value ? 'active' : ''}`} aria-current={sub === o.value ? 'true' : undefined}
              onClick={() => set(cfg.param, sub === o.value ? '' : o.value)}>
              <span>{cfg.label(o.value)}</span><small>{o.total}</small>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

// Equipamento na ordem dos grupos (armas, armaduras…); efeitos com "Cura" primeiro;
// o resto pelo rótulo em português.
function sortOptions(kind: string, opts: FacetOption[], label: (v: string) => string): FacetOption[] {
  const byLabel = (a: FacetOption, b: FacetOption) => label(a.value).localeCompare(label(b.value), 'pt-BR')
  if (kind === 'equipment') {
    const rank = (v: string) => { const i = EQUIP_SUB_ORDER.indexOf(v); return i < 0 ? 999 : i }
    return [...opts].sort((a, b) => rank(a.value) - rank(b.value) || byLabel(a, b))
  }
  if (kind === 'spells') return [...opts].sort((a, b) => Number(b.value === 'healing') - Number(a.value === 'healing') || byLabel(a, b))
  return [...opts].sort(byLabel)
}

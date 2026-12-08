import { X } from 'lucide-react'
import { type FacetOption, useFacets } from '../../api/hooks'
import { FILTER_PARAMS, formatCR } from '../../lib/compendiumFilters'
import { SUB_NAV } from '../../lib/compendiumNav'

// Filtros por tipo do compêndio (os parâmetros ficam em lib/compendiumFilters.ts).
type Props = {
  kind: string
  source: string
  values: Record<string, string>
  set: (param: string, value: string) => void
  clear: () => void
}

export function KindFilters({ kind, source, values, set, clear }: Props) {
  const { data: f } = useFacets(kind, source)
  // o subtipo da barra lateral (efeito, tipo, categoria…) se limpa lá, em "Todos"
  const own = (FILTER_PARAMS[kind] ?? []).filter((p) => p !== SUB_NAV[kind]?.param)
  if (own.length === 0) return null
  const active = own.filter((p) => values[p]).length

  return (
    <div className="kind-filters" role="group" aria-label="Filtros">
      {kind === 'spells' && (
        <>
          <Select label="Círculo" value={values.level} onChange={(v) => set('level', v)} options={f?.level}
            format={(v) => (v === '0' ? 'Truque' : `${v}º`)} />
          <Select label="Escola" value={values.school} onChange={(v) => set('school', v)} options={f?.school} />
          <Select label="Classe" value={values.class} onChange={(v) => set('class', v)} options={f?.classes} />
          <Toggle label="Concentração" on={values.concentration === '1'} onChange={(on) => set('concentration', on ? '1' : '')} />
          <Toggle label="Ritual" on={values.ritual === '1'} onChange={(on) => set('ritual', on ? '1' : '')} />
        </>
      )}
      {kind === 'monsters' && (
        <>
          {/* o tipo (dragão, humanoide…) está na barra lateral; aqui o subtipo (human, goblinoid…) */}
          <Select label="Subtipo" value={values.subtype} onChange={(v) => set('subtype', v)} options={f?.subtype} />
          <Select label="Tamanho" value={values.size} onChange={(v) => set('size', v)} options={f?.size} />
          <Select label="ND mín." value={values.cr_min} onChange={(v) => set('cr_min', v)} options={f?.cr} format={formatCR} counts={false} />
          <Select label="ND máx." value={values.cr_max} onChange={(v) => set('cr_max', v)} options={f?.cr} format={formatCR} counts={false} />
        </>
      )}
      {kind === 'magic-items' && (
        <Select label="Raridade" value={values.rarity} onChange={(v) => set('rarity', v)} options={f?.rarity} />
      )}
      {active > 0 && (
        <button type="button" className="ghost clear-filters" onClick={clear}>
          <X size={15} aria-hidden />Limpar {active === 1 ? 'filtro' : `${active} filtros`}
        </button>
      )}
    </div>
  )
}

function Select({ label, value, onChange, options, format = (v) => v, counts = true }: {
  label: string; value?: string; onChange: (v: string) => void
  options?: FacetOption[]; format?: (v: string) => string; counts?: boolean
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={value ? 'has-value' : ''}>
        <option value="">Todos</option>
        {options?.map((o) => (
          <option key={o.value} value={o.value}>{format(o.value)}{counts ? ` (${o.total})` : ''}</option>
        ))}
      </select>
    </label>
  )
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" className={`toggle ${on ? 'active' : ''}`} aria-pressed={on} onClick={() => onChange(!on)}>
      {label}
    </button>
  )
}

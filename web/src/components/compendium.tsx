import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useEntry } from '../api/hooks'
import type { Ref } from '../api/types'
import { refToPath } from '../lib/format'
import { Desc, Loading } from './common'

// Link para uma referência do SRD ({index, name, url}).
export function RefLink({ r }: { r: Ref }) {
  const to = refToPath(r.url)
  return to ? <Link to={to}>{r.name}</Link> : <span>{r.name}</span>
}

export function RefList({ refs }: { refs?: Ref[] }) {
  if (!refs?.length) return <span className="muted">—</span>
  return (
    <>
      {refs.map((r, i) => (
        <span key={r.index}>
          {i > 0 && ', '}
          <RefLink r={r} />
        </span>
      ))}
    </>
  )
}

// "Espiar" uma entrada sem sair da tela: é assim que um item na ficha
// mostra o que faz ("quando eu colocar o item, ele já diz o que faz").
// desc: o texto já veio junto (recurso de subclasse ou antecedente, sem entrada própria).
export function EntryPeek({ kind, slug, label, desc }: { kind: string; slug: string; label: string; desc?: string }) {
  const [open, setOpen] = useState(false)
  const { data, isLoading } = useEntry(kind, slug, open && !desc)
  return (
    <span className="peek">
      <button type="button" className={`peek-toggle ${open ? 'open' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronRight size={14} aria-hidden />{label}
      </button>
      {open && (
        <div className="peek-body">
          {desc && <Desc value={desc} />}
          {isLoading && <Loading />}
          {data && !desc && (
            <>
              <EntryQuickFacts kind={kind} data={data.data} />
              <Desc value={data.data.desc} />
              <Link to={`/compendio/${kind}/${slug}`} className="small-link">Abrir no compêndio</Link>
            </>
          )}
        </div>
      )}
    </span>
  )
}

// Linha curta de fatos para equipamentos (dano, CA, propriedades).
function EntryQuickFacts({ kind, data }: { kind: string; data: Record<string, unknown> }) {
  if (kind !== 'equipment') return null
  const dmg = data.damage as { damage_dice: string; damage_type: Ref } | undefined
  const ac = data.armor_class as { base: number; dex_bonus: boolean; max_bonus?: number } | undefined
  const props = data.properties as Ref[] | undefined
  return (
    <p className="muted">
      {dmg && <>Dano {dmg.damage_dice} {dmg.damage_type.name}. </>}
      {ac && <>CA {ac.base}{ac.dex_bonus ? ` + DES${ac.max_bonus ? ` (máx. ${ac.max_bonus})` : ''}` : ''}. </>}
      {props && props.length > 0 && <>Propriedades: <RefList refs={props} />.</>}
    </p>
  )
}

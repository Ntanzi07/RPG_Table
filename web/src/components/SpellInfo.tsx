import { Info } from 'lucide-react'
import { createElement, useState } from 'react'
import { Link } from 'react-router'

import { useEntry } from '../api/hooks'
import { schoolIcon } from '../lib/spellInfo'
import { SpellView } from '../pages/compendium/EntryPage'
import { Loading } from './common'
import { InfoDialog } from './InfoDialog'

// Botão "detalhes" de uma magia: abre a janela com tudo (tempo, alcance,
// componentes, duração, texto, dano por círculo). Busca só quando abre.
export function SpellDetails({ slug, name, school, level }: { slug: string; name: string; school?: string; level: number }) {
  const [open, setOpen] = useState(false)
  const { data } = useEntry('spells', slug, open)
  return (
    <>
      <button type="button" className="ghost icon spell-info-btn" aria-label={`Detalhes de ${name}`} title="Detalhes" onClick={() => setOpen(true)}>
        <Info size={16} aria-hidden />
      </button>
      <InfoDialog open={open} onClose={() => setOpen(false)} title={name}
        kicker={[level === 0 ? 'Truque' : `${level}º círculo`, school].filter(Boolean).join(' · ')}
        icon={createElement(schoolIcon(school))}>
        {data ? (
          <>
            <SpellView d={data.data} />
            <Link to={`/compendio/spells/${slug}`} className="small-link">Abrir no compêndio</Link>
          </>
        ) : <Loading />}
      </InfoDialog>
    </>
  )
}

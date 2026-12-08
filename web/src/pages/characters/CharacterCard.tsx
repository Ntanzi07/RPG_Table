import { Link } from 'react-router'
import type { CharacterPublic } from '../../api/types'
import { ClassIcon } from '../../components/ClassIcon'
import { FocusImage } from '../../components/FocusImage'
import { cropOf } from '../../lib/crop'

// Cartão de herói (Início e Fichas): o retrato em pé de fundo e a identidade
// sobre um degradê, no mesmo estilo do banner da ficha.
export function CharacterCard({ c }: { c: CharacterPublic }) {
  const cls = c.classes[0]?.class ?? ''
  return (
    <Link to={`/fichas/${c.id}`} className={`hero-tile ${c.photo ? '' : 'no-photo'}`}>
      {c.photo ? <FocusImage src={c.photo} focus={cropOf(c.photoCrop, 'tall')} /> : <span className="hero-tile-initial" aria-hidden><ClassIcon slug={cls} size={132} /></span>}
      <span className="hero-tile-shade" aria-hidden />
      <span className="hero-tile-info">
        <span className="label">{[c.raceName, c.level ? `nível ${c.level}` : ''].filter(Boolean).join(' · ') || 'ficha em branco'}</span>
        <strong>{c.name}</strong>
        <span className="hero-tile-class">{cls && <ClassIcon slug={cls} size={16} />}{c.classSummary || 'sem classe'}</span>
        <small>de {c.ownerName} · {c.campaignName || 'fora de campanha'}</small>
      </span>
    </Link>
  )
}

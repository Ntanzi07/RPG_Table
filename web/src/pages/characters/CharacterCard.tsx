import { Link } from 'react-router'
import type { CharacterPublic } from '../../api/types'

export function CharacterCard({ c }: { c: CharacterPublic }) {
  return (
    <Link to={`/fichas/${c.id}`} className="card char-card">
      <div className="avatar">{c.photo ? <img src={c.photo} alt="" /> : <span>{c.name[0]}</span>}</div>
      <div>
        <strong>{c.name}</strong>
        <div className="muted">{[c.raceName, c.classSummary].filter(Boolean).join(' · ') || 'ficha em branco'}</div>
        <small className="muted">de {c.ownerName}</small>
      </div>
    </Link>
  )
}

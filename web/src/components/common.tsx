// Peças pequenas reutilizadas pelas telas. Estilo em styles/components.css (ADR 0025).

import { Construction, LoaderCircle, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { errorMessage } from '../api/client'

export function Loading({ text = 'Carregando…' }: { text?: string }) {
  return <p className="loading" role="status"><LoaderCircle size={16} aria-hidden />{text}</p>
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null
  return <p className="error-box" role="alert"><TriangleAlert size={16} aria-hidden /><span>{errorMessage(error)}</span></p>
}

export function Warnings({ items }: { items: string[] }) {
  if (!items.length) return null
  return (
    <div className="warnings">
      <strong className="inline warn"><TriangleAlert size={16} aria-hidden />Fora da regra (o mestre decide)</strong>
      <ul>{items.map((w) => <li key={w}>{w}</li>)}</ul>
    </div>
  )
}

// Marca o que ainda vai ser construído, com a parte do roadmap.
export function Placeholder({ part, title, children }: { part: number; title: string; children?: ReactNode }) {
  return (
    <section className="placeholder">
      <h3 className="inline"><Construction size={18} aria-hidden /> {title} <small className="label">Parte {part}</small></h3>
      {children}
    </section>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  )
}

export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="page">
      <header className="page-header">
        <h1>{title}</h1>
        {actions && <div className="actions">{actions}</div>}
      </header>
      {children}
    </div>
  )
}

// Texto do SRD: "desc" pode ser string ou lista de parágrafos.
export function Desc({ value }: { value: unknown }) {
  const paras = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
  return <>{paras.map((p, i) => <p key={i} className="desc">{String(p)}</p>)}</>
}

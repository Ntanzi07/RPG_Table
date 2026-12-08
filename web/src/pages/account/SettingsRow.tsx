import type { ReactNode } from 'react'

// Uma configuração: o que é, à esquerda; o controle, à direita (no celular, embaixo).
export function SettingsRow({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="settings-row">
      <div>
        <h3>{title}</h3>
        {hint && <p className="muted">{hint}</p>}
      </div>
      <div className="settings-control">{children}</div>
    </section>
  )
}

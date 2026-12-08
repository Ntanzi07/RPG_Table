import type { LucideIcon } from 'lucide-react'
import type { KeyboardEvent, ReactNode } from 'react'

// Moldura da tela do mestre (ADR 0043): o palco (mapa ou cenário) e, ao lado, um
// painel com abas. A mesma moldura serve para a sessão e para preparar um mapa.

export type TabId = 'grupo' | 'criaturas' | 'combate' | 'mapa' | 'notas' | 'mesa'
export type PanelTab = { id: TabId; label: string; icon: LucideIcon; content: ReactNode }

export function SessionShell({ stage, tabs, tab, onTab }: {
  stage: ReactNode; tabs: PanelTab[]; tab: TabId; onTab: (t: TabId) => void
}) {
  const current = tabs.find((t) => t.id === tab) ?? tabs[0]

  // Setas trocam de aba, como manda o padrão de tablist.
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    const next = tabs[(tabs.indexOf(current) + step + tabs.length) % tabs.length]
    onTab(next.id)
    document.getElementById(`aba-${next.id}`)?.focus()
  }

  return (
    <div className="session">
      <section className="session-stage" aria-label="Palco">{stage}</section>
      <aside className="master-panel" aria-label="Painel do mestre">
        <div className="session-tabs" role="tablist" aria-label="Controles da sessão" onKeyDown={onKey}>
          {tabs.map((t) => (
            <button key={t.id} id={`aba-${t.id}`} type="button" role="tab" aria-selected={t === current} aria-controls="session-tabpanel"
              tabIndex={t === current ? 0 : -1} className={t === current ? 'active' : ''} onClick={() => onTab(t.id)}>
              <t.icon size={18} aria-hidden /><span>{t.label}</span>
            </button>
          ))}
        </div>
        <div key={current.id} id="session-tabpanel" className="session-tabpanel" role="tabpanel" aria-labelledby={`aba-${current.id}`}>
          {current.content}
        </div>
      </aside>
    </div>
  )
}

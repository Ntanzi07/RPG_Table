import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

// Janela de detalhes (item, magia, traço). <dialog> nativo com showModal():
// o navegador cuida do foco preso dentro, do Esc e de devolver o foco ao botão
// que abriu. Clicar fora (no fundo escuro) também fecha, menos com keepOpen (trabalho em andamento).
export function InfoDialog({ open, onClose, title, kicker, icon, keepOpen, children }: {
  open: boolean; onClose: () => void; title: string; kicker?: string; icon?: ReactNode; keepOpen?: boolean; children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog ref={ref} className="info-dialog"
      onClose={(e) => { if (e.target === e.currentTarget) onClose() }} // e não o de uma janela aberta dentro desta
      onClick={(e) => { if (!keepOpen && e.target === e.currentTarget) onClose() }}>
      {open && (
        <div className="info-dialog-body">
          <header>
            {icon && <span className="info-dialog-icon" aria-hidden>{icon}</span>}
            <div>
              {kicker && <span className="label">{kicker}</span>}
              <h2>{title}</h2>
            </div>
            <button type="button" className="ghost icon" aria-label="Fechar" onClick={onClose}><X size={18} aria-hidden /></button>
          </header>
          <div className="info-dialog-content">{children}</div>
        </div>
      )}
    </dialog>
  )
}

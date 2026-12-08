import { CloudFog, Flashlight } from 'lucide-react'
import type { useFogActions } from '../../../api/hooks'
import { ErrorBox } from '../../../components/common'

// Aba "Névoa" (ADR 0021). O desenho do retângulo acontece no mapa
// (MapWorkspace); aqui só se escolhe a ferramenta e as ações gerais.

export type FogTool = 'reveal' | 'cover' | null

type Props = {
  enabled: boolean
  revealedCells: number
  tool: FogTool
  onTool: (t: FogTool) => void
  action: ReturnType<typeof useFogActions>
}

export function FogPanel({ enabled, revealedCells, tool, onTool, action }: Props) {
  const run = (op: 'enable' | 'disable' | 'reveal-all' | 'cover-all') => action.mutate({ op })
  return (
    <div className="panel-form">
      <label className="check">
        <input type="checkbox" checked={enabled} disabled={action.isPending}
          onChange={(e) => { run(e.target.checked ? 'enable' : 'disable'); if (!e.target.checked) onTool(null) }} />
        Névoa ligada
      </label>
      {!enabled && <p className="muted">Ligada, a mesa só vê os quadrados que você revelar.</p>}
      {enabled && (
        <>
          <p className="muted">{revealedCells} quadrados revelados. Escolha a ferramenta e arraste um retângulo no mapa.</p>
          <div className="panel-actions">
            <button type="button" className={tool === 'reveal' ? 'active' : ''} aria-pressed={tool === 'reveal'} onClick={() => onTool(tool === 'reveal' ? null : 'reveal')}>
              <Flashlight size={16} aria-hidden />Revelar
            </button>
            <button type="button" className={tool === 'cover' ? 'active' : ''} aria-pressed={tool === 'cover'} onClick={() => onTool(tool === 'cover' ? null : 'cover')}>
              <CloudFog size={16} aria-hidden />Cobrir
            </button>
            <button type="button" className="ghost" onClick={() => run('reveal-all')}>Revelar tudo</button>
            <button type="button" className="ghost" onClick={() => confirm('Cobrir o mapa inteiro de novo?') && run('cover-all')}>Cobrir tudo</button>
          </div>
        </>
      )}
      <ErrorBox error={action.error} />
    </div>
  )
}

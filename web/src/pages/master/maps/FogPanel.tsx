import type { useFogActions } from '../../../api/hooks'
import { ErrorBox } from '../../../components/common'

// Controles da névoa (ADR 0021). O desenho do retângulo acontece no mapa
// (MapControlPage); aqui só se escolhe a ferramenta e as ações gerais.

export type FogTool = 'reveal' | 'cover' | null

type Props = {
  enabled: boolean
  revealedCells: number
  tool: FogTool
  onTool: (t: FogTool) => void
  asTable: boolean
  onAsTable: (v: boolean) => void
  action: ReturnType<typeof useFogActions>
}

export function FogPanel({ enabled, revealedCells, tool, onTool, asTable, onAsTable, action }: Props) {
  const run = (op: 'enable' | 'disable' | 'reveal-all' | 'cover-all') => action.mutate({ op })
  return (
    <fieldset>
      <legend>Névoa de guerra</legend>
      <label className="inline">
        <input type="checkbox" checked={enabled} disabled={action.isPending}
          onChange={(e) => { run(e.target.checked ? 'enable' : 'disable'); if (!e.target.checked) onTool(null) }} />
        🌫 névoa ativa {enabled && <small className="muted">({revealedCells} quadrados revelados)</small>}
      </label>
      {enabled && (
        <>
          <p className="muted">Escolha a ferramenta e arraste um retângulo no mapa.</p>
          <div className="row compact">
            <button type="button" className={tool === 'reveal' ? 'active' : ''} onClick={() => onTool(tool === 'reveal' ? null : 'reveal')}>
              🔦 Revelar
            </button>
            <button type="button" className={tool === 'cover' ? 'active' : ''} onClick={() => onTool(tool === 'cover' ? null : 'cover')}>
              🌫 Cobrir
            </button>
          </div>
          {tool && <small className="muted">ferramenta ativa: arrastar desenha (não move o mapa). Clique de novo para soltar.</small>}
          <div className="row compact">
            <button type="button" onClick={() => run('reveal-all')}>Revelar tudo</button>
            <button type="button" onClick={() => confirm('Cobrir o mapa inteiro de novo?') && run('cover-all')}>Cobrir tudo</button>
          </div>
          <label className="inline">
            <input type="checkbox" checked={asTable} onChange={(e) => onAsTable(e.target.checked)} />
            👁 prévia da mesa (ver como os jogadores)
          </label>
        </>
      )}
      <ErrorBox error={action.error} />
    </fieldset>
  )
}

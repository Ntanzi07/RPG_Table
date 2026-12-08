import { Crosshair } from 'lucide-react'
import type { MapSettings } from '../../../api/types'
import { ErrorBox, Field } from '../../../components/common'

// Aba "Grade": encaixar a grade no desenho do mapa e a regra de distância.
// O mapa do mestre mostra o ajuste na hora; a mesa só muda ao salvar.
type Props = {
  s: MapSettings
  set: <K extends keyof MapSettings>(k: K, v: MapSettings[K]) => void
  cols: number
  rows: number
  aligning: boolean
  onAlign: () => void
  dirty: boolean
  saving: boolean
  error: unknown
  onSave: () => void
  onUndo: () => void
}

export function GridPanel({ s, set, cols, rows, aligning, onAlign, dirty, saving, error, onSave, onUndo }: Props) {
  // campo vazio ou zero no meio da digitação não pode virar grade de 0px
  const size = (v: string) => { const n = Number(v); if (n >= 10) set('gridSize', n) }
  return (
    <form className="panel-form" onSubmit={(e) => { e.preventDefault(); onSave() }}>
      <label className="check"><input type="checkbox" checked={s.showGrid} onChange={(e) => set('showGrid', e.target.checked)} />Mostrar a grade</label>
      <Field label={`Quadrado: ${s.gridSize} px`} hint={`${cols} × ${rows} quadrados no mapa`}>
        <input type="range" min={20} max={200} step={0.5} value={s.gridSize} onChange={(e) => size(e.target.value)} />
      </Field>
      <button type="button" className={aligning ? 'active' : ''} aria-pressed={aligning} onClick={onAlign}>
        <Crosshair size={16} aria-hidden />{aligning ? 'Clique num cruzamento…' : 'Alinhar com um clique'}
      </button>
      <p className="muted small-note">Aproxime o mapa antes de clicar: fica mais preciso.</p>
      <div className="panel-three">
        <Field label="Tamanho"><input key={s.gridSize} type="number" min={10} step="any" defaultValue={s.gridSize} onBlur={(e) => size(e.target.value)} /></Field>
        <Field label="Desvio X"><input type="number" step="any" value={s.gridOffsetX} onChange={(e) => set('gridOffsetX', Number(e.target.value))} /></Field>
        <Field label="Desvio Y"><input type="number" step="any" value={s.gridOffsetY} onChange={(e) => set('gridOffsetY', Number(e.target.value))} /></Field>
      </div>
      <Field label="Pés por quadrado"><input type="number" min={1} value={s.feetPerCell} onChange={(e) => set('feetPerCell', Number(e.target.value))} /></Field>
      <Field label="Diagonal">
        <select value={s.diagonal} onChange={(e) => set('diagonal', e.target.value as '5e' | 'alt')}>
          <option value="5e">padrão 5e (cada diagonal vale 1)</option>
          <option value="alt">alternada (5-10-5)</option>
        </select>
      </Field>
      <Field label="Nome do mapa"><input value={s.name} onChange={(e) => set('name', e.target.value)} /></Field>
      <div className="panel-actions">
        <button type="submit" disabled={!dirty || saving}>{dirty ? 'Salvar ajustes' : 'Salvo'}</button>
        {dirty && <button type="button" className="ghost" onClick={onUndo}>Desfazer</button>}
      </div>
      <ErrorBox error={error} />
    </form>
  )
}

import { ImagePlus, LoaderCircle, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { IMAGE_ACCEPT, imageProblem } from '../lib/image'

// Retrato do personagem em moldura 4:5. Escolher uma imagem chama onPick com o
// arquivo; quem usa decide se envia na hora (ficha) ou depois (criador).
// `preview`: URL local de um arquivo ainda não enviado (criada por quem usa);
// `src`: a imagem já salva.
export function PortraitPicker({ src, preview, name, editable = true, busy, error, onPick, onRemove }: {
  src?: string
  preview?: string
  name: string
  editable?: boolean
  busy?: boolean
  error?: string
  onPick?: (f: File) => void
  onRemove?: () => void
}) {
  const inputId = useId()
  const [problem, setProblem] = useState<string>()

  function pick(f?: File) {
    if (!f) return
    const p = imageProblem(f)
    if (p) return setProblem(p)
    setProblem(undefined)
    onPick?.(f)
  }

  const shown = preview ?? src
  return (
    <div className="portrait">
      <div className="portrait-frame">
        {shown ? <img src={shown} alt={`Retrato de ${name || 'personagem'}`} /> : (
          <span className="portrait-empty" aria-hidden>{name?.trim()?.[0]?.toUpperCase() || '?'}</span>
        )}
        {busy && <span className="portrait-busy"><LoaderCircle size={22} aria-hidden /></span>}
      </div>
      {editable && (
        <div className="portrait-actions">
          <label htmlFor={inputId} className="button">
            <ImagePlus size={16} aria-hidden />{shown ? 'Trocar retrato' : 'Escolher retrato'}
          </label>
          <input id={inputId} type="file" accept={IMAGE_ACCEPT} hidden
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
          {preview && onRemove && (
            <button type="button" className="ghost icon" aria-label="Tirar o retrato escolhido" onClick={onRemove}>
              <Trash2 size={16} aria-hidden />
            </button>
          )}
        </div>
      )}
      {(problem || error) && <p className="error portrait-error" role="alert">{problem ?? error}</p>}
    </div>
  )
}

import { Eye, EyeOff } from 'lucide-react'
import { useId, useState } from 'react'

// Campo de senha com o olho de mostrar/esconder.
// isNew: senha que está sendo criada (o navegador sugere uma e mostra o mínimo).
export function PasswordField({ label, value, onChange, isNew }: {
  label: string; value: string; onChange: (v: string) => void; isNew?: boolean
}) {
  const id = useId()
  const [show, setShow] = useState(false)
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-box">
        <input id={id} type={show ? 'text' : 'password'} value={value} required minLength={isNew ? 4 : undefined}
          autoComplete={isNew ? 'new-password' : 'current-password'} aria-describedby={isNew ? `${id}-hint` : undefined}
          onChange={(e) => onChange(e.target.value)} />
        <button type="button" className="ghost icon" aria-label={show ? 'Esconder senha' : 'Mostrar senha'} onClick={() => setShow(!show)}>
          {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      </div>
      {isNew && <small id={`${id}-hint`} className="muted">mínimo 4 caracteres</small>}
    </div>
  )
}

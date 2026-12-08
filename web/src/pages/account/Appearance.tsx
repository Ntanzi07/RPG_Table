import { useSettings, type Settings, type Theme } from '../../lib/settings'
import { SettingsRow } from './SettingsRow'

const THEMES: { id: Theme; name: string; desc: string }[] = [
  { id: 'dark', name: 'Escuro', desc: 'O padrão do site.' },
  { id: 'black', name: 'Preto', desc: 'Fundo preto, bom para telas OLED.' },
  { id: 'midnight', name: 'Meia-noite', desc: 'Escuro azulado.' },
  { id: 'light', name: 'Claro', desc: 'Fundo claro, bom de dia.' },
  { id: 'parchment', name: 'Pergaminho', desc: 'Claro e quente, como papel.' },
  { id: 'auto', name: 'Automático', desc: 'Claro ou escuro, como no aparelho.' },
]
const TEXT: [Settings['text'], string][] = [['normal', 'Normal'], ['large', 'Grande'], ['larger', 'Maior']]
const MOTION: [Settings['motion'], string][] = [['normal', 'Normais'], ['reduce', 'Desligadas']]

export function AppearanceSection() {
  const { settings, change } = useSettings()
  return (
    <>
      <p className="muted">Vale só neste aparelho e muda na hora.</p>
      <fieldset className="theme-picker">
        <legend>Tema</legend>
        {THEMES.map((t) => (
          <label key={t.id} className={`option-card theme-card ${settings.theme === t.id ? 'active' : ''}`}>
            {/* amostra nas cores do próprio tema (tokens.css) */}
            <span className="theme-swatch" aria-hidden>
              {(t.id === 'auto' ? ['dark', 'light'] : [t.id]).map((x) => <span key={x} data-theme={x}><b>Aa</b><i /><i /></span>)}
            </span>
            <span className="theme-name">
              <input type="radio" name="theme" checked={settings.theme === t.id} onChange={() => change({ theme: t.id })} />
              <span><strong>{t.name}</strong><small className="option-desc">{t.desc}</small></span>
            </span>
          </label>
        ))}
      </fieldset>
      <SettingsRow title="Tamanho do texto" hint="Aumenta as letras e os botões do site todo.">
        <Choice label="Tamanho do texto" options={TEXT} value={settings.text} onChange={(text) => change({ text })} />
      </SettingsRow>
      <SettingsRow title="Animações" hint="As transições curtas entre telas e janelas.">
        <Choice label="Animações" options={MOTION} value={settings.motion} onChange={(motion) => change({ motion })} />
      </SettingsRow>
    </>
  )
}

function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map(([id, name]) => (
        <button key={id} type="button" aria-pressed={id === value} className={id === value ? 'active' : ''} onClick={() => onChange(id)}>{name}</button>
      ))}
    </div>
  )
}

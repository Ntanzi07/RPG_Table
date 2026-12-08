import { useSyncExternalStore } from 'react'

// Aparência (ADR 0046): vale por aparelho (a TV da mesa pode ser diferente do celular).
// Vira atributo no <html>; as cores de cada tema estão em styles/tokens.css. O index.html
// aplica antes de a página aparecer, com a mesma chave e os mesmos nomes daqui.
const KEY = 'rpg.settings'
export type Theme = 'auto' | 'dark' | 'black' | 'midnight' | 'light' | 'parchment'
export type Settings = { theme: Theme; text: 'normal' | 'large' | 'larger'; motion: 'normal' | 'reduce' }
const DEFAULTS: Settings = { theme: 'dark', text: 'normal', motion: 'normal' }

const light = window.matchMedia('(prefers-color-scheme: light)')
const listeners = new Set<() => void>()
let current = load()

function load(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) }
  } catch {
    return DEFAULTS
  }
}

export function applySettings() {
  const root = document.documentElement
  root.dataset.theme = current.theme === 'auto' ? (light.matches ? 'light' : 'dark') : current.theme
  root.dataset.text = current.text
  root.dataset.motion = current.motion
  // a barra do navegador no celular acompanha o fundo
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim())
}

function refresh() {
  current = load()
  applySettings()
  listeners.forEach((f) => f())
}
light.addEventListener('change', applySettings)
window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) refresh() }) // mudou em outra aba

function change(p: Partial<Settings>) {
  current = { ...current, ...p }
  try { localStorage.setItem(KEY, JSON.stringify(current)) } catch { /* sem armazenamento: vale até fechar */ }
  applySettings()
  listeners.forEach((f) => f())
}

export function useSettings() {
  const settings = useSyncExternalStore((f) => { listeners.add(f); return () => listeners.delete(f) }, () => current)
  return { settings, change }
}

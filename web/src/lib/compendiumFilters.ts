// Filtros por tipo do compêndio. Cada filtro é um parâmetro da URL
// (?school=Evocation&level=3), igual ao backend (server/internal/compendium/filters.go).
export const FILTER_PARAMS: Record<string, string[]> = {
  // effect / type / sub / category também são os subtipos da barra lateral (lib/compendiumNav.ts)
  spells: ['effect', 'level', 'school', 'class', 'concentration', 'ritual'],
  monsters: ['type', 'subtype', 'size', 'cr_min', 'cr_max'],
  'magic-items': ['category', 'rarity'],
  equipment: ['sub'],
}
export const ALL_FILTER_PARAMS = [...new Set(Object.values(FILTER_PARAMS).flat())]

// ND fracionário como no livro: 0.125 → 1/8.
export function formatCR(v: string | number): string {
  const n = Number(v)
  const frac: Record<number, string> = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' }
  return frac[n] ?? String(n)
}

// Igual ao slugify do servidor (httpapi/mesa.go): "Cidadela de Vorn" → "cidadela-de-vorn".
export function slugify(name: string): string {
  const s = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') // tira acentos
  const out = s.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return out || 'item'
}

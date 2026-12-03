// Igual ao slugify do servidor (httpapi/mesa.go): "Cidadela de Vorn" → "cidadela-de-vorn".
export function slugify(name: string): string {
  const s = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') // tira acentos
  const out = s.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return out || 'item'
}

// Para busca na tela: minúsculas e sem acento ("Câmara" acha "camara").
export const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

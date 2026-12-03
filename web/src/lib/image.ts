// Validação de imagem antes de enviar (mesmo limite do backend: POST .../photo, 5 MB).
const MAX_BYTES = 5 * 1024 * 1024
export const IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif'

// Devolve a mensagem de erro (em português) ou null se a imagem serve.
export function imageProblem(f: File): string | null {
  if (!f.type.startsWith('image/')) return 'Escolha um arquivo de imagem (JPG, PNG, WebP ou GIF).'
  if (f.size > MAX_BYTES) return 'Imagem grande demais: o limite é 5 MB.'
  return null
}

import type { ImageFocus, PhotoCrop } from '../api/types'

// Recorte do retrato, da foto (ADR 0046) e das imagens do mundo (ADR 0047). O arquivo fica inteiro; cada formato guarda o
// centro (% da imagem) e o zoom, e o FocusImage corta na hora de mostrar.
export type CropShape = keyof PhotoCrop
export const CROP_RATIO: Record<CropShape, number> = { tall: 4 / 5, square: 1, wide: 3, card: 3 / 2 } // largura / altura
export const MAX_ZOOM = 400

// Sem recorte salvo: o meio; em retrato, um pouco acima, onde costuma estar o rosto.
const MIDDLE: ImageFocus = { x: 50, y: 50, zoom: 100 }
export const FACE: ImageFocus = { x: 50, y: 35, zoom: 100 }
export const cropOf = (crop: PhotoCrop | undefined, shape: CropShape): ImageFocus => crop?.[shape] ?? (shape === 'tall' || shape === 'square' ? FACE : MIDDLE)

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

// A moldura sobre a imagem inteira, em frações dela (0 a 1). r = largura / altura da imagem.
export function cropFrame(f: ImageFocus, shape: CropShape, r: number) {
  const a = CROP_RATIO[shape]
  const w = Math.min(1, a / r) / (f.zoom / 100)
  const h = Math.min(1, r / a) / (f.zoom / 100)
  const cx = clamp(f.x / 100, w / 2, 1 - w / 2)
  const cy = clamp(f.y / 100, h / 2, 1 - h / 2)
  return { w, h, cx, cy, left: cx - w / 2, top: cy - h / 2 }
}

const round = (n: number) => Math.round(n * 10) / 10

// Move o centro e muda o zoom sem deixar a moldura sair da imagem.
export function placeCrop(shape: CropShape, r: number, cx: number, cy: number, zoom: number): ImageFocus {
  const z = Math.round(clamp(zoom, 100, MAX_ZOOM))
  const f = cropFrame({ x: cx * 100, y: cy * 100, zoom: z }, shape, r)
  return { x: round(f.cx * 100), y: round(f.cy * 100), zoom: z }
}

// Tipos e contas da câmera do mapa (separados do componente para o
// hot reload do Vite funcionar: arquivo de componente só exporta componentes).

export type View = { cx: number; cy: number; zoom: number }
export type Grid = { size: number; offsetX: number; offsetY: number; show: boolean }

// Câmera que mostra a imagem inteira dentro de uma caixa.
export function fitView(imgW: number, imgH: number, boxW: number, boxH: number): View {
  return { cx: imgW / 2, cy: imgH / 2, zoom: Math.min(boxW / imgW, boxH / imgH) || 1 }
}

import { useEffect, useState } from 'react'

// Carrega uma imagem (o Konva precisa de um HTMLImageElement pronto).
// Arquivo separado: o hot reload do Vite pede que arquivos de componente
// exportem só componentes.
export function useHTMLImage(url: string | undefined) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  useEffect(() => {
    if (!url) return
    const i = new window.Image()
    i.onload = () => setImg(i)
    i.src = url
    return () => { i.onload = null }
  }, [url])
  return url && img?.src.endsWith(url) ? img : null
}

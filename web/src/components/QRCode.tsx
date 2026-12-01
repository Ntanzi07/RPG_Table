import QR from 'qrcode'
import { useEffect, useState } from 'react'

// QR code em SVG (nítido em qualquer tamanho — inclusive num monitor grande).
export function QRCode({ value, size = 240 }: { value: string; size?: number }) {
  const [svg, setSvg] = useState('')
  useEffect(() => {
    let alive = true
    QR.toString(value, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000', light: '#fff' } })
      .then((s) => alive && setSvg(s))
    return () => { alive = false }
  }, [value])
  return <div className="qr" style={{ width: size, height: size }} role="img" aria-label={`QR code para ${value}`}
    dangerouslySetInnerHTML={{ __html: svg }} />
}

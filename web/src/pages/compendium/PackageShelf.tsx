import { ArrowRight, BookMarked, House } from 'lucide-react'
import { Link } from 'react-router'

import { useCampaign, type Source } from '../../api/hooks'
import { packageSummary } from '../../lib/packages'
import { campaignPath } from '../world/kinds'

// A entrada do compêndio (ADR 0040): um cartão por pacote da campanha. Abrir um mostra só
// o que é dele; a busca e a barra de tipos, sem pacote escolhido, olham todos.
export function PackageShelf({ packages, open }: { packages: Source[]; open: (source: string) => void }) {
  const campaign = useCampaign()
  return (
    <>
      <div className="package-shelf">
        {packages.map((p) => (
          <button key={p.source} type="button" className="card package-card" onClick={() => open(p.source)}>
            {p.source === 'mesa' ? <House size={18} aria-hidden /> : <BookMarked size={18} aria-hidden />}
            <strong>{p.title}</strong>
            <small>{packageSummary(p.kinds)}</small>
            <ArrowRight className="go" size={18} aria-hidden />
          </button>
        ))}
      </div>
      {campaign?.master && <p><Link to={`${campaignPath(campaign.id)}#pacotes`}>Escolher os pacotes de {campaign.name}</Link></p>}
    </>
  )
}

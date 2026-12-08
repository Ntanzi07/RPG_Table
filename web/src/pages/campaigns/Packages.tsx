import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'

import { usePackageActions, useSources } from '../../api/hooks'
import { ErrorBox, Loading } from '../../components/common'
import { packageSummary } from '../../lib/packages'
import { useCampaignCtx } from './ctx'

// Pacotes da campanha (ADR 0040): o que aparece no compêndio e no criador de ficha de quem
// joga aqui. O mestre liga e desliga (salva na hora); os jogadores só veem os ligados.
export function Packages() {
  const { campaign, master } = useCampaignCtx()
  const { data, isLoading, error } = useSources()
  const toggle = usePackageActions(campaign.id)
  // quem vem do compêndio (…#pacotes) cai direto aqui, quando a lista já ocupou o lugar dela
  const section = useRef<HTMLElement>(null)
  const { hash } = useLocation()
  const ready = !!data
  useEffect(() => { if (ready && hash === '#pacotes') section.current?.scrollIntoView() }, [ready, hash])
  const books = (data ?? []).filter((p) => p.source !== 'mesa' && (master || p.enabled))

  return (
    <section id="pacotes" ref={section}>
      <h2>Pacotes</h2>
      <p className="muted">
        {master
          ? 'Os pacotes ligados aparecem no compêndio e no criador de ficha desta campanha. Desligar não muda as fichas que já usam algo do pacote.'
          : 'O que vale nesta campanha, no compêndio e no criador de ficha. Quem escolhe é o mestre.'}
      </p>
      {isLoading && <Loading />}
      <ErrorBox error={error ?? toggle.error} />
      <ul className="plain package-list">
        {books.map((p) => {
          const base = p.source === 'srd-5.1'
          const text = (
            <span>
              <strong>{p.title}</strong>
              <small className="muted">{base && 'base, sempre ligado · '}{packageSummary(p.kinds)}</small>
            </span>
          )
          return (
            <li key={p.source}>
              {master ? (
                <label>
                  <input type="checkbox" checked={p.enabled} disabled={base}
                    onChange={(e) => toggle.mutate({ source: p.source, on: e.target.checked })} />
                  {text}
                </label>
              ) : text}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

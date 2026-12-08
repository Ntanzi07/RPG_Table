import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'

import { useCharacters } from '../../api/hooks'
import { Page } from '../../components/common'
import { CharacterCard } from '../characters/CharacterCard'
import { KINDS, byPosition, entryPath, sectionPath } from '../world/kinds'
import { useCampaignCtx } from './ctx'
import { Members } from './Members'
import { Packages } from './Packages'

// /campanhas/:cid — visão geral: o resumo, uma porta para cada seção do mundo
// (com algumas entradas de amostra), os heróis, os participantes e os pacotes.
export function CampaignOverview() {
  const { campaign, world } = useCampaignCtx()
  const cid = campaign.id
  const heroes = useCharacters()
  const mine = (heroes.data ?? []).filter((h) => h.campaignId === cid)

  return (
    <Page title={campaign.name} back={{ to: '/campanhas', label: 'Trocar de campanha' }}>
      {campaign.summary && <p className="lead">{campaign.summary}</p>}

      <div className="section-doors">
        {KINDS.map(({ kind, Icon, plural }) => {
          const own = world.filter((e) => e.kind === kind)
          // amostra: lugares de cima e lore em ordem; o resto, pelo nome
          const sample = (kind === 'lore' || kind === 'event' ? [...own].sort(byPosition)
            : [...own].filter((e) => kind !== 'place' || !e.parentId).sort((a, b) => a.title.localeCompare(b.title))).slice(0, 3)
          return (
            <section key={kind} className="card section-door">
              <Link to={sectionPath(cid, kind)} className="section-door-head">
                <Icon aria-hidden />
                <span className="label">{plural}</span>
                <strong>{own.length}</strong>
                <ArrowRight className="go" aria-hidden />
              </Link>
              {sample.length > 0 ? (
                <ul>{sample.map((e) => <li key={e.id}><Link to={entryPath(cid, e.slug)}>{e.title}</Link></li>)}</ul>
              ) : <p className="muted">nada ainda</p>}
            </section>
          )
        })}
      </div>

      <section>
        <h2>Heróis</h2>
        {heroes.data && mine.length === 0 && <p className="muted">Nenhum herói nesta campanha ainda. Na ficha, escolha a campanha em que o personagem joga.</p>}
        <div className="grid">{mine.map((c) => <CharacterCard key={c.id} c={c} />)}</div>
      </section>

      <Members />
      <Packages />
    </Page>
  )
}

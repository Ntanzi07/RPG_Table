import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'

import { useCampaignActions, useCharacters } from '../../api/hooks'
import { ErrorBox, Page } from '../../components/common'
import { CharacterCard } from '../characters/CharacterCard'
import { KINDS, byPosition, entryPath, sectionPath } from '../world/kinds'
import { useCampaignCtx } from './ctx'

// /campanhas/:cid — visão geral: o resumo, uma porta para cada seção do mundo
// (com algumas entradas de amostra) e os heróis que jogam nela.
export function CampaignOverview() {
  const { campaign, world, master } = useCampaignCtx()
  const cid = campaign.id
  const heroes = useCharacters()
  const act = useCampaignActions()
  const mine = (heroes.data ?? []).filter((h) => h.campaignId === cid)

  return (
    <Page title={campaign.name} back={{ to: '/campanhas', label: 'Campanhas' }} actions={master && !campaign.active && (
      <button type="button" className="primary" disabled={act.activate.isPending}
        onClick={() => confirm(`Tornar "${campaign.name}" a campanha ativa? A mesa, os mapas e a tela de jogo passam a ser os dela.`) && act.activate.mutate(cid)}>
        Tornar ativa
      </button>
    )}>
      {campaign.summary && <p className="lead">{campaign.summary}</p>}
      <ErrorBox error={act.activate.error} />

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
    </Page>
  )
}

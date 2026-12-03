import { Link } from 'react-router'
import { useCredits } from '../api/hooks'
import { Loading, Page } from '../components/common'

// /creditos — atribuição exigida pela licença CC-BY do SRD.
export function CreditsPage() {
  const { data, isLoading } = useCredits()
  return (
    <Page title="Créditos e licenças">
      {isLoading ? <Loading /> : <pre className="pre card">{data}</pre>}
      {/* Ícones do jogo (DESIGN.md §4): CC BY 3.0 exige atribuição. */}
      <section className="card">
        <h3>Ícones</h3>
        <p>
          Ícones do jogo de <a href="https://game-icons.net" target="_blank" rel="noreferrer">game-icons.net</a>,
          por Lorc, Delapouite e colaboradores, sob licença{' '}
          <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>.
          Ícones de interface: <a href="https://lucide.dev" target="_blank" rel="noreferrer">Lucide</a> (ISC).
        </p>
      </section>
    </Page>
  )
}

export function NotFoundPage() {
  return (
    <Page title="Página não encontrada">
      <p>Esse caminho não leva a lugar nenhum. <Link to="/">Voltar ao início</Link></p>
    </Page>
  )
}

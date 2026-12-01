import { Link } from 'react-router'
import { useCredits } from '../api/hooks'
import { Loading, Page } from '../components/common'

// /creditos — atribuição exigida pela licença CC-BY do SRD.
export function CreditsPage() {
  const { data, isLoading } = useCredits()
  return (
    <Page title="Créditos e licenças">
      {isLoading ? <Loading /> : <pre className="pre card">{data}</pre>}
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

import { Link } from 'react-router'
import { Page, Placeholder } from '../../components/common'

// /mestre — painel de quem está mestrando.
export function MasterPage() {
  return (
    <Page title="Painel do mestre">
      <div className="row">
        <div className="card">
          <h3>Mapas</h3>
          <p>Enviar imagens, ajustar o grid e escolher o que aparece na mesa.</p>
          <Link to="/mestre/mapas" className="button">Abrir</Link>
        </div>
        <Placeholder part={10} title="Sessão ao vivo">
          <ul>
            <li>Quem está conectado</li>
            <li>Câmera da mesa (zoom/posição) controlada daqui</li>
          </ul>
        </Placeholder>
      </div>
      <div className="row">
        <div className="card">
          <h3>Conteúdo da mesa</h3>
          <p>Raças, subclasses, antecedentes, itens, magias, monstros e talentos da campanha.</p>
          <Link to="/mestre/conteudo" className="button">Abrir</Link>
          <p className="muted">Importar Open5e: Parte 8b.</p>
        </div>
        <Placeholder part={11} title="Encontros">
          <ul>
            <li>Escolher monstros do compêndio e colocar no mapa como tokens</li>
            <li>PV dos monstros durante o combate</li>
          </ul>
        </Placeholder>
      </div>
    </Page>
  )
}

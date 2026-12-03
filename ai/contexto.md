# Contexto do projeto

## O que é
Gerenciador de mesa de **D&D 5e** para o Nathan (mestre) jogar com os jogadores da mesa.
Uso pessoal, por diversão — mas deve ficar **completo e bem feito**.

## Como é usado
- Roda no **PC do Nathan (Windows)**.
- Os jogadores acessam pelo **navegador do celular/PC, no mesmo Wi-Fi** (rede local).
  Não é exposto à internet.
- Um **monitor** ligado ao PC mostra o **mapa da mesa** em tela cheia (rota `/mesa`).

## Requisitos
**Contas**
- Login com senha simples e **cadastro aberto**. O primeiro acesso cria o **admin** (Nathan), que também começa como mestre. O admin escolhe quem é o **mestre** (um por vez; pode trocar entre campanhas).
- Jogador edita só a própria ficha; todos podem ver as fichas; mestre edita tudo.

**Fichas (D&D 5e)**
- Nome, foto, raça, classe, nível, antecedente, atributos, PV, CA, deslocamento,
  perícias/salvaguardas, inventário, magias, aparência, personalidade, **história**, notas.

**Compêndio ("o livro no app")**
- Magias, monstros, itens, classes, raças com mecânica e descrição (SRD 5.1, regras de 2014).
- Escolher algo na ficha auto-preenche o resto; itens/magias mostram o que fazem.
- Conteúdo que falta: cadastrado pela mesa (só mecânica + resumo próprio). Ver ADR 0012.

**Mundo**
- Lore próprio do Nathan (ex.: dimensão **Nysara Hell**); mapas criados por ele.
  Nomes da Wizards podem ser renomeados — o foco é brincar.

**Mapa da mesa** (controlado pelo mestre; o monitor só exibe)
- Upload de imagem de mapa; **grid quadriculado** ajustável.
- **Zoom/posição** da câmera controlados pelo mestre.
- **Tokens** (personagens com foto, NPCs, monstros) arrastáveis.
- **Mover token mostrando a distância** (em pés; 1 quadrado = 5 ft), visível na mesa.
- **Névoa de guerra**: mestre revela áreas; na mesa a névoa é opaca, para o mestre semitransparente.
- **Sem rolagem de dados** — dados são físicos, na mesa.

## Stack
- **Backend:** Go 1.24+, `net/http` padrão, WebSocket para o tempo real.
- **Banco:** PostgreSQL.
- **Frontend:** React + Vite (TypeScript), `react-konva` planejado para o mapa. PWA.
- **Entrega:** Docker Compose (`web` nginx + `api` Go + `db` Postgres) num notebook Linux.
- **Divisão de canais:** REST para cadastros (fichas, contas, uploads);
  WebSocket só para o estado ao vivo da mesa.

## Ideia central do tempo real
O **estado do mapa vive no servidor**. A tela do mestre envia comandos
(mover token, revelar célula, mudar câmera); o servidor aplica, salva e
transmite para todos. A tela `/mesa` só renderiza. Para não-mestres, o servidor
filtra tokens escondidos.

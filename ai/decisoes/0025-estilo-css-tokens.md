# 0025 — Estilo: CSS puro com tokens, dividido por camada

- **Status:** Aceita
- **Data:** 2026-12-01

## Contexto
Começo da etapa de design. O front tinha um `index.css` provisório (156 linhas, classes
globais, `system-ui`, claro/escuro automático, acento laranja) que não segue o `ai/DESIGN.md`.
Era preciso escolher como organizar o estilo daqui para a frente.

## Opções consideradas
- **CSS puro + tokens:** variáveis do DESIGN.md em `:root`, arquivos por camada. Zero dependência,
  e as classes que as telas já usam (`card`, `row`, `muted`…) continuam valendo — a base nova muda
  a cara de tudo sem reescrever JSX. Contra: nomes de classe globais (risco de colisão).
- **CSS Modules:** escopo por componente, sem dependência (Vite suporta). Contra: exige reescrever
  todos os `className` agora.
- **Tailwind:** rápido de iterar. Contra: dependência nova, JSX poluído, e o DESIGN.md já é um
  sistema pequeno de tokens que CSS puro expressa bem.

## Decisão
CSS puro (escolha do Nathan). Estrutura em `web/src/styles/`, importada por `index.css`:
- `tokens.css` — cores, fontes, espaçamentos, raio, duração (só variáveis).
- `base.css` — reset, tipografia, links, foco, `prefers-reduced-motion`.
- `components.css` — botões, campos, cards, ficha técnica (`.spec`), badges, avisos, tabelas.
- `layout.css` — moldura do app (menu lateral/topo), página, grades.
- `screens.css` — ajustes de telas específicas (mapa, mundo, convite…).

Regras: cor sempre por token (nunca hex solto fora do `tokens.css`); tema **só escuro**
(`color-scheme: dark`); fontes Space Grotesk + JetBrains Mono pelo Google Fonts no `index.html`;
ícones de interface com `lucide-react`.

## Consequências
- Telas existentes melhoram só com a fundação; o ajuste fino vem tela por tela.
- Classes globais: novas classes de componente usam nomes específicos para evitar colisão.
- Google Fonts precisa de internet no aparelho; sem internet cai para fontes do sistema
  (`font-display: swap`). Hospedar as fontes localmente fica como ideia se isso incomodar na LAN.

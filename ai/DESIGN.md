# DESIGN.md — RPG_Table

Conceito: **"ficha técnica + grimório glitch"**. Interface limpa e técnica, sobre fundo escuro. A personalidade vem das cores e das imagens, não da animação.

Referências: tabela de atributos estilo "spec sheet" (rótulo mono pequeno + número grande e fino, grade com linhas finas), tipografia e layout da Rejouice, paleta e clima da capa Adult Swim Singles 2016. A capa é só inspiração de clima: não copiar a arte.

---

## 1. Cores

### 1.1 Base (interface)
Neutras, sempre presentes.

| Token | Hex | Uso |
|---|---|---|
| `--bg` | `#0E0E10` | fundo geral |
| `--surface` | `#17171A` | cards, painéis, ficha |
| `--line` | `#2A2A2F` | bordas e linhas finas da grade (1px) |
| `--text` | `#EDEDED` | títulos, números, texto principal |
| `--text-muted` | `#8A8A93` | rótulos, texto secundário |

### 1.2 Paleta de arte (identidade)
Inspirada na capa. **Sem significado fixo.** Usar só em ilustrações, retratos, mapas e detalhes decorativos.

| Token | Hex |
|---|---|
| `--art-pink` | `#F4A6B0` |
| `--art-cobalt` | `#2F3BD6` |
| `--art-teal` | `#1FA88A` |
| `--art-red` | `#E8434B` |

### 1.3 Status (funcional)
Cada cor tem **um único significado** no jogo. Usar só em componentes (barra de PV, badge, alerta).

| Token | Hex | Significado |
|---|---|---|
| `--status-danger` | `#E5484D` | dano, perigo, PV baixo |
| `--status-heal` | `#46A758` | cura, sucesso |
| `--status-magic` | `#8E4EC6` | magia, slots de magia |
| `--status-condition` | `#FFB224` | condição/aviso (envenenado, caído…) |
| `--status-info` | `#0090FF` | info, turno atual |

### 1.4 Temas (ADR 0046)
Os valores acima são do tema Escuro, o padrão. Preto, Meia-noite, Claro e Pergaminho trocam os valores dos mesmos tokens
(`web/src/styles/tokens.css`). Nos claros, a mesa, a entrada e o texto sobre imagem continuam escuros.

### 1.5 Regras de cor
- Paleta de arte **só em arte**. Cor de status **só em componente**. Nunca misturar as duas no mesmo elemento.
- Cor de status sempre acompanhada de **ícone ou texto** (ex.: `♥ 12/42`, `☠ Envenenado`). Nunca usar a cor sozinha para comunicar algo.
- A interface é majoritariamente neutra; cor é exceção, não regra.

---

## 2. Tipografia

Duas famílias apenas (Google Fonts).

| Papel | Fonte | Pesos |
|---|---|---|
| Títulos, números grandes | **Space Grotesk** | 300 (Light) para números e títulos grandes; 400–500 para texto |
| Rótulos, dados técnicos | **JetBrains Mono** | 400–500 |

### Regras
- Rótulos em mono, **MAIÚSCULAS**, tamanho pequeno, cor `--text-muted`, com leve espaçamento entre letras. Ex.: `FORÇA`, `PV [MAX]`, `CA`.
- Valores em Space Grotesk Light, grandes, cor `--text`.
- Números que mudam (PV, CA, iniciativa) sempre com `font-variant-numeric: tabular-nums` para não "pular" na tela.
- Unidades e qualificadores entre colchetes no rótulo: `ALCANCE [M]`, `PV [MAX]`.
- Se texto longo (descrição de magia, lore) ficar cansativo em Space Grotesk, avaliar uma terceira fonte **só para corpo de texto**. Não adicionar sem necessidade.

---

## 3. Padrão "ficha técnica" (atributos)

Componente central do app. Grade de células com:
- borda fina `1px solid var(--line)`;
- rótulo mono pequeno em cima;
- valor grande e fino embaixo;
- bastante respiro interno; sem sombras, sem gradientes, sem cantos muito arredondados.

```
┌──────────────────┬──────────────────┐
│ FORÇA            │ DESTREZA         │
│ 18               │ 14               │
├──────────────────┼──────────────────┤
│ PV [MAX]         │ CA               │
│ 42               │ 16               │
└──────────────────┴──────────────────┘
```

---

## 4. Ícones

| Papel | Biblioteca | Pacote |
|---|---|---|
| Interface (fechar, buscar, configurar, setas) | Lucide | `lucide-react` |
| Coisas do jogo (armas, poções, dados, condições) | Game Icons | `react-icons` (prefixo `Gi`) |

- Estilo linear/fino, combinando com a tipografia.
- Game Icons exige **atribuição** (licença dos autores em game-icons.net) — manter uma tela/linha de créditos no app.

---

## 5. Animação

Mínima. O app fica aberto numa tela na mesa durante a sessão inteira.
- Só transições curtas (150–250ms) em troca de tela, abrir/fechar painel e rolagem de dado.
- Animar apenas `opacity` e `transform`.
- Nada de animação contínua, parallax ou efeito decorativo em loop.
- Respeitar `prefers-reduced-motion` e a opção "Animações" da conta.

---

## 6. Imagens

- Retratos, mapas e arte são onde a paleta de arte e o lado "dark, caveira, abstrato, glitch" aparecem.
- A interface ao redor das imagens fica neutra para não competir com elas.
- Arte própria ou gerada; não usar a capa do Adult Swim nem outras obras de terceiros.

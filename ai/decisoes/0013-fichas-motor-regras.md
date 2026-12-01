# 0013 — Fichas e motor de regras

- **Status:** Aceita
- **Data:** 2026-11-29

## Decisões do Nathan
| Pergunta | Escolha |
|---|---|
| Onde calcular o derivado | **Motor de regras em Go** (uma fonte da verdade; a mesa/tokens reaproveitam) |
| Fora da regra | **Avisar, não bloquear** (regras da casa; o mestre decide) |
| Visibilidade | **Resumo público, resto privado** |
| Métodos de atributos | **Rolagem (dados físicos), compra de pontos (27) e conjunto padrão** |

## Modelo
- A ficha guarda **só escolhas**: raça/sub-raça/antecedente (slugs do compêndio),
  `classes` `[{class, subclass, level}]` (JSONB, **pronto para multiclasse**),
  atributos base + `abilityAdjust` (aumentos de nível/talentos/casa), perícias escolhidas,
  inventário `[{kind, slug, qty, equipped}]`, magias, moedas, PV atual/temporário,
  `hpMaxOverride` (quem rola PV na mesa), `acBonus`, textos.
- Escalares em colunas; listas em JSONB (`00004_characters.sql`).
- **Público:** nome, foto, dono, raça, classe/nível, antecedente, história, aparência.
  **Privado (dono + mestre):** atributos, inventário, PV, magias, personalidade, notas, `computed`.

## Motor (`server/internal/rules`)
- `Compute(Sheet) Computed` — função pura; nunca falha, problemas viram `warnings`.
- **Calcula a partir dos dados**, sem `if classe == ...`:
  bônus raciais (`ability_bonuses` de raça + sub-raça), proficiências (classe + traços
  raciais + antecedente; cada proficiência tem `reference` para equipamento ou categoria),
  salvaguardas, 18 perícias, percepção passiva, PV (dado cheio no 1º nível, média depois),
  CA (armadura `armor_class` com `dex_bonus`/`max_bonus` + escudo), ataques das armas
  equipadas (acuidade, distância, versátil, proficiência), espaços de magia/CD/ataque
  pela tabela de nível da classe, recursos por nível (classe e subclasse).
- **Cache em memória** (`rules.Catalog`): os ~1.500 registros dos tipos que o motor usa
  são carregados ao subir. Calcular uma ficha não toca no banco.
  ⚠️ Quando existir conteúdo da mesa (Parte 8), o cache precisa ser atualizado ao salvar.
- Validações (viram aviso): compra de pontos (8–15, ≤27), conjunto padrão exato,
  rolagem 3–18, perícias fora da lista/excedentes, proficiência em armadura/escudo,
  atributo final > 20, conteúdo inexistente no compêndio, nível fora de 1–20.
- **Testes unitários** (`engine_test.go`) usam o SRD embutido, sem banco:
  Anão da Colina Guerreiro, Alto Elfo Mago, avisos, conteúdo desconhecido.

## Limitações conhecidas (aceitas)
- Traços que no SRD são **só texto** não entram no cálculo (ex.: Robustez Anã +1 PV/nível,
  Defesa sem Armadura do bárbaro/monge). Contorno: `hpMaxOverride` / `acBonus`.
- Multiclasse: proficiências das classes adicionais e espaços combinados não automáticos (aviso).
- Itens mágicos ainda só descritivos (não alteram CA/ataque).

## Fotos (`server/internal/uploads`)
- Disco, num volume Docker (`uploads:/data/uploads`); máx. 5 MB; tipo detectado pelos bytes
  (PNG/JPG/WEBP/GIF); nome aleatório; foto antiga apagada ao trocar e ao excluir a ficha.
- Imagem distroless roda como uid 65532 → pasta criada na imagem com `--chown` para o
  volume herdar o dono. Servidas em `GET /uploads/{name}` (depois o nginx pode servir direto).

## Rotas
`GET/POST /api/characters`, `POST /api/characters/preview` (calcula sem salvar — usado pelo
criador de ficha a cada escolha), `GET/PUT/DELETE /api/characters/{id}`,
`POST /api/characters/{id}/photo` (multipart, campo `photo`).
Resposta completa: resumo público + `sheet` (mesmo formato do PUT) + `computed`.

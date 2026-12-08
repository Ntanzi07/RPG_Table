# 0016 — Conteúdo da mesa (homebrew / "do livro")

- **Status:** Aceita (desde a ADR 0040, o conteúdo é de uma campanha, não do site inteiro)
- **Data:** 2026-11-29

## Contexto
ADR 0012: o que falta no SRD entra como **mecânica + resumo com palavras próprias +
referência de página**, privado da mesa. O Nathan cria lore própria (Nysara Hell).

## Decisões
- **Mesmo formato do SRD**: entradas `source='mesa'`, `private=true` em `compendium_entries`,
  com o JSON no formato do 5e-database. Assim motor de regras, criador guiado, busca e telas
  do compêndio funcionam **sem código novo** (testado: raça com bônus/idiomas, arma com
  acuidade/dano necrótico, subclasse com recursos por nível, monstro com bloco de estatísticas).
- Única mudança no motor: subclasses da mesa guardam `features: [{level, name, desc}]` junto
  (no SRD ficam na tabela `levels`). `Feature` ganhou `kind` para o front saber onde abrir a descrição.
- **Quem cadastra:** só quem está mestrando (`requireMaster`). Todos os logados veem
  (raças/itens precisam aparecer no criador de ficha).
- **Tipos suportados:** raças, sub-raças, subclasses, antecedentes, equipamentos, itens mágicos,
  magias, monstros, talentos, condições. **Classes não** (estrutura de níveis grande demais
  para formulário; reavaliar se precisar).
- **Slug** gerado do nome (sem acentos), fixo depois de criado (fichas apontam para ele).
  **Mesmo slug que o SRD = regra da casa**: a versão da mesa vale (GetEntry/cache preferem a mesa);
  apagar restaura a versão do SRD no cache. A API avisa (`overridesSrd`).
- **Cache do motor sincronizado** a cada criar/editar/apagar (resolve o ⚠️ da ADR 0013).
- **Front**: formulários desenhados a partir de esquemas (`web/src/pages/master/mesa/schemas.ts`:
  campos + `toData`). Os valores do formulário vão junto em `data._form` → editar é recarregar
  esse objeto, sem "desconverter" o JSON do SRD.
- Rotas: `POST /api/compendium/mesa`, `PUT/DELETE /api/compendium/mesa/{id}`;
  busca aceita `source=mesa`. Telas: `/mestre/conteudo`, `/mestre/conteudo/novo/:kind`,
  `/mestre/conteudo/:kind/:slug/editar`; entrada mostra selo "📖 página" e botão Editar.

## Consequências
- Entradas criadas fora do formulário (ex.: via API) não têm `_form`: a edição abre vazia.
- Open5e fica para a Parte 8b (mapeamento de formato próprio).

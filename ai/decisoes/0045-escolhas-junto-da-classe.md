# 0045 — Escolhas junto da classe e textos que ajudam a escolher

- **Status:** Aceita (muda a parte "Criador" da 0038)
- **Data:** 2026-12-08

## Contexto
A mesma escolha aparecia no resumo do nível e no passo 7, longe da classe. As opções não diziam o que mudava entre elas
(inimigo favorito era só uma lista de nomes), e antecedente e tendência não tinham descrição.

## Decisão
- **Um lugar só por escolha** (`choiceStep` em `wizard/flow.ts`). "Escolhas" virou subtela da Classe, depois de "Nível".
  O resumo do nível só mostra o que foi escolhido ou onde escolher.
- **O que depende de um passo seguinte fica nele:** aumento de atributo e talento em Atributos; especialização, perícia,
  ferramenta e idioma em Perícias; magia em Magias ou Truques; invocação em Truques (algumas pedem Eldritch Blast). Quem
  não conjura escolhe a magia do recurso em "Escolhas".
- **"Escolher" na ficha** (`?passo=escolhas`) abre no passo da primeira escolha que falta.
- **Ajuda em português, texto nosso** (`lib/choiceHelp.ts`, `lib/originInfo.ts`), como o `CLASS_INFO`: o que o recurso
  faz, o que muda em cada opção e para quem serve. A regra em inglês (ADR 0026) fica em "Ver a regra completa". Sem texto
  nosso (invocações, Pacote Original, conteúdo da mesa), aparece o do compêndio.
- **Antecedente:** cartão com quem a pessoa era; embaixo, tudo o que ele dá. **Tendência:** grade 3 × 3 com uma frase em
  cada. A ficha guarda o slug ou texto livre, e mostra o nome em português.

## Consequências
- Recurso novo do SRD com opções pede uma entrada em `choiceHelp.ts`; sem ela, funciona com o texto em inglês.

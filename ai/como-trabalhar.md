# Como trabalhar neste projeto

## Papéis
- **A IA escreve o código.** O Nathan não quer se preocupar com código linha a linha.
- **O Nathan guia a arquitetura** e quer **aprender com as decisões** no caminho.

## Fluxo de cada parte
1. Explique a parte e as **decisões envolvidas**, com alternativas e trade-offs.
2. Se houver escolha real, **pergunte** antes de implementar. Não decida sozinho
   algo que muda a arquitetura.
3. Implemente **só aquela parte**. Nada de entregar várias partes de uma vez.
4. **Teste antes de entregar** (`go vet`, rodar, `curl` nos endpoints; no front, build).
5. Entregue com um resumo curto: arquivos criados/alterados e o porquê de cada decisão.
6. Atualize `ai/estado.md`, as ADRs e o roadmap do `README.md`.

## Estilo
- Conversa em **português**. Comentários no código em português, explicando o *porquê*.
- Identificadores no código em inglês (padrão Go/React).
- Preferir biblioteca padrão; cada dependência nova precisa de justificativa (vira ADR).
- Mensagens de erro da API em português (são exibidas aos jogadores).

## Sobre o Nathan
- Estudante de Engenharia de Computação, dev backend com foco em **Go**;
  também conhece Java, C++, um pouco de React.
- Prefere passos curtos, um de cada vez.
- Pede correção quando escreve em inglês.

# 6.310: a troca do serviço do rodízio e do Operacional na aba Equipes — plano

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Sonnet high executa; Opus medium revisa (só leitura).

**Objetivo:** na aba Equipes, o administrador passa a trocar também o serviço do rodízio das equipes e o Serviço Operacional, como já troca o Serviço Administrativo (6.300). Assim, a frase da 6.307.3, "Escolha outro serviço para esse papel antes de desativá-lo", passa a ser cumprível para os três papéis.

**Origem:** a revisão da 6.307.3 (I-3). Decisão do usuário de 27/12/2026 (opção A): uma entrega curta logo em seguida; se a tela passar de tirar a trava, a DESIGN desenha antes.

**Base:** a `main` depois do #876 (a 6.307.3 e a migração 0132). **Sem migração.**

## Por que agora dá

A 6.300 travou o rodízio e o operacional porque a pré-escala e o motor ainda os achavam pelo nome. Com a 6.307.1 a 6.307.3, todos os leitores passaram a usar `servico_do_papel` (`ehDoPapelSql`, `ehDeAlgumPapelSql`) e o gatilho `servico_registra_papel` saiu. A troca agora muda o que todos leem, ao mesmo tempo.

## Regras (fixas)

1. **A rota** `PUT /unidades/:u/servicos-dos-papeis` (`apps/api/src/cadastros/equipes.ts`) aceita os três papéis. Sai `MSG_PAPEL_TRAVADO` e a recusa da linha 178. Ficam como estão: só o administrador, a trava de equipes, o "voltar ao de cima" (nulo) e a recusa na raiz.
2. **O que cada papel exige do serviço novo**, além de ordinário, ativo e visível na unidade (o que já vale):
   - **rodízio:** ter os turnos A e B (a pré-escala lança as equipes neles). Texto exato, 400 em `campos.servicoId`: `O serviço do rodízio precisa ter os turnos A e B.`
   - **operacional:** nada além do que já vale.
   - **administrativo:** como hoje (sem escala e com turno A).
3. **O mesmo serviço em dois papéis** da mesma unidade é recusado. Texto exato, 400: `Este serviço já é o <NOME_DO_PAPEL> desta unidade.`
4. **O que a troca não faz:** não move alocações já gravadas. As alocações do serviço antigo continuam nele, e a pré-escala e o rodízio passam a usar o novo a partir da próxima geração. A rota não pergunta nada. A tela diz isso numa linha embaixo do botão Trocar, só nos campos do rodízio e do Operacional, com o texto exato: `As alocações já feitas continuam no serviço antigo; a próxima pré-escala usa o novo.`
5. **A tela** (`apps/web/src/componentes/configuracoes/ServicosDosPapeis.tsx`): `TROCAVEIS` passa a ter os três papéis, e sai `MUDA_DEPOIS` com a linha que o mostra. O formulário é o mesmo do Administrativo. Se a mudança passar disso e da linha da regra 4, pare e peça o desenho à PLANEJAMENTO.
6. **Os comentários** que dizem "o rodízio e o operacional só se leem até a etapa 5" (`equipes.ts:165` e o JSDoc de `ServicosDosPapeis`) são atualizados.

## Arquivos

- Alterar: `apps/api/src/cadastros/equipes.ts`, `apps/web/src/componentes/configuracoes/ServicosDosPapeis.tsx`.
- Testes:
  - `apps/api/test/servico-do-papel-rotas.test.ts`:
    - `trocaORodizio`: o administrador troca o rodízio para outro ordinário com A e B, e dá 200; depois, a 6.307.3 deixa desativar o Pronto antigo (200);
    - `rodizioSemTurnoB`: o serviço sem turno B dá 400, com o texto exato;
    - `trocaOOperacional`: 200, e a cota de saldo (`cota-de-saldo.ts`) passa a contar pelo novo;
    - `mesmoServicoEmDoisPapeis`: 400, com o texto exato;
    - `naoAdministradorNaoTroca`: continua 403;
    - o teste que esperava `MSG_PAPEL_TRAVADO` sai.
  - `apps/api/test/servico-do-papel-comportamento.test.ts`: `preEscalaUsaORodizioNovo`, que troca o rodízio e gera a pré-escala de um mês novo. As equipes saem no serviço novo, e as alocações antigas ficam onde estavam.
  - `apps/web/src/__testes__/`, no teste da aba Equipes que já cobre `ServicosDosPapeis`: os três campos têm o formulário de troca para o administrador; a linha da regra 4 aparece no rodízio e no Operacional, e não aparece no Administrativo; "Muda depois da etapa 5 da herança." não aparece mais.

## Tarefas

### Tarefa 1: a rota e a tela
- [ ] **Passo 1:** os testes acima, vistos falhar.
- [ ] **Passo 2:** a rota (regras 1 a 3), a tela (regras 4 e 5) e os comentários (regra 6).
- [ ] **Passo 3:** passam os testes de `servico-do-papel*`, `servico-pelo-papel`, `rodizio-pelo-papel`, `pre-escala*`, `cota-de-saldo`, `equipes` e o da tela.
- [ ] **Passo 4:** a RN que descreve os papéis (procure "Serviço do rodízio" em `docs/negocio/regras/`) diz que os três se trocam na aba Equipes.
- [ ] **Passo 5: commit** `6.310: a aba Equipes troca o serviço do rodízio e o Operacional`.

## Foco da revisão

- Uma seção que herda o rodízio do CBMPE e passa a ter o seu: a Escala do mês dela abre a escala certa (`comRodizio`), e a Grade põe o novo na aba Ordinário.
- "Voltar ao de cima" no rodízio de uma seção: a pré-escala volta a usar o de cima.
- Trocar o rodízio no meio de um mês com pré-escala gerada: nada some da Escala do mês, e o "Zerar escala" conta o que é do serviço novo e o que é do antigo sem erro.

Antes de enviar: `pnpm test && pnpm typecheck && pnpm build:vercel` (por arquivo, se a suíte travar).

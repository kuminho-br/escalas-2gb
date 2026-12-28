# 6.311: as sobras da 6.268.2, da 6.306.2 e da 6.309 — plano

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Sonnet high executa; Opus medium revisa (só leitura).

**Objetivo:** fechar os pontos pequenos que três entregas deixaram, cada um no seu assunto. São três: os avisos da exportação para o ESE, a conferência do mover na Estrutura e a ajuda do "?".

**Origem:** o usuário mandou planejar as sobras em 27/12/2026. Os textos novos são decisão da PLANEJAMENTO.

**Base:** a `main` depois do #876. **Sem migração.** Os arquivos não se cruzam com os da 6.310 (`cadastros/equipes.ts` e `ServicosDosPapeis.tsx`).

---

### Tarefa 1: os avisos da exportação para o ESE (sobras da 6.268.2)

**Arquivos:** `apps/api/src/ese/exportacao.ts`; testes em `apps/api/test/ese-acumulo.test.ts`.

1. **(e) e (f): o aviso da guarnição misturada, juntado e com o texto certo.**
   - Hoje sai um aviso por guarnição e por faixa, terminando em "nenhuma vai na exportação acumulada". Essa frase é falsa quando a guarnição de origem vai na acumulada por causa de outra.
   - Passa a sair **um aviso por guarnição misturada, por conjunto de origens e por turno**, com os dias juntos, em ordem.
   - Texto exato: `<H> em <dd/mm>, <dd/mm> e <dd/mm>, <turno>: as vagas foram acumuladas por militares de <origens>, e a <H> vai na exportação normal.`
     - Um dia só: `<H> em <dd/mm>, <turno>: …`
     - As datas e as origens usam o `listaDeNomes` que já existe.
   - Testes:
     - `misturadaJuntaOsDias`: 3 dias com a mesma H, as mesmas origens e o mesmo turno dão 1 aviso com os 3 dias;
     - `misturadaComOutraOrigemSeparaOAviso`: origens diferentes dão 2 avisos;
     - `misturadaNaoDizQueNenhumaVaiNaAcumulada`: a G que absorve outra H' na mesma faixa vai na acumulada, e o aviso não contradiz isso.
2. **M1: a falta da combinação quando a marca simples também falta.**
   - Hoje o texto diz `(vai como <função> enquanto não marcar)` mesmo quando a função simples também não está marcada. Nesse caso o militar fica de fora.
   - Com a simples marcada, o texto fica como está. Sem ela, termina em `(fica de fora enquanto não marcar).`
   - Teste: `combinacaoSemASimplesDizQueFicaDeFora`.
3. **M6:** o teste que faltou do Foco 2 da 6.268.2, `acumuloDaPropriaGuarnicaoNaFaixaAbsorvida`: o militar da G acumula a função da própria G numa faixa em que a G absorve a H, e a linha dele sai certa.
4. **Fora desta entrega:**
   - **M5** (o link "Marcar" sem `?unidade=`): conferido pela PLANEJAMENTO. A Escala do mês e a ficha da guarnição usam a mesma unidade escolhida (`eu.unidade`), então o link já abre o bloco certo.
   - **M2, M3 e M4:** só mudam contagens da conferência em casos raros e ficam anotados.

### Tarefa 2: o mover da Estrutura (sobras da 6.306.2)

**Arquivos:** `apps/api/src/cadastros/estrutura-nucleo.ts` (`nomesRepetidosAoMover`) e `apps/web/src/componentes/configuracoes/AcoesDaEstrutura.tsx`; testes em `apps/api/test/mover-confere-nome-na-linha.test.ts` e `apps/web/src/__testes__/estrutura.test.tsx`.

1. **A consulta mais rápida.**
   - Troque o `lateral` sobre a CTE usada duas vezes por duas CTEs:
     - `de_baixo`: os itens da subárvore, `(cadastro, lower(btrim(nome)), sigla)`;
     - `de_cima`: os itens da linha do destino.
   - Ligue as duas por `(cadastro, chave)`, o que permite um hash join.
   - O resultado, a ordem, o limite de 20 e o `total` não mudam: os 11 testes de hoje passam sem mudar.
   - Teste novo: `moverComMuitosItens`. Uma subárvore com 300 itens e um destino com 300 itens, sem repetidos, passa em menos de 2 s no banco de teste.
2. **A mensagem antiga sai ao trocar o destino.** Na janela "Mover para…", trocar a unidade de destino limpa o erro e a lista de nomes repetidos.
   - Teste no site: `trocarODestinoLimpaOErro`.

### Tarefa 3: a ajuda do "?" (sobras da 6.309 e da 6.307.3)

**Arquivos:** `apps/web/src/componentes/ajuda/TextoDeAjuda.tsx` e `apps/api/src/ajuda/textos-iniciais.ts`; testes em `apps/web/src/__testes__/texto-de-ajuda.test.tsx` e `apps/api/test/ajuda-textos-iniciais.test.ts`.

1. **O negrito não atravessa outro `**`.**
   - No regex do negrito, `.*?` passa a ser `(?:(?!\*\*).)*?`.
   - Teste `negritoNaoAtravessa`: `**Cotas ** e **Grade**` não forma um negrito só com `**` no meio. O `**Grade**` fica em negrito, e nada some.
2. **A ajuda de Turnos sem o "serviço fixo".** A linha `- Os serviços fixos do sistema (Pronto, Saldo, Expediente e JES) não mudam de nome nem de tipo.` passa a ser, com o texto exato:
   `- O serviço que cumpre um papel na unidade (o do rodízio das equipes, o Administrativo e o Operacional) não pode ser desativado e precisa ser do tipo Ordinário. O nome de qualquer serviço pode mudar.`
   - Teste: a frase nova presente, e "serviços fixos" ausente do texto de Turnos.

---

## Tarefas e commits

- [ ] **Tarefa 1:** os testes vistos falhar, a mudança, `ese-acumulo`, `ese-exportacao` e `ese-script` passando. **Commit** `6.311: os avisos da exportação para o ESE juntados e com o texto certo`.
- [ ] **Tarefa 2:** os testes vistos falhar, a mudança, `mover-confere-nome-na-linha`, `estrutura*` e `nome-unico-na-linha` passando. **Commit** `6.311: o mover da Estrutura confere mais rápido e limpa o erro ao trocar o destino`.
- [ ] **Tarefa 3:** os testes vistos falhar, a mudança, os testes da ajuda passando. **Commit** `6.311: o negrito da ajuda não atravessa outro e a ajuda de Turnos fala do papel`.

## Foco da revisão

- Um aviso juntado com dias de meses diferentes não acontece, porque a exportação é de um mês só. Mesmo assim, as datas saem em ordem.
- O recorte "Alguns dias" (6.302) junta só os dias do recorte.
- Com a consulta nova, o mover de uma unidade sem nenhum item continua sem erro.

Antes de enviar: `pnpm test && pnpm typecheck && pnpm build:vercel` (por arquivo, se a suíte travar).

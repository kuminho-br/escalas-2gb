# 6.315: um formato só para o horário, o número dos critérios e o Máximo inteiro — plano

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Sonnet high executa; Opus medium revisa (só leitura).

**Objetivo:** três acertos pequenos de tela:
- o horário do turno aparece num formato só em todo o site;
- o número do botão "Critérios de pesquisa" do Pecúlio conta só o que está no painel;
- o campo Máximo das Cotas aceita só inteiros.

**Origem:** itens 46, 39 e 86 do pool da VALIDAÇÃO, decididos pelo usuário em 27/12/2026.

**Base:** a `main` de hoje. **Sem migração.** Só o site. Não se cruza com a 6.314, a não ser em `lib/dar-funcao.ts`, que as duas tocam. Se as duas rodarem ao mesmo tempo, esta faz só a troca da função do horário nesse arquivo.

---

### Tarefa 1: um formato só para o horário (item 46)

**Regra (texto exato do formato):** `8h às 20h`.
- Sem zero à esquerda, e com "às" entre os dois horários.
- Os minutos aparecem quando houver: `7h30 às 19h30`.
- A meia-noite no fim aparece como 24h: `16h às 24h`. No início, como 0h: `0h às 8h`.
- O turno que vira o dia aparece como é: `20h às 8h`.

**Arquivos:**
- Criar `apps/web/src/lib/horario.ts`, com `export function horarioDoTurno(inicio: string, fim: string): string`, que recebe `HH:MM`. A `horarioCurto` de `lib/proximos-servicos.ts:29` já faz esse formato: mova a lógica para cá e faça a `horarioCurto` chamar a nova, ou troque as chamadas.
- Trocar em todos os lugares:
  - `componentes/efetivo-por-dia/LinhaDoTempoDaGuarnicao.tsx:27` e `:41` (a barra e as placas);
  - `PainelDaPermuta.tsx:18-22`;
  - `lib/dar-funcao.ts:27`;
  - `lib/efetivo-da-corporacao.ts:53`;
  - e o que mais o `grep` achar montando horário com `h–`, `h às` ou `padStart` de hora. Os nomes lidos pelo leitor de tela entram também.
- PDFs: os que o site gera passam ao formato novo. Os da API, se houver, ficam: liste-os no resumo, que eu decido.
- Os textos de ajuda (`textos-iniciais.ts`) que escrevem horário passam ao formato novo.

- [ ] Teste `apps/web/src/__testes__/horario.test.ts`, visto falhar: `08:00`/`20:00` → `8h às 20h`; `07:30`/`19:30` → `7h30 às 19h30`; `16:00`/`00:00` → `16h às 24h`; `00:00`/`08:00` → `0h às 8h`; `20:00`/`08:00` → `20h às 8h`. Ajuste dos testes das telas que esperavam o formato antigo. **Commit** `6.315: um formato só para o horário do turno: 8h às 20h`.

### Tarefa 2: o número dos critérios do Pecúlio (item 39)

**Arquivo:** `apps/web/src/routes/_app/peculio_.pesquisar.tsx:209` (`emUso={etiquetas.length}`).

**Regra:** o número do botão "Critérios de pesquisa (n)" conta só os critérios das três abas do painel. Não conta o "Pesquisar por" (nome, matrícula, nome completo), que fica na barra. Sem critério no painel, o botão fica sem número.

- [ ] Teste `criteriosNaoContaOPesquisarPor`, visto falhar: com um nome no "Pesquisar por" e dois critérios no painel, o botão diz "(2)". **Commit** `6.315: o número dos critérios conta só o painel`.

### Tarefa 3: o Máximo inteiro nas Cotas (item 86)

**Arquivos:** `apps/web/src/componentes/cotas/PainelDoDia.tsx:62-74` e `useRascunhoDosDias.ts:59-66` (`acertarMaximo`).

**Regra:** o campo Máximo aceita só números inteiros.
- Não deixa digitar vírgula nem ponto: o caractere é recusado ao ser digitado, e também ao colar.
- As setinhas andam de 1 em 1 (`step="1"`).
- A troca ao sair do campo continua, mas só para o máximo abaixo da reserva, como hoje. A troca do decimal pela reserva deixa de existir, porque não há mais decimal.

- [ ] Testes `maximoRecusaVirgula`, `maximoRecusaPonto`, `colarDecimalNaoEntra` e `setinhaAndaDeUm`, vistos falhar; `maximoAbaixoDaReservaContinua` passando. **Commit** `6.315: o Máximo das cotas aceita só inteiros`.

---

## Foco da revisão

- O horário com segundos (`08:00:00`), se alguma rota mandar assim: o formato tem de sair igual.
- O leitor de tela lê "8h às 20h" e não "8 h às 20 h". Confira o nome acessível da barra do Efetivo por dia.
- O campo Máximo vazio continua permitido, se hoje é.

Antes de enviar: `pnpm test && pnpm typecheck && pnpm build:vercel` (por arquivo, se a suíte travar).

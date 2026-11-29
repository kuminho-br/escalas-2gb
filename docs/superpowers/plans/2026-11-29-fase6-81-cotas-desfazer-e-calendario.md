# 6.81 Cotas: o Desfazer respeita a cota, "Dias da cota" em calendário e a auditoria com a unidade: plano de implementação

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:**
- O "Desfazer" que põe um serviço de volta passa a ser recusado quando passaria da cota. Hoje ele deixa 11 de 10.
- "Dias da cota" vira um calendário pequeno e flutuante do mês.
- A auditoria de `cota_dia` passa a guardar a unidade.

**Arquitetura:**
- O Desfazer deixa de usar `cotaJaContada: true` nos caminhos em que o serviço tinha saído da conta. Assim, passa pela mesma conferência do `escalar` (`recusaDaCota`).
- O calendário substitui a janela de linhas de hoje e grava pela rota que já existe, `PUT /cotas/:id/dias`.
- A auditoria ganha, numa migração, o ramo que acha a unidade pela `cota_id`.

**Tecnologia:** API Hono + Postgres (PGlite nos testes), React 19, Vitest + Testing Library.

**Spec:**
- As linhas de 28/11/2026 em `docs/decisoes.md`:
  - "Cotas: o \"Desfazer\" é recusado quando passaria da cota…";
  - "\"Dias da cota\" vira um calendário pequeno e flutuante do mês…";
  - a auditoria de `cota_dia` com a unidade.
- A linha 6.81 do roadmap.

## Restrições gerais

- Branch `fase6-81-cotas-desfazer-e-calendario`. Uma entrega, um PR.
- Migração `0058_auditoria_da_cota_dia.sql`: uma transação só, idempotente e sem `public.`.
- Textos fixos:
  - a recusa do Desfazer: "Não dá para desfazer: a cota de {serviço} em {mês por extenso} acabou.";
  - no topo do calendário: "Metas: {X} de {Y}". X é a soma dos mínimos dos dias. Y é o total da cota;
  - o botão: "Copiar do mês anterior";
  - o aviso ao salvar: "Dias da cota de {serviço} salvos.".
- Regras do calendário:
  - o "−" até zero tira a meta do dia, e o máximo daquele dia vai junto;
  - o máximo continua opcional e fica no mesmo controle do dia;
  - o fim de semana e o feriado da unidade aparecem marcados.
- Decisão da PLANEJAMENTO, a confirmar pelo usuário: o calendário grava ao fechar, tanto clicando fora quanto com Esc. Se a gravação der erro, ele continua aberto com a frase do servidor.
- Antes de entregar: `pnpm test && pnpm typecheck && pnpm build:vercel`.
- Execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.
- Na tela, ative a skill de design front-end (frontend-design) e confira em 1440, 768 e 390 px.

## Foco da revisão

1. **Cota de dia com máximo:** o Desfazer que levaria o dia acima do máximo também é recusado. A conferência é a mesma do `escalar`.
2. **Desfazer de uma remoção em serviço sem cota (ordinário):** não confere cota e funciona como hoje.
3. **"Copiar do mês anterior" quando o dia não existe no mês** (31 para um mês de 30 dias): o dia é ignorado, e o aviso diz quantos ficaram de fora.
4. **Metas acima do total da cota:** o calendário deixa salvar, mas "Metas: X de Y" fica âmbar. Nada impede, porque o escalante nunca é bloqueado.
5. **Fechar sem mudar nada:** não grava e não mostra aviso.

---

### Tarefa 1: o Desfazer confere a cota

**Arquivos:**
- Modificar: `apps/api/src/escala/alocacoes.ts:177` (`devolverRemocao`): tirar `cotaJaContada: true`. Se a recusa vier da cota, ela vira a frase fixa. As outras recusas continuam virando `NAO_DA_PARA_DESFAZER`.
- Modificar: `apps/api/src/efetivo/meta.ts:217` (`desfazerDesativacao`): o mesmo.
- Conferir: `desfazerResolucao`, que devolve o serviço de onde o militar saiu. Se ele usa `cotaJaContada: true`, faça o mesmo. A troca (`trocar.ts:203`) continua com `cotaJaContada: true`, porque ali o total não muda.
- Teste: `apps/api/test/desfazer-com-cota.test.ts`

- [ ] **Passo 1: os testes que falham**
  - `it('remover e desfazer com a cota livre volta o serviço')`
  - `it('remover, outro militar ocupa a cota, desfazer é recusado com "Não dá para desfazer: a cota de JES em dezembro de 2026 acabou."')`
  - `it('desfazer a desativação de uma guarnição que passaria da cota é recusado')`
  - `it('o dia com máximo também recusa o Desfazer')`
  - `it('ordinário: desfazer não confere cota')`
- [ ] **Passo 2:** rodar `pnpm --filter api test desfazer-com-cota`. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar o mesmo teste e `pnpm --filter api test`. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.81: o Desfazer não passa da cota`.

### Tarefa 2: a auditoria de cota_dia com a unidade

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0058_auditoria_da_cota_dia.sql`. Ela redefine `registrar_auditoria()` a partir da versão mais recente da função, que hoje é a da `0038`; antes, confira se nenhuma migração mais nova a redefine. Acrescente, antes do ramo do militar:
  ```sql
  if unidade is null and r ? 'cota_id' then
    select c.unidade_id into unidade from cota c where c.id = (r ->> 'cota_id')::uuid;
  end if;
  ```
- Teste: `apps/api/test/migracao-0058.test.ts`

- [ ] **Passo 1: os testes que falham**
  - `it('a 0058 roda duas vezes')`
  - `it('gravar um dia da cota registra a auditoria com a unidade da cota')`
- [ ] **Passo 2:** rodar `pnpm --filter api test migracao-0058`. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar o mesmo teste e `pnpm --filter api test`, para conferir que a auditoria das outras tabelas não muda. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.81: a auditoria dos dias da cota guarda a unidade`.

### Tarefa 3: "Dias da cota" em calendário

**Arquivos:**
- Criar: `apps/web/src/componentes/cotas/CalendarioDaCota.tsx`. É o calendário flutuante, num `Popover` que abre a partir do botão "Dias da cota".
- Modificar: `apps/web/src/routes/_app/cotas.tsx`. A janela de linhas de hoje (`linhas`, `proxima`, ~l.276 a 330) sai. O botão "Dias da cota" abre o calendário.
- Teste: `apps/web/src/__testes__/cotas.test.tsx`. Ajuste o que existe da janela de linhas e acrescente os testes abaixo.

**Como funciona:**
- **A grade do mês:** sete colunas, de segunda a domingo. O fim de semana e o feriado (da consulta de feriados da unidade, que já existe) ficam marcados. O dia com meta mostra o número.
- **O controle do dia:** clicar num dia abre, ali mesmo, o controle "− n +" do mínimo e, embaixo, o campo "Máximo" (opcional). O "−" até zero tira a meta e o máximo.
- **No topo:** "Metas: X de Y" e o botão "Copiar do mês anterior". Esse botão lê a cota do mesmo serviço no mês anterior e copia os dias que existem no mês.
- **Ao fechar** (clicar fora ou Esc): se algo mudou, grava com `PUT /cotas/:id/dias` e mostra o aviso fixo. Com erro, o calendário fica aberto e mostra a frase.
- **No celular:** o calendário ocupa a largura da tela, e cada dia tem pelo menos 44 px.

- [ ] **Passo 1: os testes que falham**
  - `it('o calendário mostra o mês com fim de semana e feriado marcados')`
  - `it('clicar no dia abre "− n +"; "+" põe a meta; "−" até zero tira a meta e o máximo')`
  - `it('"Metas: 3 de 10" acompanha as mudanças')`
  - `it('Copiar do mês anterior traz os dias e ignora os que não existem')`
  - `it('fechar grava e avisa; fechar sem mudar não grava')`
  - `it('erro ao gravar deixa o calendário aberto com a frase')`
- [ ] **Passo 2:** rodar `pnpm --filter web test cotas`. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar o mesmo teste. Esperado: PASSA. Conferir no navegador nas três larguras.
- [ ] **Passo 5:** commit `6.81: Dias da cota em calendário`.

### Entrega

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel` com saída 0.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO, com o aviso de que a 0058 deve ser aplicada no merge.

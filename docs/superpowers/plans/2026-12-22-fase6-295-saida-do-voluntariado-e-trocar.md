# 6.295 — A saída do voluntariado na ficha e a barra no Trocar (itens 256 e 257) — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task (com frontend-design:frontend-design nas telas). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dois acertos decididos pelo usuário em 22/12, que vêm dos roteiros da 6.272 e da 6.286.
1. Quem saiu do voluntariado PJES mantém o processo de entrada na ficha, apagado, com "Saiu em [data]".
2. O Trocar militar mostra a mesma barra e segue a mesma ordem do Escolher militar nas vagas de PJES e de Diária.

**Architecture:**
- Item 256: um gatilho no banco grava a data da saída, seja qual for o caminho que muda `militar.voluntario_pjes` (edição da ficha, aprovação do pedido, lote do Pecúlio, importação). A ficha lê essa data.
- Item 257: `opcoesDeTroca` deixa de passar `semExtras`, e o Trocar desenha a barra como o Escolher.

**Tech Stack:** Postgres, Hono, React e Vitest.

**Spec:** Pool da validação, itens 256 e 257 (decisões de 22/12/2026), resumidos pela VALIDAÇÃO em 22/12.

## Global Constraints

- **Migração 0126**, idempotente e sem prefixo de esquema.
  - Coluna `militar.voluntario_pjes_saiu_em date` (nula).
  - Gatilho `before update of voluntario_pjes on militar`. Quando o valor passa de true para false, grava `current_date` no fuso de Recife. Quando passa para true, volta a ser nula.
  - Preenchimento dos antigos: militar com `voluntario_pjes = false` e `voluntario_pjes_processo` não nulo recebe `voluntario_pjes_conferido_em::date` (no fuso de Recife) quando ela existir.
- O processo da saída **não** é apagado. Ao voltar, a SP preenche um processo novo, que substitui o antigo na ficha. O antigo fica só no registro de alterações, a auditoria que já existe.
- "Saiu em" aparece na Minha ficha e na ficha do militar no Pecúlio.
- O Trocar segue a regra da 6.286:
  - a barra acompanha o serviço da escolha: JES dá a barra de PJES, Diária dá a de diárias, e Pronto, Saldo e Expediente ficam sem barra;
  - a ordem "quem tirou menos primeiro" só vale quando a vaga é toda de um tipo extra;
  - vale nos livres e nos escalados do dia que aparecem para trocar de lugar;
  - o leitor de tela diz "Trocar por [nome], tirou 3 PJES".
- Não tocar em `apps/web/src/componentes/inicio/`, `componentes/voluntariado/` nem `componentes/grade/lote/`, que são da 6.294.

## Review Focus

1. Quem sai pelo **lote do Pecúlio** ou pela **importação** também ganha a data. É por isso que a data fica num gatilho, e não só na rota do pedido. O teste muda o campo por um `update` direto.
2. Quem volta (de false para true) perde o "Saiu em", e o processo novo vale.
3. Quem nunca foi voluntário (false, sem processo) não mostra "Saiu em" nem processo.
4. No Trocar, numa vaga mista (Pronto e JES), a ordem continua a de antes e só a escolha de JES mostra a barra.
5. O número de consultas do Trocar sobe no máximo uma, e só nas vagas com tipo extra. Confira nos `trafego-*`.

---

### Task 1: a data da saída (migração 0126)

**Files:**
- Create: `apps/api/banco/migracoes/0126_saida_do_voluntario_pjes.sql`
- Test: `apps/api/test/migracao-0126.test.ts`

- [ ] **Passo 1. Testes.**
  - Depois das migrações, um `update militar set voluntario_pjes = false` num voluntário grava `voluntario_pjes_saiu_em` com a data de hoje em Recife.
  - Voltar a true deixa o campo nulo.
  - Um `update` que não mexe em `voluntario_pjes` não muda o campo.
  - O preenchimento: um militar fictício com false, processo e `conferido_em` recebe a data. Sem processo, fica nulo.
  - Rodar a migração de novo não muda nada.
- [ ] **Passo 2.** Rode os testes e confira que falham.
- [ ] **Passo 3.** Escreva a migração.
  - `add column if not exists`.
  - `create or replace function` e `drop trigger if exists` antes do `create trigger`.
  - O update de preenchimento só onde `voluntario_pjes_saiu_em is null`.
- [ ] **Passo 4.** Rode `migracao-0126`, `migrar-espelho` e `checagem-do-schema` e confira que passam.
- [ ] **Passo 5.** Commit: `6.295: a data da saída do voluntariado PJES (migração 0126)`.

### Task 2: "Saiu em" na ficha

**Files:**
- Modify: a leitura da seção Voluntariado da ficha. Para o Pecúlio é `apps/api/src/cadastros/militares.ts`, por volta da linha 250, que já lê processo, conferido e em. Para a Minha ficha, siga a rota `/eu/ficha` até a mesma leitura.
- Modify: o contrato da seção Voluntariado da ficha, que ganha `saiuEm: string | null`.
- Modify: as telas `apps/web/src/componentes/minha-ficha/ConsultaDaFicha.tsx` (o cartão Voluntariado da 6.272) e a seção Voluntariado da ficha do militar no Pecúlio.
- Test: `apps/web/src/__testes__/minha-ficha.test.tsx`, `ficha-voluntariado.test.tsx` e o teste de API da ficha.

- [ ] **Passo 1. Testes.**
  - Com `voluntarioPjes: false`, `processo: '10/2026'` e `saiuEm: '2026-12-20'`, o cartão mostra "Voluntário PJES: Não" e, abaixo, o processo em texto apagado (`text-apagado`) com "Saiu em 20/12/2026".
  - Com true, mostra o processo normal, sem "Saiu em".
  - Com false e sem processo, só "Não".
- [ ] **Passo 2.** Rode os testes e confira que falham.
- [ ] **Passo 3.** Leia `voluntario_pjes_saiu_em` e desenhe nas duas telas.
- [ ] **Passo 4.** Rode os testes e confira que passam.
- [ ] **Passo 5.** Commit: `6.295: a ficha mostra o processo de quem saiu, apagado, com Saiu em`.

### Task 3: a barra no Trocar militar (item 257)

**Files:**
- Modify: `apps/api/src/escala/trocar.ts`, na linha 100. Sai `{ semExtras: true }`. Os escalados do dia, que vêm de outra lista, também levam `extrasDoMes` se a resposta do Trocar os listar com serviços.
- Modify: `apps/api/src/escala/elegibilidade.ts`. O comentário de `semExtras` muda. A opção pode ficar para outro uso ou sair, se ninguém mais a usar.
- Modify: a tela do Trocar, em `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx` (no modo Trocar) e/ou em `apps/web/src/componentes/grade/PainelDoDia.tsx` (o Trocar da Grade). Use as funções `barraDoServico`, `extrasDaEscolha` e `maximosDosExtras` da 6.286.
- Test: `apps/api/test/escolher-extras-do-mes.test.ts` (o teste "o Trocar sem a contagem" se inverte), `apps/web/src/__testes__/grade-trocar.test.tsx` e `escolher-militar-extras.test.tsx`.

- [ ] **Passo 1. Testes.**
  - API: `opcoesDeTroca` numa vaga de JES traz `extrasDoMes.pjes` em cada livre, e a ordem é quem tirou menos primeiro. Numa vaga mista (Pronto e JES), a ordem é a de antes. A consulta continua uma só.
  - Site: o Trocar mostra a barra ao lado do botão de cada livre de JES. O nome acessível é "Trocar por SOUZA, tirou 3 PJES". No Pronto, fica sem barra.
- [ ] **Passo 2.** Rode os testes e confira que falham.
- [ ] **Passo 3.** Implemente.
- [ ] **Passo 4.** Rode os testes, mais `grade-trocar`, `trocar`, `trocar-acumulando-e-em-choque` e os `trafego-*`, e confira que passam. Se algum teto de tráfego subir, diga quanto.
- [ ] **Passo 5.** Commit: `6.295: o Trocar militar com a barra de PJES e diárias`.

### Task 4: documentos e verificação

- [ ] **Docs.**
  - Uma linha em `docs/decisoes.md`, com a data 22/12/2026: "Quem saiu do voluntariado PJES mantém o processo de entrada na ficha, apagado, com Saiu em [data] (a data da saída, gravada no banco); ao voltar, o processo novo substitui o antigo. O Trocar militar mostra a barra e a ordem do Escolher militar nas vagas de PJES e Diária, pelo serviço da escolha (6.286)."
  - A RN-135 ganha a frase do "Saiu em".
  - Uma linha no LEIAME dos planos, com "em produção (#)", e a cópia deste plano.
- [ ] **Verificação.** Rode `pnpm test`, `pnpm typecheck` e `pnpm build:vercel`, mais os `migracao-*` e os `trafego-*`. Não aplique a 0126 no banco real.
- [ ] **Push** e resumo nas 8 partes, com o roteiro.

**Roteiro para a VALIDAÇÃO:**
1. A SP aprova o pedido de saída de um voluntário fictício. Na Minha ficha e na ficha do Pecúlio aparece "Voluntário PJES: Não" e, abaixo, o processo apagado com "Saiu em [hoje]".
2. Ele volta pelo pedido "Sim", com um processo novo: o processo novo aparece normal, sem "Saiu em".
3. Tirar o voluntariado pela edição do Pecúlio, ou pelo lote, também grava o "Saiu em".
4. No Trocar militar de uma vaga de JES, cada livre tem a barra de PJES ("Tirou 2 PJES em dezembro"), e quem tirou menos vem no topo. Na vaga de Diária, a barra é de diárias. Nas vagas de Pronto, Saldo e Expediente, não há barra.
5. Numa vaga com Pronto e JES, a barra aparece só na escolha de JES, e a ordem fica a de antes.

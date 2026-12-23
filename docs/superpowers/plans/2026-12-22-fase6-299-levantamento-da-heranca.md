# 6.299 — Herança e especialização, etapa 0: o levantamento (só leitura) — plano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o levantamento da etapa 0 da migração da herança.
- É um script que só lê o banco e gera um relatório para o usuário.
- O usuário usa o relatório na etapa 2, para decidir, adaptação por adaptação, se mantém ou funde no original.

**Architecture:** um script em `apps/api/scripts/`, no padrão do `separar-teste.ts`.
- A leitura é uma função testável, `levantarHeranca(c: Consulta)`, que devolve um objeto.
- Uma segunda função transforma esse objeto num arquivo Markdown legível.
- Tudo numa transação `read only`. Nada é gravado.

**Tech Stack:** TypeScript, `pg` e Vitest com o banco de teste.

**Spec:** `docs/superpowers/specs/2026-12-22-heranca-especializacao-generalizacao-design.md`, seção 9, "Etapa 0" (com as seções 5.8 e 7, para o que cada item quer dizer).

## Global Constraints

- **Rodar no banco real espera a autorização do usuário.** Ele está fora. A entrega termina com o script testado no banco de teste e o comando escrito no resumo. A PLANEJAMENTO roda depois, com a autorização.
- O script abre a transação com `set transaction read only`. Um teste confere que um `insert` dentro dela falha.
- **O relatório tem dado real**, como nomes de unidades e serviços (a escala é pública), mas nenhum militar: só contagens.
  - Ele é gravado fora do repositório, num caminho dado na linha de comando (`--saida <arquivo.md>`).
  - O padrão é `levantamento-heranca.md` na pasta atual, e `*.md` com esse nome entra no `.gitignore`.
- **Não muda nenhuma tabela nem migração.** Não há migração nesta entrega.
- Os textos do relatório seguem a linguagem do escalante, sem jargão: "cópia do serviço Saldo na 6ª SB", e não `adapta_id`.

## Review Focus

1. **Unidade sem nenhuma adaptação nem cópia.** Ela não aparece no relatório; o relatório não lista linhas vazias.
2. **Cópia de fixo com o horário diferente do CBMPE.** O relatório diz "horário diferente", com os dois horários. É o que a fusão (5.8) não faz sozinha.
3. **Nome repetido só por maiúsculas ou espaços** ("Saldo" e "saldo "). Conta como repetido, com o mesmo `lower(btrim())` que a herança usa hoje.
4. **Item desativado.** Entra no levantamento, marcado "desativado", porque a fusão também o alcança.
5. **O espelho do Laboratório.** O script recebe o esquema por parâmetro (`--esquema`, padrão `public`) e funciona no espelho.

---

### Task 1: a leitura (`levantarHeranca`)

**Files:**
- Create: `apps/api/src/heranca/levantamento.ts`
- Test: `apps/api/test/levantamento-heranca.test.ts`

**Interfaces:**
- Produces: `levantarHeranca(c: Consulta): Promise<Levantamento>`, com estas partes:
  - `copiasDosFixos: { unidade: string; servico: string; id: string; ativo: boolean; cotas: number; alocacoes: number; escalas: number; turnos: { letra: string; inicio: string; fim: string; igualAoDoCbmpe: boolean }[] }[]`. É uma por cópia de serviço fixo fora do CBMPE: `servico.fixo` verdadeiro na unidade que não é a raiz.
  - `adaptacoes: { tipo: 'servico' | 'guarnicao' | 'escala'; unidade: string; nome: string; original: string; desde: string; ate: string | null; uso: number }[]`. O `uso` conta as alocações do serviço, as alocações da escala ou as vagas da guarnição.
  - `nomesRepetidos: { cadastro: 'servico' | 'escala' | 'guarnicao' | 'funcao' | 'equipe'; unidade: string; nome: string; quantos: number }[]`. É o nome repetido na mesma unidade, ou numa unidade e numa acima dela que ela enxerga (a "mesma linha" da seção 5.3).
  - `travasDeItem: { unidade: string; assunto: string; item: string; desde: string }[]`: as travas ativas com `item_id`.
  - `reapontamentos: { cadastro: string; tabela: string; registros: number }[]`. Para cada cadastro com fusão candidata (as cópias e as adaptações), quantos registros de cada tabela que aponta para ele mudariam. As tabelas estão na seção 9 da spec.
    - A lista das tabelas não fica escrita à mão: vem de `information_schema` (as chaves estrangeiras para `servico`, `escala`, `guarnicao`, `funcao` e `equipe`).
    - Um teste confere que pelo menos as tabelas da spec estão nela.

- [ ] **Step 1:** os testes, com uma carga fictícia no banco de teste:
  - a raiz com o Saldo fixo;
  - a 6ª SB com uma cópia do Saldo que tem 2 cotas, 3 alocações e um turno com horário diferente;
  - uma adaptação de escala com 5 alocações;
  - dois serviços "Saldo" e "saldo " na mesma unidade;
  - uma trava de item ativa.
  - Conferir cada parte do `Levantamento`, os números exatos e a transação `read only`.
- [ ] **Step 2:** ver falhar. **Step 3:** implementar, com uma consulta por parte. **Step 4:** testes verdes. **Step 5:** commit.

### Task 2: o relatório e o script

**Files:**
- Create: `apps/api/src/heranca/relatorio.ts` (`relatorioDoLevantamento(l: Levantamento): string`) e `apps/api/scripts/levantar-heranca.ts`
- Modify: `.gitignore`
- Test: no mesmo arquivo de testes

O relatório é Markdown, com uma seção por parte, nesta ordem: as cópias dos fixos, as adaptações, os nomes repetidos, as travas de item e quantos registros cada fusão mudaria.
- No topo vai um resumo com os totais e a data.
- Cada adaptação tem uma linha com "Mantém / Funde" em branco, para o usuário marcar na etapa 2.

- [ ] **Step 1:** o teste do texto. Com o `Levantamento` do task 1, o relatório tem:
  - "Cópia do serviço Saldo na 6ª SB: 2 cotas, 3 alocações";
  - "horário diferente (B: 20:00–08:00 aqui, 19:00–07:00 no CBMPE)";
  - "Saldo aparece 2 vezes na 6ª SB".
- [ ] **Step 2:** ver falhar. **Step 3:** implementar. O script lê `DATABASE_URL` e `--saida` e `--esquema` da linha de comando, como os outros scripts. Rodar: `npx tsx --env-file=<arquivo .env> scripts/levantar-heranca.ts --saida <caminho>`.
- [ ] **Step 4:** rodar o script no banco de teste local e conferir o arquivo.
- [ ] **Step 5:** a documentação:
  - a linha deste plano em `docs/superpowers/plans/LEIAME.md` (já existe): "em execução" vira "em produção (#)";
  - `pnpm test && pnpm typecheck && pnpm build:vercel` verdes;
  - commit.

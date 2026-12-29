# 6.317 — Textos do "Exportar para o ESE" (concordância e hora)

> **Para quem executa:** use superpowers:executing-plans. Passos com caixas (`- [ ]`).

**Objetivo:** corrigir três falhas de texto no "Exportar para o ESE" (janela da Escala do mês e script colado no Console), achadas pela DESIGN 3 ao gravar o vídeo e conferidas pela UNIVERSIDADE em 28/12.

**Arquitetura:** só texto. Nenhuma regra, rota ou migração muda.

## Restrições

- Nomes fictícios nos testes.
- Hora sempre de Brasília/Recife (`America/Recife`), no formato `29/12/2026 às 21:40`.

## Foco da revisão

1. Um militar e um bloco: singular nos dois lugares (tela e Console).
2. Exportação gerada perto da meia-noite em UTC: a data mostrada é a de Recife (ex.: `2026-12-30T00:40:00Z` → `29/12/2026 às 21:40`).
3. Zero militares a incluir: a frase da diferença continua escondida (já é assim, `c.incluir > 0`).

---

### Tarefa 1: concordância da frase da diferença (tela)

**Arquivo:** `apps/web/src/componentes/escala-do-mes/ExportarParaOEse.tsx:165`; teste em `apps/web/src/__testes__/ese-exportacao.test.tsx`.

Hoje: `Os {plural(incluir)} a incluir ficam em {plural(blocos)}.`, que dá "Os 1 militar a incluir ficam em 1 bloco."

- [ ] Teste: conferência `tipo: 'diferenca'` com `incluir: 1, blocos: 1` mostra `1 militar a incluir fica em 1 bloco.`; com `incluir: 3, blocos: 2` mostra `3 militares a incluir ficam em 2 blocos.`
- [ ] Rodar e ver falhar.
- [ ] Tirar o "Os" e fazer o verbo concordar com `incluir` (`fica` quando 1, `ficam` nos demais). O resto da frase ("A diferença supõe…") fica igual.
- [ ] Rodar e ver passar; commit.

### Tarefa 2: hora de Brasília e plural no Console (script)

**Arquivo:** `apps/api/src/ese/script.ts` (linha 309, e a 363, onde `GERADO_EM` entra no script); teste em `apps/api/test/ese-script.test.ts`.

Hoje o Console mostra `gerado em 2026-12-29T00:40:12.000Z: 1 blocos, 1 militares.`

- [ ] Testes no script gerado:
  - `geradoEm: '2026-12-30T00:40:12.000Z'` → o texto traz `gerado em 29/12/2026 às 21:40` e não traz `T00:40`.
  - total de 1 bloco e 1 militar → `1 bloco, 1 militar.`; 2 blocos e 5 militares → `2 blocos, 5 militares.`
- [ ] Rodar e ver falhar.
- [ ] Formatar `geradoEm` no servidor, antes de entrar no script, com `Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', ... })`, no formato `dd/mm/aaaa às hh:mm`. Se já houver um formatador igual na API, usar o mesmo. `GERADO_EM` só é usado na linha 309; se outro uso aparecer, manter o ISO nele e criar uma constante nova só para o texto.
- [ ] Na linha 309, singular quando o número for 1 (`bloco`/`blocos`, `militar`/`militares`), com uma função pequena dentro do script (o script roda solto no Console do ESE e não importa nada).
- [ ] Rodar e ver passar; commit.

### Fim

- [ ] `pnpm test && pnpm typecheck` (por arquivo, se a suíte inteira travar) e `pnpm build:vercel`.
- [ ] Enviar a branch `fase6-317-textos-do-ese` e o resumo à PLANEJAMENTO.

Fora desta entrega: `docs/telas/exportar-para-o-ese.md` ainda diz "Um dia só" (a tela diz "Alguns dias"); a UNIVERSIDADE acerta pelo Manual.

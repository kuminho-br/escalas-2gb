# 6.308: "Histórico de rastreio" passa a se chamar "Histórico funcional" — plano

> **Para quem executa:** use superpowers:executing-plans. Os passos usam caixas (`- [ ]`). Sonnet high executa; Opus medium revisa (só leitura).

**Objetivo:** em todo texto que o usuário lê, "rastreio" vira "histórico funcional". O nome interno (a tabela `rastreio`, as rotas `/militares/:id/rastreio/…`, os tipos e as variáveis) **não muda**.

**Por quê:** item 268 do Pool da VALIDAÇÃO, decisão do usuário de 25/12/2026: "rastreio" não tem boa conotação. As propostas da VALIDAÇÃO foram adotadas pela PLANEJAMENTO: trocar também nos documentos e manter o nome interno.

**Base:** a `main`. **Sem migração.** Só texto.

## Os textos (exatos)

| Onde | Hoje | Passa a |
|---|---|---|
| `apps/web/src/componentes/militares/Rastreio.tsx:52` (título fora da ficha nova) | `Histórico de rastreio` | `Histórico funcional` |
| `apps/web/src/componentes/militares/Rastreio.tsx:64` (o botão) | `Histórico de rastreio` | `Histórico funcional` |
| `apps/web/src/componentes/militares/ApagarMilitar.tsx:22` | `período do rastreio` / `períodos do rastreio` | `período do histórico funcional` / `períodos do histórico funcional` |
| `apps/web/src/componentes/militares/ApagarMilitar.tsx:37` | `…escalas, afastamentos, rastreio e a conta de acesso.` | `…escalas, afastamentos, histórico funcional e a conta de acesso.` |
| `apps/api/src/importacao/peculio.ts:61` (`MSG_SEM_PERIODO`) | `O militar não tem período aberto no rastreio: use "Alterar situação" na ficha.` | `O militar não tem período aberto no histórico funcional: use "Alterar situação" na ficha.` |

- Os comentários que citam o título (`Rastreio.tsx:31` e `:36`, `Identificacao.tsx:16`) passam a citar o nome novo.
- **Varredura:** procurar "rastreio" em todo texto visível do site e da API, isto é, JSX, mensagens de erro, avisos, títulos e rótulos de PDF e planilhas exportadas. Trocar o que o usuário lê e listar no resumo o que foi trocado. **Não** trocar:
  - nomes de colunas de planilha que a importação lê, porque a planilha é contrato. Se alguma tiver "rastreio", não troque: anote no resumo;
  - identificadores, rotas e SQL.
- **O PDF da ficha pessoal** (`apps/web/src/componentes/minha-ficha/FolhaDaFicha.tsx`): hoje ele não tem a seção nem a palavra. Se a varredura achar "rastreio" nele, troque. Acrescentar a seção ao PDF **não** está nesta entrega (fica para a decisão do usuário).

## Tarefas

### Tarefa 1: os textos

- [ ] Testes: os testes do site que procuram `/Histórico de rastreio/` (`apps/web/src/__testes__/militares.test.tsx`, cerca de 15 lugares) passam a procurar `/Histórico funcional/`. O teste da l.1394 passa a esperar `'2 períodos do histórico funcional'`. Teste novo `nenhumTextoDizRastreio`: monta a ficha do militar (a seção aberta) e o diálogo Apagar, e espera `queryByText(/rastreio/i)` nulo. O teste da importação do pecúlio que confere `MSG_SEM_PERIODO`, se houver, passa ao texto novo.
- [ ] Ver falhar; trocar os textos; ver passar. Commit.

### Tarefa 2: docs e verificação

- [ ] `docs/negocio/glossario.md`: o verbete passa a "Histórico funcional", com a linha "antes chamado de rastreio; no banco, a tabela `rastreio`". As regras em `docs/negocio/regras/` que dizem "rastreio" ao falar com o usuário passam ao nome novo. O Manual do usuário (`docs/manual/index.html`) é da UNIVERSIDADE: **não** mexa, e a PLANEJAMENTO avisa.
- [ ] Linha no LEIAME dos planos. `pnpm typecheck` e `pnpm build:vercel` com exit 0. Testes do site por arquivo. Revisão Opus medium (só leitura). Push. Resumo à PLANEJAMENTO.

## Foco da revisão

1. Algum "Rastreio" com maiúscula no começo de frase ou de título (por exemplo, numa coluna de tabela ou num cabeçalho de PDF).
2. Textos que vêm da API e aparecem na tela, como avisos da importação e erros 409.

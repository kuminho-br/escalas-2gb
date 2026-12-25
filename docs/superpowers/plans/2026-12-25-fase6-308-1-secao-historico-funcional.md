# 6.308.1 (urgente): a seção "Situação de hoje" da ficha passa a se chamar "Histórico funcional" — plano

> **Para quem executa:** use superpowers:executing-plans. Sonnet high executa; Opus medium revisa (só leitura).

**Objetivo:** na ficha refeita do militar (Pecúlio, Militares, Grade geral), a seção que hoje se chama **"Situação de hoje"**, no título e no sumário "Nesta ficha", passa a se chamar **"Histórico funcional"**.

**Por quê:** é o pedido do usuário de 25/12/2026, com a foto da ficha do Pecúlio. A 6.308 trocou só o botão que fica dentro da seção, mas era a seção inteira que devia ganhar o nome novo. A entrega é urgente.

**Base:** a `main`. **Sem migração.** Só texto.

## Textos (exatos)

| Onde | Hoje | Passa a |
|---|---|---|
| `apps/web/src/componentes/ficha-do-militar/FichaDoMilitar.tsx:121` (o sumário "Nesta ficha") | `Situação de hoje` | `Histórico funcional` |
| `apps/web/src/componentes/militares/Rastreio.tsx:52` (o título na ficha nova) | `Situação de hoje` | `Histórico funcional` |
| `apps/web/src/componentes/militares/Rastreio.tsx:64` (o botão que abre a linha do tempo, dentro da seção) | `Histórico funcional` | `Linha do tempo` |

- O botão muda para a seção e o botão não terem o mesmo nome. Decisão da PLANEJAMENTO.
- O quadro "Hoje", dentro da seção, não muda. O `rotulo` do `QuadroHoje` continua `Hoje` na ficha nova e `Situação de hoje` na antiga.
- O comentário de `Rastreio.tsx:36` é atualizado.

## Tarefa única

- [ ] Testes do site:
  - trocar `'Situação de hoje'` por `'Histórico funcional'` onde o teste olha **a seção ou o sumário**: `militares.test.tsx` (as linhas 168, 626-627, 1110, 1652, 1661, 1670 e 1717), `ficha-das-escalas.test.tsx:26`, `ficha-do-peculio.test.tsx:39` e `rotulo-da-lotacao-telas.test.tsx:35`, conferindo caso a caso;
  - onde o teste olha o **quadro** da ficha antiga (`rastreio.test.tsx`, a região do `QuadroHoje`), fica como está;
  - os testes que clicam no botão `/Histórico funcional/` passam a clicar em `/Linha do tempo/`;
  - o teste da 6.308 que garante que nenhum texto diz "rastreio" continua passando.
- [ ] Ver falhar, trocar os textos e ver passar. Rodar os arquivos acima. `pnpm typecheck` e `pnpm build:vercel` com exit 0. A revisão Opus medium é rápida. Linha no LEIAME dos planos. Push e resumo à PLANEJAMENTO.

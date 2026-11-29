# Plano de implementação da 6.80: "Escala dos oficiais" no menu e a árvore do cabeçalho a partir da unidade

> **Para quem executa:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas (`- [ ]`) para o acompanhamento.

**Objetivo:** dois acabamentos pequenos.
- O item "Oficiais" do menu passa a se chamar "Escala dos oficiais".
- O botão da árvore no cabeçalho passa a mostrar só a unidade em que a pessoa está e as de baixo.

**Arquitetura:** mexe só no site. O rótulo muda em `lib/modulos.ts`. A árvore do botão (`TodasAsUnidades`) recebe só o ramo da unidade de trabalho, recortado das árvores de trabalho e de consulta que o `Topo` já monta.

**Tecnologia:** React 19, Vitest + Testing Library.

**Spec:** a linha de 28/11/2026 em `docs/decisoes.md` sobre "Menu: \"Oficiais\" vira \"Escala dos oficiais\"" e a árvore do cabeçalho, e a linha 6.80 do roadmap. O motivo da mudança na árvore é que há usuários que não conseguem subir até a raiz.

## Restrições gerais

- Branch `fase6-80-menu-e-arvore`. Uma entrega, um PR, sem migração.
- **Textos fixos:**
  - no menu: "Escala dos oficiais";
  - no botão da árvore: "Ver esta unidade e as de baixo", como `aria-label`, `title` e texto no celular. É escolha da PLANEJAMENTO: o "Ver todas as unidades" de hoje deixa de ser verdade.
- **Os degraus continuam como estão:** cada degrau abre as unidades de dentro do anterior. Só muda o que o botão da árvore mostra.
- Antes de entregar: `pnpm test && pnpm typecheck && pnpm build:vercel`.
- Execução no Sonnet (high) e revisão no Opus (medium), com o modelo explícito, sem trocar no meio.

## Foco da revisão

1. **Unidade de trabalho que é "só consulta":** o ramo sai da árvore de consulta, no grupo "Só consulta".
2. **Unidade sem nenhuma de baixo:** a árvore mostra só ela, e o botão continua lá.
3. **Trocar de unidade pela árvore:** a árvore se reabre já no ramo da unidade nova, que agora é a de trabalho.

---

### Tarefa 1: o rótulo do menu

**Arquivos:**
- Modificar: `apps/web/src/lib/modulos.ts:75` (`nome: 'Oficiais'` passa a `'Escala dos oficiais'`)
- Teste: o teste do menu (`apps/web/src/__testes__/menu.test.tsx`) e os que procuram "Oficiais" pelo nome do item

- [ ] **Passo 1: o teste que falha:** `it('o menu mostra "Escala dos oficiais"')`.
- [ ] **Passo 2:** rodar o teste. Esperado: FALHA.
- [ ] **Passo 3:** implementar e ajustar os testes que procuram o nome antigo.
- [ ] **Passo 4:** rodar `pnpm --filter web test`. Esperado: PASSA.
- [ ] **Passo 5:** commit `6.80: o menu diz "Escala dos oficiais"`.

### Tarefa 2: a árvore do cabeçalho a partir da unidade

**Arquivos:**
- Criar: `ramoDe(arvore: No[], id: string): No[]` em `apps/web/src/lib/arvore-de-unidades.ts`. Devolve `[no]` com os filhos dele quando acha o nó, e `[]` quando não acha.
- Modificar: `apps/web/src/componentes/Topo.tsx:89`, que passa `trabalho={ramoDe(arvoreDeTrabalho, eu.unidade.id)}` e `consulta={ramoDe(arvoreDeConsulta, eu.unidade.id)}`.
- Modificar: `apps/web/src/componentes/TodasAsUnidades.tsx`, com o texto novo do botão.
- Teste: `apps/web/src/__testes__/arvore-do-cabecalho.test.tsx`.

- [ ] **Passo 1: os testes que falham**
  - `it('ramoDe devolve o nó e os de baixo, e [] quando não acha')`
  - `it('o botão mostra só a unidade de trabalho e as de baixo, sem a raiz')`: com a árvore CBMPE › 2º GB › 1ª SB e a unidade de trabalho "2º GB", aparecem "2º GB" e "1ª SB", e "CBMPE" não aparece.
  - `it('na unidade só de consulta, o ramo vem no grupo "Só consulta"')`
  - `it('unidade sem as de baixo mostra só ela')`
  - `it('o botão diz "Ver esta unidade e as de baixo"')`
- [ ] **Passo 2:** rodar os testes. Esperado: FALHA.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** rodar os testes. Esperado: PASSA. Conferir no navegador em 1440, 768 e 390 px.
- [ ] **Passo 5:** commit `6.80: o botão da árvore mostra a unidade e as de baixo`.

### Entrega

- [ ] Rodar `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: saída 0.
- [ ] Enviar a branch e o resumo à PLANEJAMENTO.

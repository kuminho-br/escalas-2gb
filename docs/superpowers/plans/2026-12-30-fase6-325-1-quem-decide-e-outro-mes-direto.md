# 6.325.1: só quem decide vê os botões da permuta entre seções, e o "Outro mês" direto da Grade — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar os dois Importantes que a revisão da 6.325 deixou e três menores. (A) A Grade da seção mostra a permuta entre seções sem botões que dão 403. (B) O gestor chega ao "Outro mês" sem escolher antes um colega do mês.

**Architecture:**
- Cada permuta da lista da unidade passa a trazer a unidade dela e se quem vê pode decidir. Isso é calculado na rota com uma checagem de papel por unidade distinta, e o painel e o contador seguem esse campo.
- A faixa "Agora o serviço do colega." ganha a ação "Outro mês", que abre o Registrar permuta direto no formulário da 6.325.

**Tech Stack:** API Hono + Postgres, contratos, site React + TanStack Query.

**Spec:** a revisão da 6.325 (Importantes A e B, menores 1 e 3), com as recomendações da DESENVOLVIMENTO adotadas pela PLANEJAMENTO (decisão pequena, 30/12). As regras: RN-87 e RN-88. Os planos de antes: `2026-12-30-fase6-324-chaves-das-permutas.md` e `2026-12-30-fase6-325-outro-mes-e-acertos-das-permutas.md`.

## Global Constraints

- Sem migração. Se parecer precisar, pare e avise a PLANEJAMENTO.
- Quem decide a permuta continua sendo o gestor da unidade da permuta (RN-88). Esta entrega só esconde da tela o que a API já recusa: nenhuma regra de acesso muda.
- Fora da permuta entre seções, nada muda na tela de quem já decidia.
- Textos sem jargão, "ADM" em maiúsculas, horário "8h às 20h".

## Review Focus

1. Gestor só da seção, na Grade da seção, com uma permuta entre seções pendente: sem Autorizar, Recusar, Desfazer, Exportar .docx nem Salvar o número SEI; com a frase "É do 2º GB: só a gestão dele autoriza ou desfaz."; fora do contador "aguardando aprovação".
2. Gestor da unidade de cima na Grade dela, com "Unidades subordinadas": vê os botões e a conta, como hoje.
3. Gestor das duas (da seção e da de cima), na Grade da seção: vê os botões, porque a API deixa.
4. Com a chave dos meses desligada, a faixa não tem "Outro mês"; com ela ligada, o "Outro mês" da faixa abre a janela já no formulário, sem colega escolhido.
5. Dia de um mês anterior ao do serviço que sai, com a vigência da chave dos meses entre os dois: a rota usa as chaves do mês mais cedo, como a conferência (G1). A plaquinha e a conferência dão a mesma resposta.

---

### Tarefa 1: Quem decide a permuta, na lista e no painel

**Files:**
- Modify: `pacotes/contratos/src/permutas.ts` (`Permuta` ganha dois campos)
- Modify: `apps/api/src/permutas/permutas.ts` (o `montar`/`SELECT_PERMUTAS` traz a unidade), `apps/api/src/permutas/rotas.ts` (`GET /unidades/:u/permutas` preenche `podeDecidir`)
- Modify: `apps/web/src/componentes/permutas/PainelDaPermuta.tsx`, `apps/web/src/componentes/permutas/ModoPermutas.tsx` (o contador)
- Test: `apps/api/test/permutas-quem-decide.test.ts` (novo), `apps/web/src/__testes__/permutas-quem-decide.test.tsx` (novo)

**Interfaces:**
- `Permuta` ganha:
  - `unidade: { id: string; sigla: string }`: a unidade da permuta (`p.unidade_id`), em todas as leituras;
  - `podeDecidir?: boolean`: só a lista da unidade preenche. É `true` quando quem vê tem GESTAO na unidade da permuta hoje.
- Na rota da lista, faça uma checagem `temPapel(..., GESTAO, hojeRecife())` por unidade distinta das permutas, e não uma por permuta. Normalmente é uma ou duas.

**Comportamento:**
- O painel decide pelos botões com `const decide = permuta.podeDecidir ?? gestor`. Assim, quem abre a permuta por outro caminho, sem `podeDecidir`, continua como hoje.
- Sem `decide`, o painel mostra uma frase no lugar da que diz quem autoriza ou desfaz:
  - se a permuta é da unidade da Grade, "Quem autoriza ou desfaz é o gestor da unidade.", que é a frase de hoje;
  - se é de outra, "É do <sigla>: só a gestão dele autoriza ou desfaz."
- Exportar .docx e Salvar o número SEI seguem o mesmo `decide` nas permutas de outra unidade, porque a API dá 403.
- O contador "aguardando aprovação" do modo permutas conta só as pendentes com `podeDecidir !== false`.

- [ ] **Step 1: Escrever os testes que falham.**
  - API: a lista da seção traz a permuta entre seções com `unidade.sigla` da de cima e `podeDecidir: false` para o gestor só da seção. A lista da de cima traz `podeDecidir: true` para o gestor dela. O gestor das duas recebe `true` nas duas listas. As permutas da própria seção trazem `podeDecidir: true` para o gestor da seção.
  - Site: escreva um caso para cada ponto do Review Focus 1 a 3.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.** Confira os tetos de consultas e de bytes de `trafego-efetivo-e-permutas`, e acrescente nele a medida da lista da unidade (menor 3 da revisão).
- [ ] **Step 4: Rodar e ver passar.** Rode também os vizinhos: `permutas`, `permutas-entre-secoes`, `permutas-acertos-6-325`, `minhas-permutas`, `trafego-efetivo-e-permutas`; e no site, `permutas-grade`, `grade-permuta` e `grade-unidades-de-baixo`.
- [ ] **Step 5: Commit**: `6.325.1: só quem decide vê os botões da permuta (a de outra unidade diz de quem é)`.

### Tarefa 2: O "Outro mês" direto da faixa da Grade

**Files:**
- Modify: `apps/web/src/routes/_app/grade.tsx` (a ação na `FaixaDaGrade` da etapa do colega)
- Modify: `apps/web/src/componentes/permutas/RegistrarPermuta.tsx` e `OutroMes.tsx` (abrir já no formulário)
- Test: `apps/web/src/__testes__/permutas-outro-mes.test.tsx` (casos novos)

**Comportamento:**
- Na etapa "Agora o serviço do colega.", a Grade consulta `consultaOutroMes(sai, null, unidade)`.
- Com `ligada: true`, a faixa ganha a ação "Outro mês", ao lado de Cancelar. No computador, ela abre o Registrar permuta sem colega e já no formulário do outro mês. Use uma prop nova `abrirNoOutroMes?: boolean`.
- O resto é igual à 6.325: escolher o serviço preenche o colega, e "Voltar" leva à busca pelo nome.
- No celular, a janela já abre antes do colega. Lá, a ação faz o mesmo: abre a janela no formulário.
- Sem a chave, enquanto carrega ou com erro, a faixa fica como hoje.

- [ ] **Step 1: Escrever os testes que falham.** Escreva dois casos:
  - "sem a chave, a faixa não tem Outro mês";
  - "com a chave, Outro mês da faixa abre a janela no formulário, sem colega".
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.** Ative a skill frontend-design. Use os tokens do tema e alvo de toque de `max-sm:h-11`.
- [ ] **Step 4: Rodar e ver passar.** Rode também `permutas-grade`, `grade-permuta`, `permutas-duas-no-dia`, `guarda-de-estilo` e `tema-escuro`. Fotografe a faixa e a janela, no desktop e no celular, com dados fictícios.
- [ ] **Step 5: Commit**: `6.325.1: o Outro mês direto da faixa da Grade`.

### Tarefa 3: As chaves do mês mais cedo na rota do outro mês

**Files:**
- Modify: `apps/api/src/permutas/permutas.ts` (`servicosDeOutroDia`)
- Test: `apps/api/test/permutas-outro-mes.test.ts` (casos novos)

**Comportamento:**
- Com um dia de mês **anterior** ao do serviço que sai, `ligada` e os motivos usam as chaves do mês do dia, que é o mais cedo (G1, como a conferência). Isso custa uma leitura de parâmetros a mais, só nesse caso.
- Se a chave dos meses estiver desligada nesse mês, a rota responde `MSG_MESES_DESLIGADA`.
- Com um dia de mês seguinte, nada muda.

- [ ] **Step 1: Escrever os testes que falham.** Escreva dois casos:
  - a chave dos meses ligada só a partir de fevereiro; o serviço que sai é de 05/02, e o dia escolhido é 28/01. A rota responde 400 com `MSG_MESES_DESLIGADA`, e a conferência recusa;
  - com a chave das seções ligada e a dos meses desligada na unidade de cima, entre seções, a rota responde `ligada: false` (menor 3 da revisão).
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar e ver passar.** Rode também `permutas-chaves` e `permutas-entre-secoes`.
- [ ] **Step 5: Commit**: `6.325.1: o outro mês segue as chaves do mês mais cedo`.

### Tarefa 4: Fechamento

- [ ] Peça a revisão do diff inteiro ao Opus (medium), com o modelo explícito. Corrija os Críticos e os Importantes, cada um com um teste visto falhar antes.
- [ ] Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Se a suíte inteira travar, rode os arquivos tocados e os vizinhos, um por um, e diga isso no resumo. Rode também `textos-adm`, `so-consulta` e `levantamento-heranca`.
- [ ] Envie à PLANEJAMENTO a branch `fase6-325-1-quem-decide-e-outro-mes-direto` e o resumo. O resumo diz:
  - o que foi feito por tarefa;
  - os desvios do plano;
  - as decisões pequenas;
  - os testes;
  - o que fica para decidir.

# 6.220: as pendências antigas do site, conferidas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Conferir uma a uma as pendências do grupo "Site" de `docs/pendencias.md` (achadas em novembro), consertar as que ainda existem e tirar da lista as que já não se reproduzem.

**Architecture:** O método vale para cada item:
1. Escreva um teste que reproduza o que a pendência descreve.
2. Se o teste passa na main de hoje, o defeito já não existe. O teste fica como guarda, e o item sai da lista com "já não se reproduz (6.220)".
3. Se o teste falha, conserte e o item sai da lista.

**Tech Stack:** React + TanStack Query, Vitest.

**Spec:** `docs/pendencias.md`, grupo "Site". O item "fechar o diálogo de criação descarta o que foi digitado sem perguntar" fica fora: a spec `docs/superpowers/specs/2026-11-20-limpeza-da-fase-3-design.md` já o tirou do escopo (8 telas, ganho pequeno).

## Global Constraints

- **Nada muda em quem é escalado nem em regra.** O que for regra ou decisão vira pergunta à PLANEJAMENTO e não é feito.
- **Textos novos sem jargão.** A frase da sessão expirada é exatamente: "A sua sessão terminou. Entre de novo com o seu e-mail e a sua senha para continuar."
- Sem migração. Sem tocar nos arquivos da 6.219, que estão com a DESENVOLVIMENTO 2: `grade/`, `efetivo/` e `escala/` da API.
- Um commit por item.

## Review Focus

1. **O teste que "passa na main" tem de reproduzir a pendência de fato.** Um teste que passa porque não exercita o caso não prova nada: confira que ele falharia com o defeito descrito.
2. **O Esc do menu do celular** não pode fechar uma janela aberta por cima.
3. **"Incluir serviço…" que espera a confirmação** não pode quebrar o fluxo de teclado da lista.

### Task 1: Os itens do grupo "Site"

**Files:** conforme cada item. Test: um teste por item, no arquivo da tela de cada um. Modify: `docs/pendencias.md`, tirando cada item resolvido.

Os itens, com o que se espera depois:
1. **A sessão expirada numa aba aberta há dias:** a tela de entrar mostra a frase das Global Constraints.
2. **Um erro 4xx numa consulta:** a tela mostra o erro na hora, sem ficar uns 7 s em "Carregando…" (sem repetir a consulta no 4xx).
3. **Clique duplo em "Copiar"** (cotas e feriados): a mensagem não troca. O segundo clique, enquanto copia, não faz nada.
4. **Menu do celular:** fecha com Esc e leva o foco ao primeiro item ao abrir. Ao fechar, o foco volta ao botão.
5. **"Incluir serviço…":** só age ao confirmar (Enter, ou o botão), e não na simples mudança da lista.
6. **Nomes acessíveis:**
   - o X dos diálogos se chama "Fechar";
   - os campos de mínimo e máximo dizem o que são ("Mínimo", "Máximo");
   - o número da ordem tem um nome ("Posição N").
7. **"1 escalas"** vira "1 escala", com o singular onde a contagem aparece.
8. **Botão apagado quando a consulta de postos ou de tipos falha:** aparece a frase "Não deu para carregar a lista. Tente de novo." e o botão "Tentar de novo".
9. **A importação reaberta** começa limpa, sem o resultado anterior.
10. **A linha de turno recriada** quando o mesmo turno muda no servidor: some quando a pendência não se reproduz. Se se reproduzir, mande à PLANEJAMENTO o que achou antes de mexer, porque pode envolver a trava.

Ficam fora, por serem refatoração e não defeito, e continuam na lista:
- "criar ou renomear função sem pendência nem trava";
- "regras repetidas no site".

- [ ] **Step 1:** Para cada item: escreva o teste, rode na main e anote se reproduz ou não.
- [ ] **Step 2:** Conserte os que reproduzem, um commit por item.
- [ ] **Step 3:** Atualize `docs/pendencias.md`.
- [ ] **Step 4:** Rode os testes das telas tocadas, a `guarda-de-estilo`, a `guarda-de-unidades`, o tsc e o `pnpm build:vercel`.
- [ ] **Step 5:** No resumo, uma tabela com cada item e o resultado: reproduzia e foi consertado, ou já não se reproduzia.

## Roteiro para a VALIDAÇÃO

Conferir na tela só os itens consertados. A lista vem no resumo da DESENVOLVIMENTO.

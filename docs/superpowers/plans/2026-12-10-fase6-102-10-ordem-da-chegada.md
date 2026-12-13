# 6.102.10: a ordem da chegada depois do login

> **Para quem executa:** use superpowers:executing-plans. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`.

**Objetivo:** depois da animação do login, a tela inicial entra na ordem da spec. A câmera pousa na foto, e só então entram:
1. a saudação e a busca;
2. o painel de avisos, ao lado;
3. os próximos serviços, embaixo;
4. o resto da tela.

**Como é hoje:**
- `apps/web/src/lib/transicao-login/armazem.ts` publica `cartoes: true` durante o afastamento da câmera, aos 55% (`t >= z0 + 0.55 * TEMPOS.afastamento`);
- assim, o painel de avisos, as placas, os links e as cartas sobem **antes** do pouso;
- a saudação entra no pouso (`fase === 'pousou'`), e `TelaInicial.tsx` liga isso a `chegadaDaSaudacao` e `chegadaDosCartoes`;
- a câmera já pousa no quadro da foto da v4, porque mede a faixa marcada (`MARCA_DA_FAIXA`).

O que falta é só a ordem.

**Spec:** `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`, seção 3 ("A animação do login"): "Depois do pouso entram: a saudação e a busca; o painel de avisos ao lado; os próximos serviços embaixo." Ver também `docs/superpowers/specs/2026-11-20-transicao-login-design.md`.

**Branch:** `fase6-102-10-ordem-da-chegada`. Sem migração e sem API. Plano pedido pelo usuário em 10/12; vai à DESENVOLVIMENTO só com a ordem dele.

## Decisões da PLANEJAMENTO (o usuário pode corrigir)

- **A. Nada sobe antes do pouso:** `cartoes` passa a `true` só na fase `pousou`. Durante o afastamento, tudo fica escondido.
- **B. Os atrasos, contados do pouso:**

  | Grupo | Atraso |
  |---|---|
  | a saudação e a busca | 0 ms (como hoje) |
  | o painel de avisos | 150 ms |
  | os próximos serviços | 300 ms |
  | os links úteis | 450 ms |
  | as cartas | 450 ms + 135 ms por carta (a cascata de hoje) |
  | a coluna da direita (missões e publicações), a gestão à vista e o rodapé | 450 ms |

  A duração de cada entrada não muda.
- **C. Sem a animação** (quem chega por link, recarrega a página ou já está na tela): tudo aparece de uma vez, como hoje (`fase === 'parada'`).

## Review Focus

1. **Menos movimento:** nada anima, e tudo aparece no pouso.
2. **Login com erro e volta** (`fim-do-erro`): a tela não fica com cartões escondidos.
3. **Ir a outra página durante a animação** (`sumirDesde`): a tela inicial, se voltar, aparece inteira.
4. **O foco:** continua indo à saudação no pouso, como hoje.
5. **Celular:** a mesma ordem, numa coluna. O painel de avisos fica embaixo da foto e entra aos 150 ms.

---

### Task 1: a ordem

**Arquivos:**
- `apps/web/src/lib/transicao-login/armazem.ts`: a decisão A.
- `apps/web/src/componentes/inicio/TelaInicial.tsx`, `AltoDaInicial.tsx` e `estilo.css`: os atrasos da decisão B, numa variável CSS por grupo (`--atraso-da-chegada`), e não em `style` espalhado. A cascata das cartas passa a somar os 450 ms.
- Testes:
  - `apps/web/src/__testes__/cenario-do-login.test.tsx` (o armazém);
  - `apps/web/src/__testes__/inicio-v4.test.tsx` (a tela).

- [ ] **Step 1: os testes falhando.**
  - Durante o afastamento, `cartoes` é falso, inclusive depois dos 55%.
  - No `pousou`, é verdadeiro.
  - Na tela com a fase `pousou`, cada grupo tem o atraso da tabela: os avisos 150 ms, os próximos serviços 300 ms, a primeira carta 450 ms e a segunda 585 ms.
  - Review Focus 2 e 3: na fase `parada`, nada fica com `data-chegada="escondida"`.
- [ ] **Step 2:** rodar e ver falhar; implementar; ver passar.
- [ ] **Step 3:** conferir no navegador, entrando pelo login, no computador e no celular.
- [ ] **Step 4:** commit `6.102.10: a tela inicial entra na ordem da spec depois do pouso`.

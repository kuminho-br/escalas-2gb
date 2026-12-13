# 6.102.9: o som e a vibração da pessoa, no rodapé e nos gestos que faltam

> **Para quem executa:** use superpowers:executing-plans. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`.

**Objetivo:** fechar o game feel da tela inicial v4.
- A chave "Som e vibração" passa a valer **para a pessoa, em todo aparelho** (fica no servidor) e aparece também no **rodapé** da tela inicial.
- Os gestos que ainda não soam ganham som e vibração: o clique, o carimbo da missão, entrar no módulo e voltar.

**O que já existe (6.136, #520):**
- o botão com peso em todo botão, nos links úteis e nos módulos;
- o encaixe ao arrastar na Confecção de escalas;
- os sons `encaixe`, `recusa` e `abrir` em `apps/web/src/lib/sensacao.ts`;
- a chave nas Preferências (`SomEVibracao.tsx`), que hoje vale só para o aparelho (`localStorage`).

Esta entrega não refaz nada disso.

**Spec:** `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`, seções 11 ("O sistema") e 13, e o critério de aceite 10 ("a escolha da pessoa vale em outro aparelho").

**Branch:** `fase6-102-9-som-da-pessoa`. **Migração:** a próxima livre. Plano pedido pelo usuário em 10/12; vai à DESENVOLVIMENTO só com a ordem dele.

## Decisões da PLANEJAMENTO (o usuário pode corrigir)

- **A. A escolha fica na conta:** a coluna `usuario.som_e_vibracao boolean not null default false`.
  - O `/api/eu` a devolve, e `PUT /eu/preferencias` com `{ somEVibracao: boolean }` grava.
  - O `localStorage` da 6.136 passa a ser só um espelho, para o primeiro som não esperar a rede. Ao entrar, vale o da conta.
- **B. A migração não perde a escolha de quem já ligou:**
  - não há como saber no servidor quem ligou no aparelho;
  - na primeira leitura do `/api/eu` depois do deploy, se o aparelho está ligado e a conta desligada, o site grava "ligado" na conta, uma vez só (a marca `som-e-vibracao-migrado` no `localStorage`).
- **C. Os sons novos:** curtos e baixos, no mesmo estilo das `NOTAS` de hoje. A vibração segue a spec: o clique, o carimbo, o encaixe e a recusa vibram; entrar e voltar só soam.

  | Sensação | Som | Vibração |
  |---|---|---|
  | `clique` | um toque bem curto e agudo, volume 0,04 | 5 ms |
  | `carimbo` | um baque grave, 0,12 s | 20 ms |
  | `entrar` | sobe, como o `abrir`, um pouco mais longo | não |
  | `voltar` | desce, o inverso do `entrar` | não |

  - **O clique** soa só nos elementos com o botão com peso da 6.136, ao soltar.
  - **O carimbo** soa quando a missão recebe o carimbo (`Carimbo.tsx`).
  - **Entrar e voltar** soam na entrada e na volta do módulo (`EntradaNoModulo.tsx`, `volta-do-modulo`).
- **D. O texto das Preferências** muda de "Vale para este aparelho." para "Vale em todos os aparelhos em que você entrar."
- **E. No rodapé,** a chave fica na coluna "O sistema", depois da versão, com o rótulo "Som e vibração". Ela é a mesma das Preferências: mudar numa muda na outra.

## Review Focus

1. **Desligado por padrão:** a conta nova e a conta que nunca ligou não fazem som nem vibram, em nenhum aparelho.
2. **Dois aparelhos:** ligar no computador e abrir no celular: o celular soa, sem precisar ligar de novo.
3. **Falha ao gravar** (`PUT` recusado ou sem rede): a chave volta à posição anterior e aparece o aviso de erro de hoje.
4. **Menos movimento:** não muda o som. O som segue só a chave.
5. **iPhone:** sem vibração e, às vezes, mudo depois de recarregar (conhecido da 6.136). Nada quebra.

---

### Task 1: a escolha na conta

**Arquivos:**
- Migração `NNNN_som_e_vibracao_da_conta.sql`, com o próximo número livre.
- API:
  - o `/api/eu` traz `somEVibracao`;
  - `PUT /eu/preferencias` com `{ somEVibracao: boolean }`, para a própria conta, com auditoria como as outras gravações da conta.
- `pacotes/contratos`: `PreferenciasDaConta` e o campo no `Eu`.
- `apps/web/src/lib/sensacao.ts`:
  - `somEVibracaoLigados()` lê o espelho;
  - `ligarSomEVibracao(ligado)` grava o espelho e devolve a promessa do `PUT`;
  - a sincronização ao entrar (decisões A e B).
- `apps/web/src/componentes/configuracoes/SomEVibracao.tsx`: o texto da decisão D e o erro do Review Focus 3.
- Testes:
  - API: o padrão é falso; gravar e ler; outra conta não muda.
  - Site: entrar com a conta ligada liga o espelho (Review Focus 2); a migração da decisão B grava uma vez; o erro volta a chave (Review Focus 3).

- [ ] **Step 1:** os testes falhando.
- [ ] **Step 2:** implementar; ver passar.
- [ ] **Step 3:** regenerar o DER (`node docs/ferramentas/der/gerar-der.mjs`).
- [ ] **Step 4:** commit `6.102.9: o som e a vibração ficam na conta`.

### Task 2: a chave no rodapé e os sons novos

**Arquivos:**
- `apps/web/src/componentes/inicio/RodapeDaInicial.tsx`: a chave (decisão E), com o mesmo componente de chave das Preferências.
- `apps/web/src/lib/sensacao.ts`: `Sensacao` ganha `clique`, `carimbo`, `entrar` e `voltar` (decisão C).
- Onde os gestos acontecem:
  - o botão com peso (achar a classe da 6.136: `grep -rn "peso" apps/web/src/estilo.css apps/web/src/componentes/ui`);
  - `Carimbo.tsx`;
  - `EntradaNoModulo.tsx`;
  - `apps/web/src/lib/volta-do-modulo.ts`.
- Testes, em `apps/web/src/__testes__/som-e-vibracao.test.tsx`:
  - com a chave ligada, cada gesto chama `sentir` com o tipo certo;
  - desligada, nada é criado (Review Focus 1);
  - a chave do rodapé e a das Preferências mostram o mesmo estado.

- [ ] **Step 1:** os testes falhando.
- [ ] **Step 2:** implementar; ver passar.
- [ ] **Step 3:** commit `6.102.9: a chave no rodapé e os sons do clique, do carimbo, de entrar e de voltar`.

---

**Para a VALIDAÇÃO:** o volume e o timbre nunca foram ouvidos pelo usuário (spec, seção 13). O roteiro pede que ele ouça cada um e diga se algum incomoda.

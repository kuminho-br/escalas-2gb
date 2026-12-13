# 6.102.6: gestão à vista

> **Para quem executa:** use superpowers:executing-plans. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Tela:** ativar também a skill `frontend-design:frontend-design`.

**Objetivo:** na tela inicial, embaixo dos módulos, na coluna da esquerda, quatro números grandes com legenda. Em âmbar, o que pede atenção.
- **Quem tem nível de acesso** vê a "Gestão à vista" da unidade.
- **Quem não tem** vê "Você, em dezembro".

**Spec:** `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`, seção 7. **Mockup:** proposta F de `docs/telas/refatoracao/inicio-v4/`:
- no `inicio-v4.js`, a linha 251 (os números) e a 271 (o markup `d-hud e-vista`);
- no `inicio-v4.css`, as linhas 352 a 372 (`.d-hud`, `.d-nums`) e 494 e 495 (`.e-vista`).

**Branch:** `fase6-102-6-gestao-a-vista`. Sem migração. Plano pedido pelo usuário em 10/12; vai à DESENVOLVIMENTO só com a ordem dele.

## Global Constraints

- **Fidelidade máxima ao mockup** (regra de 6/12); todo desvio vai na lista do resumo. As cores são os tokens da tela inicial escura (tema da 6.102.1): o canto em `--sinal`, o fundo `casco`, e o âmbar de atenção.
- **Textos, com o mês por extenso do mês corrente** (aqui, dezembro):

  | Para quem | Título | Ao lado | Os quatro números |
  |---|---|---|---|
  | Com nível de acesso | "Gestão à vista" | a sigla da unidade e ", agora" ("1ª SB, agora") | "vagas vazias em dezembro"; "de serviço hoje"; "permuta aguardando" ou "permutas aguardando"; "leram a instrução" |
  | Sem nível de acesso | "Você, em dezembro" | posto e nome de guerra | "serviços seus em dezembro"; "escaladas para você" (o número com " h"); "instrução para ler" ou "instruções para ler"; "permuta pendente" ou "permutas pendentes" |

- **A legenda segue o número:** singular com 1, plural com o resto, inclusive o 0.
- **Âmbar** só em: vagas vazias acima de 0, permutas aguardando acima de 0, instruções para ler acima de 0. O resto nunca fica âmbar, como no mockup.
- **Grade:** 4 colunas a partir de `md`; 2 abaixo.

## As fontes dos números (decisões da PLANEJAMENTO)

Todas as fontes já existem. A conta vai num lugar só, na API.

| Número | Fonte |
|---|---|
| Vagas vazias | A mesma conta da missão automática `vagas` (`vagasDoMes` em `apps/api/src/missoes/automaticas.ts`): as obrigatórias menos as preenchidas, no mês corrente, de hoje em diante, somando as escalas ativas da unidade |
| De serviço hoje | `deServicoNoDia(c, unidadeId, hoje).length` (`apps/api/src/instrucoes/aplicacao.ts:48`) |
| Permutas aguardando | `permutasAguardando(c, unidadeId).length` (`automaticas.ts:27`) |
| Leram a instrução | "leram/total" (ex.: "18/24") da instrução vigente hoje na unidade, com a mesma conta do painel das Instruções (`apps/api/src/instrucoes/painel.ts:58`). Com mais de uma vigente, a de início mais recente. Sem nenhuma, o número é "—" e a legenda "sem instrução nesta semana" |
| Serviços seus no mês | As alocações da pessoa no mês corrente que a Minha escala mostra (as mesmas regras de visibilidade da `/eu/escala`) |
| Horas escaladas | A soma das durações desses serviços, em horas inteiras |
| Instruções para ler | As vigentes ainda não lidas (`minhasInstrucoes`, `lidaPorMim === false`) |
| Permutas pendentes | Os pedidos de permuta da pessoa (pedidos por ela ou para ela) que ainda não foram aprovados, recusados nem cancelados |

- Funções a reaproveitar que hoje são locais ao arquivo (`vagasDoMes`, `permutasAguardando`, a conta de leitura do painel) são exportadas. Nenhuma conta é copiada.
- **"Tem nível de acesso"** é o mesmo critério da marca "Sua função" da tela inicial: algum nível de acesso na unidade de trabalho da conta.

## Review Focus

1. **Conta sem militar** (o administrador sem ficha): vê a versão "Gestão à vista" se tem nível de acesso; sem nível, a seção não aparece.
2. **Unidade sem escala ativa no mês:** vagas vazias é 0, sem âmbar e sem erro.
3. **O último dia do mês:** "de hoje em diante" conta só o dia de hoje.
4. **Menos movimento:** a seção não anima.
5. **Nome longo da unidade:** a sigla ao lado do título quebra sem rolar para o lado em 390 px.

---

### Task 1: a API

**Arquivos:**
- Criar: `apps/api/src/inicio/gestao-a-vista.ts`, com `gestaoAVista(c, usuarioId, hoje): Promise<GestaoAVista | null>`, que devolve nulo para a conta sem nível e sem militar.
- Modificar: as rotas da tela inicial (achar onde está `GET` do rodapé e da saúde: `grep -rn "rodape" apps/api/src`), com `GET /inicio/gestao-a-vista`.
- Modificar: `pacotes/contratos`:
  - `GestaoAVista = { perfil: 'gestao' | 'militar'; titulo: string; aoLado: string; numeros: { valor: string; legenda: string; atencao: boolean }[] }`;
  - os quatro números sempre na ordem da tabela de textos.
- Teste: `apps/api/test/gestao-a-vista.test.ts`, com militares fictícios e a marca `de_teste`.

- [ ] **Step 1: os testes falhando.**
  - Gestor da 1ª SB com 2 vagas vazias de hoje em diante, 1 permuta aguardando, 3 de serviço hoje e a instrução vigente lida por 1 de 4: `["2", "vagas vazias em dezembro", true]`, `["3", "de serviço hoje", false]`, `["1", "permuta aguardando", true]`, `["1/4", "leram a instrução", false]`.
  - Militar sem nível com 2 serviços de 12 h no mês, uma instrução não lida e nenhuma permuta: `["2", "serviços seus em dezembro"]`, `["24 h", "escaladas para você"]`, `["1", "instrução para ler", true]`, `["0", "permutas pendentes", false]`.
  - Sem instrução vigente: `["—", "sem instrução nesta semana", false]`.
  - Review Focus 1 e 2.
- [ ] **Step 2:** rodar e ver falhar; implementar; ver passar.
- [ ] **Step 3:** commit `6.102.6: os números da gestão à vista`.

### Task 2: a seção na tela inicial

**Arquivos:**
- Criar: `apps/web/src/componentes/inicio/GestaoAVista.tsx`.
- Modificar: `apps/web/src/api/inicio.ts` (`consultaGestaoAVista`) e `apps/web/src/componentes/inicio/TelaInicial.tsx`, que põe a seção embaixo do mosaico, na coluna da esquerda, com a mesma chegada dos cartões (`data-chegada`).
- Teste: `apps/web/src/__testes__/gestao-a-vista.test.tsx`.

- [ ] **Step 1: os testes falhando.**
  - Os quatro números e as legendas aparecem.
  - O de `atencao: true` tem a marca de âmbar.
  - Com a resposta nula, a seção não aparece.
  - Enquanto carrega, o lugar fica reservado sem saltar a tela (a faixa refletiva da 6.102.2, como as outras seções).
- [ ] **Step 2:** rodar e ver falhar; implementar; ver passar.
- [ ] **Step 3:** conferir no navegador ao lado do mockup, em 1440 e 390 px, com dados fictícios.
- [ ] **Step 4:** commit `6.102.6: a gestão à vista na tela inicial`.

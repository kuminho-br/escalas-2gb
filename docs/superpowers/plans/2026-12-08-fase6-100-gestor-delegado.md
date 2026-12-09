# 6.100: o gestor delegado — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O gestor titular dá os poderes de gestor a um auxiliar administrativo da sua unidade ou de uma de baixo, com início e fim opcional (RN-138).

**Architecture:**
- **Banco:** uma migração nova (a próxima livre, depois da 6.145) dá ao nível de gestor a coluna `delegado_de`. Ela aponta o nível de gestor titular que originou a delegação; nula quer dizer titular.
- **A delegação é uma linha de `papel_usuario` com `papel = 'gestor'`:** toda conferência de acesso que já lê o gestor (`temPapel`, avisos, missões, publicações…) passa a valer para o delegado sem mudar.
- **O fim pelo poder de origem é propagado ao `ate` por gatilho** (escolha da PLANEJAMENTO). Hoje toda conferência de acesso lê `ate`; a leitura pela interseção obrigaria a mexer em todas elas.
- **Na API,** só os pontos que mexem no próprio nível de gestor distinguem titular e delegado: dar gestor, delegar, encerrar o nível de gestor e a trava do último gestor (RN-132).

**Tech Stack:** Postgres (PGlite), Hono, zod, React, Vitest.

**Spec:**
- A **RN-138** em `docs/negocio/regras/sistema-e-interface.md`; o verbete "Gestor delegado" do glossário; a linha de 07/12 em `docs/decisoes.md` (#548).
- A **mensagem da DOMÍNIO** de 08/12, com a estrutura:
  - `papel_usuario.delegado_de uuid references papel_usuario (id)`;
  - `delegado_de` preenchido só com `papel = 'gestor'`;
  - a origem é um gestor titular (`delegado_de` nulo) cuja unidade contém a da delegação;
  - quem concedeu já está na auditoria;
  - na tela: "Gestor (delegado por Fulano, até dd/mm)".

## Global Constraints

- **Quem delega:** só o gestor titular vigente na unidade da delegação ou numa de cima.
  - O administrador não delega: ele dá o nível de gestor direto (RN-138).
  - O delegado não delega.
- **Quem recebe:** só quem tem o nível de auxiliar (`escalante`) vigente na unidade da delegação ou numa de cima, pela regra de `temPapel`.
- **A origem gravada em `delegado_de`:** o nível de gestor titular de quem delega que cobre a unidade. Havendo mais de um, o que dura mais (`ate` nulo primeiro).
- **Datas:**
  - `desde` pode ser hoje ou depois;
  - `ate` é opcional; sem ele, a delegação recebe o `ate` da origem (nulo, se a origem não tem fim);
  - um `ate` depois do fim da origem é recusado com: "A delegação não pode passar do fim do seu nível de gestor (dd/mm/aaaa)."
- **O delegado não mexe no nível de gestor:**
  - não dá o nível de gestor: `papeisQuePodeDar` sem 'gestor';
  - não delega;
  - não encerra o nível de nenhum gestor, nem titular nem delegado.

  Ele dá e encerra o nível de auxiliar como o gestor.
- **Quem encerra uma delegação:** o gestor titular com poder na unidade (a regra de `podeNaUnidade` para 'gestor', só com titulares) e o administrador.
- **A trava do último gestor (RN-132):** o delegado não conta.
  - A consulta `ultimo_gestor` em `usuarios/rotas.ts` e a de "o próprio último nível de gestor" passam a filtrar `delegado_de is null`.
  - Encerrar o próprio nível titular, tendo só delegações, continua barrado.
- **O fim pela origem (gatilho `after update of ate` em `papel_usuario`):**
  - **Na linha titular de gestor:** as delegações com `delegado_de = new.id` passam a `ate = least(coalesce(ate, new.ate), new.ate)`.
  - **Na linha de auxiliar:** para cada delegação do mesmo usuário cuja unidade a linha cobre, o novo fim é o maior fim entre as linhas de auxiliar vigentes desse usuário que cobrem a unidade (nulo é sem fim). O `ate` da delegação é diminuído até ele, se preciso. Assim, outra linha de auxiliar que continua vale.
  - O gatilho nunca aumenta um `ate`.
- **As travas no banco (gatilho `before insert or update`):** `delegado_de` só com `papel = 'gestor'`; a origem existe, é titular (`delegado_de` nulo) e a unidade dela contém a da delegação. Senão, `raise exception` com o texto em português.
  - A primeira trava também pode ser um `check`.
- **Na tela** (`AcessoAoSistema.tsx`, linha do nível):
  - "Gestor (delegado por {posto} {nome de guerra}, até dd/mm)";
  - sem fim: "Gestor (delegado por {posto} {nome de guerra})".
- **Textos sem jargão.** Nomes fictícios nos testes.

## Review Focus

1. **O titular encerra o próprio nível de gestor** (tendo outro nível titular ou sendo administrador): as delegações que nasceram dele acabam no mesmo dia.
2. **O auxiliar do delegado é encerrado:** a delegação acaba no mesmo dia, a não ser que ele tenha outro nível de auxiliar que cubra a unidade.
3. **Um delegado tenta dar o nível de gestor, delegar ou encerrar um gestor pela API direto:** recebe 403, com a frase.
4. **A unidade só com um gestor delegado:** a trava do último gestor trata a unidade como sem gestor titular. A frase da RN-132 continua aparecendo para o titular que tenta se encerrar.
5. **Delegação que começa no futuro:** não dá poder antes do `desde`. Ela aparece na ficha como as outras.

---

### Task 1: a migração

**Files:**
- Create: `apps/api/banco/migracoes/00NN_gestor_delegado.sql`
- Test: `apps/api/test/gestor-delegado.test.ts` (criar)

- [ ] **Step 1: Write the failing tests (banco):**
  - `'delegado_de com papel escalante: o banco recusa'`;
  - `'delegado_de apontando para outra delegação: o banco recusa'`;
  - `'origem numa unidade que não contém a da delegação: o banco recusa'`;
  - `'encerrar o titular encerra a delegação no mesmo dia'`;
  - `'encerrar o auxiliar do delegado encerra a delegação; com outro auxiliar que cobre a unidade, não'`;
  - `'o gatilho não aumenta o ate de uma delegação'`.
- [ ] **Step 2: Run** `pnpm --filter api test gestor-delegado`. Expected: FAIL.
- [ ] **Step 3: Write the migration** (idempotente, numa transação, sem `public.`): a coluna, o índice `papel_usuario_delegado_de` e os dois gatilhos de Global Constraints.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Regerar o DER** (`node docs/ferramentas/der/gerar-der.mjs`) e **Commit** `6.100: o gestor delegado no banco`.

### Task 2: a API

**Files:**
- Modify: `apps/api/src/acesso.ts`: `temPapelTitular(c, usuarioId, unidadeId, hoje): Promise<boolean>`, que é `temPapel` com `['gestor']` e `delegado_de is null`.
- Modify: `apps/api/src/usuarios/rotas.ts`:
  - `podeNaUnidade` com `papel === 'gestor'` passa a exigir `temPapelTitular` ou administrador;
  - a rota nova `POST /militares/:id/delegacoes`, com o corpo `{ unidadeId, desde, ate? }`;
  - as travas da RN-132 com `delegado_de is null`;
  - `acessoPara` com `delegadoPor`, `podeDelegar` e `unidadesParaDelegar`.
- Modify: `pacotes/contratos/src/usuarios.ts`:
  - `PapelDoMilitar` ganha `delegadoPor: { nome: string } | null`;
  - `AcessoDoMilitar` ganha `podeDelegar: boolean` e `unidadesParaDelegar`, com o mesmo formato de `unidadesParaPapel`;
  - o esquema `NovaDelegacao`.
- Test: `apps/api/test/gestor-delegado.test.ts`

- [ ] **Step 1: Write the failing tests:**
  - `'o gestor titular delega a um auxiliar da unidade de baixo: 201, e o nível aparece com delegadoPor'`;
  - `'delegar a quem não é auxiliar ali: 400, "Só recebe a delegação quem é auxiliar administrativo nesta unidade."'`;
  - `'o administrador sem gestor titular não delega: 403, "O administrador dá o nível de gestor direto."'`;
  - `'o delegado não delega, não dá gestor e não encerra gestor: 403'`;
  - `'o delegado dá e encerra o nível de auxiliar: 201/200'`;
  - `'o delegado faz o que o gestor faz': uma rota com GESTAO (ex.: publicar a escala da unidade) aceita o delegado`;
  - `'ate depois do fim da origem: 400 com a data'`;
  - `'sem ate, a delegação recebe o fim da origem'`;
  - `'o administrador encerra a delegação'`;
  - `'RN-132: o titular não encerra o próprio último nível titular, mesmo havendo um delegado na unidade'`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement**, como em Global Constraints.
- [ ] **Step 4: Run** `pnpm --filter api test gestor-delegado usuarios acesso`. Expected: PASS.
- [ ] **Step 5: Commit** `6.100: delegar o nível de gestor (API)`.

### Task 3: a tela

**Files:**
- Modify: `apps/web/src/componentes/militares/AcessoAoSistema.tsx`
- Modify: o cliente em `apps/web/src/api/` (o mesmo arquivo das rotas de nível de acesso): `delegarGestor(queryClient, militarId, dados)`
- Test: `apps/web/src/__testes__/acesso-ao-sistema.test.tsx`

- [ ] **Step 1: Write the failing tests:**
  - `'o nível delegado aparece como "Gestor (delegado por 1º SGT ALFA, até 31/12)"'`;
  - `'com podeDelegar, o formulário de dar nível tem a opção "Gestor delegado", com as unidades de unidadesParaDelegar, e grava pela rota de delegação'`;
  - `'sem podeDelegar, a opção não aparece'`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - No `DarPapel`, a opção "Gestor delegado" no fim da lista de níveis.
  - Escolhida a opção, a lista de unidades passa a ser a de `unidadesParaDelegar`, e o "até" vem com a dica "Sem data, vale até o fim do seu nível de gestor."
  - O botão "Encerrar" segue `podeEncerrar`, como hoje.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `6.100: delegar o nível de gestor (tela)`.

### Task 4: verificação e documentos

- [ ] Na RN-138, a coluna de implementação passa para "6.100".
- [ ] Run `pnpm test && pnpm typecheck && pnpm build:vercel`. Expected: tudo verde.
- [ ] Enviar a branch `fase6-100-gestor-delegado` e o resumo à PLANEJAMENTO. A migração só roda depois do deploy do commit mesclado.

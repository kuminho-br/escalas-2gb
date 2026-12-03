# 6.102.2: os módulos vivos — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** as cartas da tela inicial passam a ter tamanho pelo uso da própria pessoa nos últimos 30 dias. Entrar num módulo pela carta mostra a carta crescendo até a tela, com "Entrando em …" e a faixa refletiva. A volta encolhe a tela de volta para a carta, com "+1". A faixa refletiva substitui a espera de todo o site.

**Architecture:**
- **Contagem de acessos:**
  - Um observador de navegação, no `_app`, conta cada entrada numa carta (o módulo do endereço mudou).
  - A contagem vai para uma tabela nova (0069), um registro por pessoa, carta e dia.
  - A tela inicial lê os totais dos últimos 30 dias uma vez ao abrir. A ordem fica congelada enquanto ela está aberta.
- **Animações:** ficam numa camada única (`EntradaNoModulo`, montada na raiz), com um armazém próprio, como a transição do login.
  - São feitas com a Web Animations API (`element.animate`), sem biblioteca.
  - Sem `animate` (jsdom) ou com menos movimento pedido, nada anima e tudo funciona.

**Tech Stack:** Hono + Postgres (migração 0069), React + TanStack Router/Query, Web Animations API, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`, parte 2 do fatiamento. Valem a seção 6 ("O tamanho pelo uso", "Entrar no módulo" e "A volta"), a seção 9 (a carga das telas), a 15 (menos movimento) e as decisões 9, 12, 13 e 17. Base: o código da 6.102.1 (`lib/cartas-da-inicial.ts`, `componentes/inicio/CartaDoModulo.tsx` e a `.faixa-refletiva` do `estilo.css`).

## Global Constraints

- Migração `apps/api/banco/migracoes/0069_acesso_a_modulo.sql`: idempotente, sem prefixo do esquema. O teste roda a migração duas vezes.
- **Tempos:**
  - a carta cresce em 0,45 s;
  - a animação de entrada dura no mínimo 0,7 s e não espera a faixa encher;
  - a volta encolhe em 0,45 s;
  - o "+1" dura 0,5 s;
  - as cartas deslizam em 0,3 s.
- **Menos movimento** (`pedeMenosMovimento()` ou `prefers-reduced-motion`): sem entrada, sem volta, sem "+1" e sem deslize. A faixa aparece já cheia.
- **O escalante nunca espera a animação:** a navegação começa no clique. A camada da entrada não recebe foco nem clique (`inert` e `pointer-events: none`). Com mais de 8 s de carga, a camada sai e fica a espera da própria tela.
- **Clique com Ctrl, ⌘, Shift ou o botão do meio:** o navegador age como sempre, sem animação e sem mudar a ordem.
- **Textos exatos:**
  - `"Entrando em"` e o nome do módulo;
  - a dica da carta: `"1 acesso seu nos últimos 30 dias"`, `"N acessos seus nos últimos 30 dias"` ou `"Nenhum acesso seu nos últimos 30 dias"`;
  - `"+1"`;
  - o leitor de tela da espera continua dizendo `"Carregando…"`.
- Dados de teste fictícios. Nenhuma matrícula `990`.

## Escolhas deste plano (da PLANEJAMENTO)

1. **Conta a entrada na carta, por qualquer caminho:** pela carta, pelo menu ou por um link.
   - Não conta a navegação dentro da mesma carta, nem a volta à tela inicial.
   - A carta do endereço vem de `cartaDoEndereco`. Ela separa o Pecúlio Digital (`/peculio/pesquisar`, `/consulta…` e a ficha aberta com `de=pesquisa`) do Pecúlio Geral (o resto de `/peculio`), que o `moduloDoEndereco` junta.
2. **Um registro por pessoa, carta e dia**, com um contador (`vezes`).
   - O total é a soma dos dias depois de hoje − 30.
   - Linhas antigas não se apagam nesta entrega: são no máximo 9 por pessoa por dia.
3. **No Laboratório, os acessos vão para o real.** `/api/eu/acessos` entra em `DO_REAL`, porque o uso é da pessoa, não do dado de teste.
4. **A ordem pelo uso:**
   - as cartas com acesso vêm primeiro, da mais usada para a menos usada; o empate segue a ordem padrão da 6.102.1;
   - depois vêm as sem acesso, na ordem padrão;
   - depois os Retornos do Laboratório (só o administrador), e o Laboratório sempre no fim;
   - o tamanho continua pela posição: a 1ª é grande, a 2ª e a 3ª são largas.
5. **A carta do Laboratório** abre uma janela, e não um módulo: não tem entrada nem contagem.
6. **A faixa refletiva é sempre uma fita escura**, com as listras limão, prata e limão: `tinta` no tema claro e `casco` no escuro. Isso responde ao "as cores nas telas claras ficam para o plano" (spec, item 9). O limão sobre fundo branco não teria contraste.
7. **A `Espera` troca os blocos que brilham pela faixa fina (6 px)** no alto do espaço reservado. A reserva de altura, os 200 ms e o "Carregando…" continuam.
8. **O `Button` ocupado** troca o `Loader2` por uma faixa pequena (20 × 6 px).

## Review Focus

1. **Tela de destino que já estava em cache:** a animação ainda dura 0,7 s e termina sozinha, sem prender a tela. Teste `a entrada termina no mínimo mesmo com a tela pronta` na T3.
2. **Tela de destino que falha** (erro de rede ou 403): a camada sai, e a tela de falha fica à vista e com foco. Teste `a entrada sai quando a navegação termina em erro` na T3.
3. **Voltar pelo botão "voltar" do navegador** também encolhe para a carta e dá o "+1". Entrar pelo menu e voltar encolhe para a carta do módulo, mesmo sem ter clicado nela. Teste `a volta pelo histórico encolhe para a carta do módulo de onde veio` na T4.
4. **Acessos que não carregam** (API fora): a tela inicial abre na ordem padrão, sem erro na tela. Teste `sem os acessos vale a ordem padrão` na T2.
5. **Duas abas abertas:** cada entrada conta uma vez, e a ordem só muda ao abrir a tela inicial de novo. Teste `a ordem não muda com a tela aberta` na T2.

---

### Task 1: a tabela e as rotas dos acessos

**Files:**
- Create: `apps/api/banco/migracoes/0069_acesso_a_modulo.sql`
- Modify:
  - `apps/api/src/rotas/eu.ts`
  - `pacotes/contratos/src/usuarios.ts` (ou um `inicio.ts` novo, exportado no `index.ts`)
  - `apps/web/src/laboratorio/modo.ts` (`DO_REAL`)
- Test: `apps/api/test/acessos-a-modulo.test.ts`

**Interfaces:**
- **A tabela `acesso_a_modulo`:**
  - colunas `usuario_id uuid not null references usuario(id) on delete cascade`, `carta text not null`, `dia date not null` e `vezes int not null default 1 check (vezes > 0)`;
  - chave primária `(usuario_id, carta, dia)`;
  - a check `carta in ('escalas','peculio','peculio-digital','estrutura','visualizacao','minha-ficha','instrucoes','configuracoes')`;
  - sem auditoria: é uso, não cadastro.
- **No contrato:**
  - `CARTAS_CONTADAS` é a lista acima;
  - `NovoAcesso = z.object({ carta: z.enum(CARTAS_CONTADAS) })`;
  - `AcessosDaPessoa = { acessos: Partial<Record<CartaContada, number>> }`.
- **`POST /api/eu/acessos`:**
  - corpo `NovoAcesso`, resposta 204;
  - faz `insert … on conflict (usuario_id, carta, dia) do update set vezes = acesso_a_modulo.vezes + 1`, com o dia de hoje em Recife;
  - sem sessão, 401; carta fora da lista, 400.
- **`GET /api/eu/acessos`** devolve `AcessosDaPessoa`: a soma de `vezes` por carta com `dia > hoje − 30` (os últimos 30 dias, hoje incluído). Só as cartas com acesso aparecem.

- [ ] **Step 1: Testes que falham:**
  - `a migração roda duas vezes`
  - `registrar duas vezes no mesmo dia soma 2`
  - `o total conta só os últimos 30 dias`: inserir direto uma linha de hoje − 30 (fora) e uma de hoje − 29 (dentro), com `fixarHoje()`.
  - `cada pessoa vê só os seus acessos`
  - `carta fora da lista é 400 e sem sessão é 401`
- [ ] **Step 2:** `pnpm --filter api test acessos-a-modulo`. Esperado: FAIL.
- [ ] **Step 3:** Implementar a migração, o contrato e as rotas, e pôr `'/api/eu/acessos'` em `DO_REAL`.
- [ ] **Step 4:** Rodar de novo. Esperado: PASS.
- [ ] **Step 5:** Commit `6.102.2: os acessos da pessoa a cada carta, por dia`.

### Task 2: contar as entradas e ordenar pelo uso

**Files:**
- Create:
  - `apps/web/src/lib/acessos.ts`
  - `apps/web/src/lib/entrada-no-modulo.ts`: o armazém. Nesta tarefa ele só guarda `cartaAnterior`; a T3 o completa.
- Modify:
  - `apps/web/src/lib/modulos.ts` (`cartaDoEndereco`)
  - `apps/web/src/lib/cartas-da-inicial.ts`
  - `apps/web/src/routes/_app.tsx` (o observador)
  - `apps/web/src/routes/_app/index.tsx`
  - `apps/web/src/componentes/inicio/CartaDoModulo.tsx` (a dica)
  - `apps/web/src/api/inicio.ts`
- Test: `apps/web/src/__testes__/acessos-da-inicial.test.tsx`

**Interfaces:**
- **`cartaDoEndereco(caminho: string, busca: Record<string, unknown>): CartaContada | null`**, em `lib/modulos.ts`:
  - é o `moduloDoEndereco(...)?.id`, com uma exceção;
  - a exceção é o Pecúlio Digital, para `/peculio/pesquisar`, `/consulta` e `/consulta/…`, e `/peculio/militar/$id` com `busca.de === 'pesquisa'`;
  - na tela inicial e no Laboratório devolve `null`.
- **`useContarEntradas(): void`**, montado uma vez no `_app`. A cada mudança de endereço, se a carta nova não é nula e é diferente da anterior:
  - chama `registrarAcesso(carta)`, que faz o POST e ignora qualquer erro, sem tentar de novo;
  - guarda `cartaAnterior` no armazém (`marcarCartaAnterior`), para a volta (T4).
- **`api/inicio.ts`:** `consultaAcessos`, com GET `/api/eu/acessos`, `staleTime: 0`, `refetchOnWindowFocus: false` e `retry: false`.
- **`cartasDaInicial(eu, emLaboratorio, acessos?: Partial<Record<CartaContada, number>>)`:** passa a ordenar pela escolha 4 do plano. Cada `Carta` ganha `acessos: number` (0 sem registro).
- **`index.tsx`:**
  - a ordem vem da primeira resposta de `consultaAcessos`, ou da ordem padrão se a consulta falhar;
  - a ordem fica congelada até a tela inicial desmontar (`useState` com o valor inicial, sem recalcular nas respostas seguintes);
  - enquanto a primeira resposta não chega, as cartas não aparecem, mas o espaço delas fica reservado, para a tela não pular.
- **`CartaDoModulo`** recebe `acessos` e põe a dica no `title` (os três textos dos Global Constraints).

- [ ] **Step 1: Testes que falham:**
  - `cartaDoEndereco`: Pecúlio Digital para `/peculio/pesquisar`, `/consulta/abc` e `/peculio/militar/1?de=pesquisa`; Pecúlio Geral para `/peculio` e `/peculio/militar/1`; `null` em `/`.
  - `entrar numa carta conta uma vez; navegar dentro dela não conta de novo`: `/grade` → `/escala-do-mes` → `/` → `/grade` faz 2 POSTs de `escalas`.
  - `a carta mais usada fica grande e as duas seguintes largas`: com `{ 'minha-ficha': 9, visualizacao: 4, configuracoes: 4 }`, a ordem é Minha ficha, Visualização de escalas, Configurações (o empate segue a ordem padrão) e depois as outras.
  - `o Laboratório continua no fim`
  - `sem os acessos vale a ordem padrão`: a API responde 500, as cartas ficam na ordem da 6.102.1, e nenhum erro aparece.
  - `a ordem não muda com a tela aberta`: uma segunda resposta com outros números não troca a ordem.
  - `a dica diz quantos acessos`: o `title` com 1, 5 e 0 acessos.
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `6.102.2: as cartas da tela inicial seguem o uso dos últimos 30 dias`.

### Task 3: a faixa refletiva e a entrada no módulo

Ativar a skill `frontend-design:frontend-design` nesta tarefa e na T4.

**Files:**
- Create:
  - `apps/web/src/componentes/FaixaRefletiva.tsx`
  - `apps/web/src/componentes/inicio/EntradaNoModulo.tsx`
- Modify:
  - `apps/web/src/lib/entrada-no-modulo.ts`: o armazém criado na T2 ganha a entrada e a volta.
  - `apps/web/src/routes/__root.tsx`: monta a `EntradaNoModulo` junto da transição do login.
  - `apps/web/src/componentes/inicio/CartaDoModulo.tsx`: o clique.
  - `apps/web/src/componentes/resposta/Espera.tsx`
  - `apps/web/src/componentes/ui/button.tsx`
  - `apps/web/src/estilo.css`: a `.faixa-refletiva` vira a do componente, e sai o `.espera-brilho`.
  - `apps/web/src/componentes/inicio/RodapeDaInicial.tsx`: passa a usar a `FaixaRefletiva` parada.
- Test:
  - `apps/web/src/__testes__/entrada-no-modulo.test.tsx`
  - `faixa-refletiva.test.tsx`
  - os 2 testes que procuram `data-bloco` passam a procurar `data-faixa-refletiva`

**Interfaces:**
- **`FaixaRefletiva({ modo, tamanho, className }: { modo: 'enchendo' | 'cheia'; tamanho: 'fina' | 'mini' | 'grande'; className?: string })`:**
  - é a fita escura com as listras limão, prata e limão, marcada com `data-faixa-refletiva` e `aria-hidden`;
  - no modo `enchendo`, acende da esquerda para a direita em 1,2 s, com um brilho na ponta que some no fim, e recomeça enquanto a carga dura;
  - com menos movimento, o modo é sempre `cheia`;
  - as alturas: `fina` 6 px, `mini` 20 × 6 px e `grande` 10 px.
- **O armazém (`lib/entrada-no-modulo.ts`):**
  - o estado é `{ fase: 'parada' | 'entrando' | 'voltando'; carta?: CartaContada | 'retornos'; nome?: string; arte?: ArteDaCarta; origem?: DOMRect; retratos?: Record<string, DOMRect>; cartaAnterior?: CartaContada | null }`;
  - as ações são `entrar(...)`, `terminar()`, `voltar(...)` e `marcarCartaAnterior(carta)`;
  - segue o padrão de `lib/transicao-login/armazem.ts`.
- **O clique na carta** (só clique simples e Enter, sem modificadores, e sem menos movimento):
  1. guarda a `origem` (o retângulo da carta) e os `retratos` (os retângulos de todas as cartas, pela chave da carta);
  2. chama `entrar` e deixa o `Link` navegar normalmente.
- **`EntradaNoModulo`**, uma camada `fixed`, `inert` e `pointer-events-none`, em `z-50`:
  - a carta cresce do retângulo de origem até a tela em 0,45 s;
  - mostra a arte (a foto com a camada vinho, ou o símbolo grande), "Entrando em", o nome em letra grande e a `FaixaRefletiva` grande enchendo;
  - termina (`terminar()`, com 0,15 s para sumir) quando passaram 0,7 s desde o clique **e** o roteador está parado (`useRouterState`: `status === 'idle'` e sem `pendingMatches`);
  - termina também se der erro na rota de destino, ou passados 8 s;
  - sem `Element.prototype.animate`, termina na hora.
- **`Espera`:** a `FaixaRefletiva fina enchendo` no alto do espaço reservado, com `data-faixa-refletiva`.
- **`Button` ocupado:** a `FaixaRefletiva mini enchendo` no lugar do `Loader2`.

- [ ] **Step 1: Testes que falham:**
  - `a entrada termina no mínimo mesmo com a tela pronta`: com timers falsos e a rota já resolvida, a camada existe aos 600 ms e some depois de 700 ms + 150 ms.
  - `a entrada espera a tela carregar`: com a rota pendente, a camada continua aos 2 s e sai quando a rota resolve.
  - `a entrada sai quando a navegação termina em erro`
  - `a entrada sai depois de 8 s mesmo sem a tela pronta`
  - `clique com Ctrl não anima`, `menos movimento não anima` e `sem animate não anima`: nos três, o armazém fica em `parada` e a navegação acontece.
  - `a camada não recebe foco`: tem `inert`.
  - `a espera mostra a faixa e diz Carregando…`
  - `o botão ocupado mostra a faixa e não a rodinha`
  - `com menos movimento a faixa vem cheia`
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** `pnpm --filter web test`. Esperado: PASS, com os testes que procuravam `data-bloco` atualizados.
- [ ] **Step 5:** Commit `6.102.2: a entrada no módulo e a faixa refletiva como carga em todo o site`.

### Task 4: a volta e o "+1"

**Files:**
- Modify:
  - `apps/web/src/componentes/inicio/EntradaNoModulo.tsx`
  - `apps/web/src/lib/entrada-no-modulo.ts`
  - `apps/web/src/routes/_app/index.tsx`
  - `apps/web/src/componentes/inicio/CartaDoModulo.tsx`
- Test: `apps/web/src/__testes__/volta-do-modulo.test.tsx`

**Interfaces:**
- **Quando a volta acontece:** a tela inicial monta com `cartaAnterior` não nula (a pessoa veio de uma carta, por qualquer caminho, inclusive pelo histórico do navegador). Sem menos movimento e com `animate`, depois do primeiro layout (`useLayoutEffect`):
  1. **Encolher:** a camada cobre a tela com a arte da carta de onde veio e encolhe até o retângulo atual dessa carta em 0,45 s. Se essa carta não está no mosaico, a camada só some.
  2. **"+1":** em seguida, essa carta mostra o "+1" em limão, que sobe e some em 0,5 s.
  3. **Deslizar:** ao mesmo tempo, cada carta cujo retângulo mudou em relação aos `retratos` guardados na saída desliza do lugar antigo para o novo (FLIP: `transform` do antigo para o novo) em 0,3 s.
  4. **Limpar:** `cartaAnterior` e `retratos` voltam a vazio, para recarregar a página não repetir a volta.
- **Sem animação** (menos movimento ou sem `animate`), a tela aparece direto, sem "+1", e o armazém também é limpo.
- **A chegada pelo login não tem volta:** `cartaAnterior` é nula.

- [ ] **Step 1: Testes que falham:**
  - `a volta pelo histórico encolhe para a carta do módulo de onde veio`: entrar em `/minha-ficha` pelo menu e voltar com `history.back()`. O armazém passa por `voltando` com `carta: 'minha-ficha'` e termina em `parada`. Usar um `animate` falso que conclui na hora.
  - `a carta de onde veio ganha o +1`: o texto "+1" aparece nela e some no fim.
  - `as cartas que mudaram de lugar deslizam`: o `animate` falso é chamado com `transform` nas cartas cujo retângulo mudou, e só nelas.
  - `recarregar a tela inicial não repete a volta`
  - `com menos movimento não há volta nem +1`
  - `a chegada pelo login não tem volta`
- [ ] **Step 2:** FAIL. **Step 3:** implementar. **Step 4:** PASS.
- [ ] **Step 5:** Commit `6.102.2: a volta do módulo encolhe para a carta, com o +1 e as cartas que deslizam`.

### Task 5: verificação, revisão e envio

- [ ] `pnpm test && pnpm typecheck && pnpm build:vercel`, todos com saída 0.
- [ ] Rodar o site local com dados fictícios e conferir em 1440, 768 e 390 px:
  - entrar e voltar por várias cartas, pelo menu e pelo botão "voltar";
  - a carga numa tela lenta (rede lenta das ferramentas do navegador);
  - os botões ocupados e as esperas de algumas telas (Grade, Escala do mês, Pecúlio);
  - com menos movimento pedido ao sistema.
- [ ] No diff, nenhuma matrícula `990` e nenhum `.env`. A única migração é a 0069.
- [ ] Revisão final do branch com o Opus medium (model explícito). Corrigir os Critical e os Important, cada um com um teste que falhava antes.
- [ ] Push da branch `fase6-102-2-modulos-vivos`. Mandar à PLANEJAMENTO o resumo: as escolhas (com o custo, se erradas), o que ficou de fora de propósito e os minors adiados.

# 6.183: a tela inicial, versão 5

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez, e antes de enviar a branch rode `pnpm test && pnpm typecheck && pnpm build:vercel`.
> - **Telas (Tarefas 3 a 5):** ative também a skill `frontend-design:frontend-design`.
> - **Mockup aprovado:** `docs/telas/refatoracao/inicio-v5/index.html`, com `inicio-v5.css` e `inicio-v5.js`. Ele é quase gabarito: siga com fidelidade máxima e liste os desvios. As artes dos dez módulos estão em `ARTE` e os tons em `MOD`, no `inicio-v5.js`. Copie de lá.

> **Dividida em 13/12:** a Tarefa 2, a Tarefa 4 e a coluna de missões da Tarefa 3 (sem o fogo) saem antes, na **6.183.1** (`2026-12-13-fase6-183-1-missoes-da-inicial-v5.md`, sem migração). Quando a 6.183 começar, elas já estarão na main: faça só o resto.

**Objetivo:** a tela inicial passa a ter três colunas: as missões à esquerda, os módulos no centro e as publicações à direita.
- Os blocos ganham arte própria, o tom do módulo e uma borda que se vê com pouca luz.
- O gestor pode pôr um módulo em evidência: o bloco pega fogo, como a carta da enquete, e sobe para o alto.
- A unidade pode trocar a arte de um módulo pela sua foto.
- As missões ganham uma tela própria com duas abas.
- As Configurações se dividem em dois blocos.

**Origem:** item 194 do pool da VALIDAÇÃO, modelado com o usuário. O design é da DESIGN, aprovado pelo usuário em 13/12/2026. A decisão está na linha de 13/12 "Tela inicial, versão 5" em `docs/decisoes.md`. O tema claro e escuro é o item 195, que vem à parte e fica fora desta entrega. Os nomes e os números do mockup são fictícios.

**Branch:** `fase6-183-tela-inicial-v5`. **Migração:** `0100_evidencia_e_imagens_dos_modulos.sql`. Use o próximo número livre se a main já tiver a 0100. A 0098 é da 6.182 e a 0099 da 6.161.1.

## O que o usuário decidiu

**A tela:**
1. **A ordem continua a de hoje:**
   - o alto, com a foto, a saudação, a busca e os avisos ao lado;
   - os próximos serviços;
   - os links úteis;
   - as três colunas;
   - a Gestão à vista;
   - o rodapé.
2. **As três colunas:**
   - no computador, missões (280 px), módulos e publicações (300 px);
   - entre 720 e 1100 px, as publicações descem para baixo das outras duas;
   - no celular, uma coluna só, nesta ordem: missões, módulos, publicações.
3. **O mosaico** segue o uso de 30 dias, como hoje: o primeiro bloco é grande, o segundo e o terceiro são largos. Sem acessos, vale a ordem padrão.
4. **A borda e a arte:**
   - um anel de 1,5 px em `#8C99AA` por dentro do chanfro, no desenho do `anel-chanfrado`;
   - um fio de luz de 1 px no alto, de branco a 55% até transparente;
   - o fundo em degradê no tom do módulo;
   - a arte do módulo no canto de baixo à direita, com opacidade 0,5, e um véu escuro no canto do nome;
   - a foto da unidade, quando há, vai sob um véu escuro, com o nome por cima.

**A evidência:**

5. **O módulo em evidência:**
   - **quem escolhe:** o gestor ou o administrador da unidade, com a data em que acaba. Vale para quem está na unidade e nas de baixo;
   - **quantos:** sem limite e sem recado;
   - **como aparece:** vai antes dos blocos do uso, grande, pegando fogo com o fogo da enquete, com fundo laranja escuro, anel `#FF8A3D` e o selo `Em evidência até 20/12`. Quem pede menos movimento vê o bloco aceso, sem chamas;
   - **Missões e Publicações** não têm bloco: em evidência, pega fogo o alto da coluna delas (mais ou menos os primeiros 90 px), com o mesmo selo.
6. **A unidade de baixo** (decisão do usuário de 13/12):
   - vê o que veio de cima, apagado, com `Do 2º GB: só lá dá para tirar`;
   - não pode tirar o que veio de cima;
   - pode pôr outros módulos em evidência, só para ela e as de baixo dela.
7. **As imagens dos módulos:**
   - cada módulo tem uma arte do sistema, e a unidade pode trocá-la pela sua foto;
   - a foto da unidade de cima vale para as de baixo, até uma delas pôr a sua;
   - quem pode trocar é o gestor ou o administrador.

**As missões:**

8. **A coluna de missões:**
   - o título é `Missões`, com o losango da contagem;
   - mostra as pendentes, inclusive as atrasadas com o selo `Atrasada`, e as `Cumpridas nas últimas 24 horas`, com o carimbo `Cumprida`. Isso troca as "Cumpridas nesta semana" de hoje, só na coluna;
   - termina em `Ver todas as missões`;
   - a coluna de publicações não muda.
9. **A tela de Missões tem duas abas:**
   - **`Para mim`:** o que hoje aparece na coluna, isto é, as automáticas e as que foram cadastradas para a pessoa. Tem o filtro de situação (`Pendentes`, que inclui as atrasadas; `Atrasadas`; `Cumpridas`; `Todas`), com a contagem em cada opção; o filtro de período (`Últimos 7 dias`, `Últimos 30 dias`, `Este mês`, `Todo o período`); e o botão `Nova missão`, para quem pode cadastrar;
   - **`Que cadastrei`:** é a tela de hoje, "Missões que cadastrei".
   - **O período** (decisão do usuário de 13/12) filtra pelo prazo nas pendentes e nas atrasadas, e pela data do cumprimento nas cumpridas.

**As Configurações:**

10. **O menu em dois blocos:**
    - **`Minhas preferências`,** para todos: a Animação de entrada e o Som e vibração de hoje. O Tema é o item 195 e não entra agora;
    - **`Configurações do Sistema`,** para quem tem nível de acesso: Patentes, Funções do militar, Situações do militar, Tipos de afastamento, Travas e Quem vê o quê, cada uma com o portão de hoje, mais as novas `Módulos em evidência` e `Imagens dos módulos`, com o selo `Nova`;
    - as Enquetes saem do menu. Hoje `aba=enquetes` já leva aos Destaques (`configuracoes.tsx:36`), e o redirecionamento fica.

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

- **A. As tabelas** (migração 0100):
  - `modulo_em_evidencia (id, unidade_id → unidade, modulo text, ate date, posto_por → usuario, posto_em timestamptz)`, com `unique (unidade_id, modulo)`;
  - `imagem_do_modulo (unidade_id → unidade, modulo text, arquivo_id → arquivo, posta_por → usuario, posta_em timestamptz, primary key (unidade_id, modulo))`.
  - Os dois `modulo` têm `check` com a lista dos módulos (a mesma do contrato, abaixo). As duas tabelas são auditadas, como as outras de cadastro.
- **B. O "até" é inclusive:** vale até o fim daquele dia em Recife. No dia seguinte o módulo sai sozinho. A leitura filtra `ate >= hoje em Recife`, e nada é apagado. A data mínima é hoje.
- **C. A leitura herdada:** a evidência de quem vê é a soma das linhas da unidade dele e das de cima. Com o mesmo módulo em duas unidades, vale o da unidade mais de cima, por ser a que não se pode tirar.
  - A imagem vale a da unidade mais próxima, subindo a cadeia, como `enderecoEmVigor` (`cadastros/endereco-da-unidade.ts:34`). Sem nenhuma, vale a arte do sistema.
- **D. A foto:**
  - fica na tabela `arquivo`, que já existe (bytea até 4 MB, feita para as fotos);
  - o formato é JPG, PNG ou WebP, de até 4 MB;
  - o site manda o arquivo como está, e a API confere o tipo pelo conteúdo;
  - ela é servida por `GET /api/modulos/:modulo/imagem?unidade=`, com cache.
- **E. A lista dos módulos** fica no contrato, em `MODULOS_DA_INICIAL`. São os do mosaico, mais `missoes` e `publicacoes`, que só valem para a evidência. O nome de cada um é o do `lib/modulos.ts`.
- **F. Quem vê "Módulos em evidência" e "Imagens dos módulos":** o gestor e o administrador (`GESTAO`) da unidade de trabalho. Os outros com nível de acesso não veem essas duas seções.
- **G. O tom do módulo** entra em `lib/modulos.ts` como um campo novo, com os valores de `MOD` do mockup. A arte vira um componente com os SVG de `ARTE`.
- **H. O fogo:** `iniciarFogo` (`componentes/enquete/fogo.ts`) passa a receber as tintas como parâmetro, com as de hoje por padrão. O CSS do posicionamento sai de `.enq-tile` para uma classe comum, e a enquete continua igual.
- **I. A Gestão à vista** desce para baixo das três colunas, como no mockup. Hoje ela fica dentro da coluna dos módulos.
- **J. As automáticas na tela de Missões** (vagas, permuta, instrução, telefone) só aparecem em `Pendentes` e em `Todas`, com o link de hoje, e não contam no período.

## Global Constraints

- Nenhum dado real: os testes usam só nomes fictícios, com a marca `de_teste` na API.
- **Os textos, exatos** (do mockup). Neles, `<dd/mm>` é o dia do "até".
  - **O selo:** `Em evidência até <dd/mm>`.
  - **A coluna:**
    - `Missões`;
    - `Atrasada`;
    - `Cumpridas nas últimas 24 horas`;
    - `Cumprida`;
    - `Ver todas as missões`;
    - na de publicações, `Ver todas as publicações`, como hoje.
  - **A tela de Missões:**
    - o título: `Missões`;
    - as abas: `Para mim` e `Que cadastrei`;
    - a situação: `Pendentes`, `Atrasadas`, `Cumpridas` e `Todas`, com a contagem;
    - o período: `Últimos 7 dias`, `Últimos 30 dias`, `Este mês` e `Todo o período`;
    - o botão: `Nova missão`.
  - **As Configurações:**
    - os blocos: `Minhas preferências` e `Configurações do Sistema`;
    - as seções novas: `Módulos em evidência` e `Imagens dos módulos`, com o selo `Nova`.
  - **Módulos em evidência:**
    - as colunas: `Módulo`, `Até` e `Quem pôs`;
    - os botões: `Tirar da evidência` e `Pôr em evidência`;
    - o que veio de cima: `Do <sigla>: só lá dá para tirar`;
    - o formulário: `Módulo` e `Até`.
  - **Imagens dos módulos:**
    - a origem da imagem: `Arte do sistema`, `Foto da <sigla>, posta por <posto> <nome> em <dd/mm/aaaa>` ou `Foto do <sigla>, vem da unidade de cima`;
    - os botões: `Pôr a foto da <sigla>`, `Trocar a foto` e `Voltar à arte`.
- **Menos movimento:** use `pedeMenosMovimento()` (`lib/transicao-login/regra.ts:65`) para o fogo, como a enquete.
- **As regras mudam direto no texto,** sem "Adendo". As duas decisões de 13/12 ganham linha em `docs/decisoes.md` no PR do plano.
- Depois da migração, regenere o DER e acrescente as tabelas na spec do esquema.

## Review Focus

1. **A evidência vencida:** no dia seguinte ao "até", o módulo sai sozinho, pelo dia de Recife, e não fica pegando fogo à meia-noite UTC.
2. **A herança:**
   - a unidade de baixo vê a evidência de cima e não a tira (403);
   - a evidência que ela põe não aparece para a unidade de cima.
3. **A foto que não é imagem** (um PDF renomeado para .jpg) é recusada pela API.
4. **As três colunas nos dois limites,** 720 px e 1100 px: as publicações descem entre os dois, e não há rolagem lateral.
5. **O bloco em evidência e o mosaico:** a evidência entra antes dos blocos do uso, e o primeiro do uso continua grande. Com a enquete pendente, a regra de hoje da enquete continua valendo.

---

### Tarefa 1: a evidência e as imagens (API)

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0100_evidencia_e_imagens_dos_modulos.sql`.
- Criar: `apps/api/src/inicio/evidencia.ts` e `apps/api/src/inicio/imagens.ts`, com as rotas registradas onde as rotas da tela inicial já estão.
- Contratos: `pacotes/contratos/src/inicio.ts` ganha:
  - `MODULOS_DA_INICIAL`;
  - `ModuloEmEvidencia = { modulo; ate: string; postoPor: string; daUnidade: { id; sigla }; podeTirar: boolean }`;
  - `NovaEvidencia = { modulo; ate }`;
  - `ImagemDoModulo = { modulo; origem: 'arte' | 'propria' | 'herdada'; daUnidade: { id; sigla } | null; postaPor: string | null; postaEm: string | null }`.
- As rotas:
  - `GET /api/unidades/:u/evidencias`: os módulos em evidência da unidade, com a herança, para qualquer um com acesso;
  - `POST /api/unidades/:u/evidencias` e `DELETE /api/unidades/:u/evidencias/:id`: só `GESTAO` da unidade. Tirar o que é de cima dá 403;
  - `GET /api/unidades/:u/imagens-dos-modulos`;
  - `PUT /api/unidades/:u/imagens-dos-modulos/:modulo`, com o arquivo no corpo, e `DELETE` no mesmo caminho, que volta à arte: só `GESTAO`;
  - `GET /api/modulos/:modulo/imagem?unidade=`, que serve a foto em vigor ou responde 404 quando vale a arte.
- `GET /api/eu` (ou a leitura que a tela inicial já faz) passa a trazer as evidências e as imagens em vigor da unidade de trabalho. Assim, a tela inicial não precisa de duas consultas a mais.
- Testes: `apps/api/test/evidencia-dos-modulos.test.ts` e `apps/api/test/imagens-dos-modulos.test.ts`.

- [ ] **Passo 1: os testes que falham.**
  - `o gestor põe um módulo em evidência até uma data, e a unidade e as de baixo veem`;
  - `no dia seguinte ao "até", pelo dia de Recife, ele sai sozinho` (Review Focus 1);
  - `a unidade de baixo vê o de cima com podeTirar falso, e o DELETE dá 403` (Review Focus 2);
  - `a de baixo põe outro só para ela, e a de cima não o vê`;
  - `o escalante e o militar comum recebem 403 no POST`;
  - `o "até" antes de hoje dá 400`;
  - `a foto da unidade de cima vale para a de baixo até ela pôr a sua; DELETE volta à arte`;
  - `o arquivo que não é JPG, PNG ou WebP dá 400` (Review Focus 3);
  - `o arquivo acima de 4 MB dá 400`;
  - `o GET da imagem serve a foto em vigor com o tipo certo, ou 404 quando é a arte`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: mutações.** Prove que os testes pegam cada uma e desfaça:
  - `ate > hoje`;
  - a data em UTC;
  - tirar sem conferir a unidade;
  - a foto sem conferir o conteúdo.
- [ ] **Passo 4:** regenere o DER, atualize a spec e faça o commit.
  `git commit -m "6.183: os módulos em evidência e as imagens dos módulos (migração 0100)"`

### Tarefa 2: as missões, a coluna e a tela (API)

**Arquivos:**
- `apps/api/src/missoes/missoes.ts`:
  - a coluna passa a trazer as cumpridas nas últimas 24 horas, em vez da semana (`semanaDe`, linha 20). Use o instante do cumprimento (`CUMPRIDA`, linha 31) contra `agora - 24 h`;
  - uma função nova, `missoesParaMim(c, usuarioId, filtro: { situacao: 'pendentes' | 'atrasadas' | 'cumpridas' | 'todas'; periodo: '7d' | '30d' | 'mes' | 'tudo' })`, devolve a lista e as contagens das quatro situações no período. Ela segue a regra do período do usuário: o prazo nas pendentes e nas atrasadas, a data do cumprimento nas cumpridas.
  - A missão sem prazo entra em todo período nas pendentes.
- `apps/api/src/missoes/rotas.ts`: `GET /missoes/todas?situacao=&periodo=`.
- Contratos (`pacotes/contratos/src/missoes.ts`): `FiltroDasMissoes` e `MissoesParaMim = { itens; contagens: Record<situacao, number> }`.
- Testes: `apps/api/test/missoes.test.ts`, com um `describe` novo.

- [ ] **Passo 1: os testes que falham.**
  - `a coluna traz as cumpridas nas últimas 24 horas e não a de 25 horas atrás`;
  - `pendentes inclui as atrasadas; atrasadas só as de prazo passado`;
  - `o período filtra pelo prazo nas pendentes e pela data do cumprimento nas cumpridas`;
  - `a missão sem prazo entra nas pendentes de todo período`;
  - `as contagens das quatro situações respeitam o período`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: mutações.** Prove que os testes pegam cada uma e desfaça:
  - 24 h trocadas pela semana;
  - o período pela criação;
  - pendentes sem as atrasadas.
- [ ] **Passo 4:** commit.
  `git commit -m "6.183: as missões da coluna nas últimas 24 horas e a lista com os filtros"`

### Tarefa 3: a tela inicial (site, skill frontend-design)

**Arquivos:**
- `apps/web/src/componentes/inicio/TelaInicial.tsx`, nas linhas 145-193:
  - as três colunas, com os pontos de quebra do mockup: `missões 280px | módulos | publicações 300px`; entre 720 e 1100 px as publicações descem; no celular, uma coluna;
  - a Gestão à vista vai para baixo das colunas (decisão I).
- `apps/web/src/componentes/inicio/CartaDoModulo.tsx`:
  - a borda nova, a arte, o tom e o véu;
  - a foto da unidade, que vem de `GET /api/modulos/:modulo/imagem`, sob o véu;
  - o estado de evidência, com o fogo, o anel `#FF8A3D`, o fundo laranja escuro e o selo.
- `apps/web/src/lib/cartas-da-inicial.ts`: os módulos em evidência vêm antes, todos grandes, e o resto segue o uso como hoje (Review Focus 5).
- `apps/web/src/componentes/inicio/PainelDeMissoes.tsx`:
  - o título com o losango, as pendentes, as `Cumpridas nas últimas 24 horas` e `Ver todas as missões`;
  - em evidência, o fogo no alto da coluna.
- `apps/web/src/componentes/inicio/PainelDePublicacoes.tsx`: só o fogo, quando em evidência.
- `apps/web/src/lib/modulos.ts`: o tom (decisão G). Um componente novo para as artes.
- `apps/web/src/componentes/enquete/fogo.ts`: as tintas por parâmetro (decisão H).
- Testes:
  - `inicio-v4.test.tsx` e `mosaico-da-inicial.test.tsx`, ajustados;
  - `inicio-v5.test.tsx`, novo;
  - `missoes-na-inicial.test.tsx`, ajustado;
  - `enquete-carta.test.tsx`, que continua verde.

- [ ] **Passo 1: os testes que falham.**
  - `três colunas: missões, módulos e publicações, nessa ordem também no celular`;
  - `o módulo em evidência vem primeiro, grande, com o selo "Em evidência até 20/12"`;
  - `com menos movimento, o bloco em evidência fica aceso sem os canvases do fogo`;
  - `a foto da unidade aparece sob o véu; sem foto, a arte do módulo`;
  - `Missões em evidência: o alto da coluna pega fogo com o selo`;
  - `a coluna de missões: o losango, Atrasada, Cumpridas nas últimas 24 horas e Ver todas as missões`;
  - `a Gestão à vista fica abaixo das três colunas`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: confira no navegador** com a API de mentira e dados fictícios, a 1440 px, 1100 px, 900 px, 720 px e 390 px, contra a peça "A tela inicial" e "Os blocos de perto" (Review Focus 4). Liste os desvios.
- [ ] **Passo 4:** commit.
  `git commit -m "6.183: a tela inicial em três colunas, com a borda, a arte, a foto e o módulo em evidência"`

### Tarefa 4: a tela de Missões com as duas abas (site, skill frontend-design)

**Arquivos:**
- `apps/web/src/routes/_app/missoes.tsx`:
  - passa a ter as abas `Para mim` e `Que cadastrei`, por `?aba=para-mim` (o padrão) e `?aba=cadastrei`;
  - a aba `Que cadastrei` é a tela de hoje, sem mudança;
  - `Para mim` tem os filtros (situação com a contagem e período), a lista e `Nova missão`, que abre a `JanelaDaMissao` de hoje, para quem pode cadastrar.
- O link "Acompanhar as que cadastrei" da coluna passa a levar a `?aba=cadastrei`.
- Testes: `missoes-do-autor.test.tsx`, ajustado, e `missoes-tela.test.tsx`, novo.

- [ ] **Passo 1: os testes que falham.**
  - `a tela abre em Para mim, com Pendentes e Últimos 30 dias`;
  - `trocar a situação e o período refaz a consulta com os filtros`;
  - `as contagens aparecem em cada opção da situação`;
  - `Que cadastrei mostra as missões cadastradas, como hoje`;
  - `Nova missão aparece só para quem pode cadastrar`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: confira no navegador,** a 1440 px e a 390 px, contra a peça "A tela de Missões". Liste os desvios.
- [ ] **Passo 4:** commit.
  `git commit -m "6.183: a tela de Missões, com Para mim e Que cadastrei"`

### Tarefa 5: as Configurações em dois blocos (site, skill frontend-design)

**Arquivos:**
- `apps/web/src/lib/configuracoes.ts`:
  - `secoesDasConfiguracoes` (linha 13) devolve os dois blocos;
  - as Enquetes saem do menu;
  - as duas seções novas só aparecem para `GESTAO` (decisão F).
- `apps/web/src/routes/_app/configuracoes.tsx`: as abas `evidencias` e `imagens`.
- Criar:
  - `apps/web/src/componentes/configuracoes/ModulosEmEvidencia.tsx`, com a tabela, o herdado apagado, o formulário em linha e `Tirar da evidência`;
  - `apps/web/src/componentes/configuracoes/ImagensDosModulos.tsx`, com a prévia do bloco por módulo, a origem e os três botões, e o `<input type="file" accept="image/jpeg,image/png,image/webp">`.
- Testes:
  - `configuracoes.test.tsx` e `configuracoes-gerais.test.tsx`, ajustados;
  - `modulos-em-evidencia.test.tsx` e `imagens-dos-modulos.test.tsx`, novos.

- [ ] **Passo 1: os testes que falham.**
  - `o menu tem Minhas preferências para todos e Configurações do Sistema para quem tem nível de acesso, sem Enquetes`;
  - `Módulos em evidência: pôr, tirar e o de cima apagado com "Do 2º GB: só lá dá para tirar"`;
  - `Imagens dos módulos: Pôr a foto da 1ª SB, Trocar a foto, Voltar à arte e a origem de cada uma`;
  - `as duas seções novas não aparecem para o escalante`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: confira no navegador,** a 1440 px e a 390 px, contra a peça "As Configurações". Liste os desvios.
- [ ] **Passo 4:** commit.
  `git commit -m "6.183: as Configurações em dois blocos, com Módulos em evidência e Imagens dos módulos"`

### Tarefa 6: as regras e o glossário

- As regras da tela inicial (procure "mosaico" e "tela inicial" em `docs/negocio/regras/`):
  - o mosaico com a evidência;
  - a herança da evidência e das imagens;
  - a coluna de missões nas últimas 24 horas.
- Use a RN nova seguinte ao contador do LEIAME das regras. A 6.182 usa a RN-144; confira antes.
- O glossário ganha "Módulo em evidência".
- [ ] Commit: `git commit -m "6.183: as regras da tela inicial v5 e o glossário"`

## Para a VALIDAÇÃO (roteiro, 10 minutos; só dados fictícios, no Laboratório ou numa seção de teste)

1. **A tela inicial no computador:**
   - aparecem três colunas: missões à esquerda, módulos no centro e publicações à direita;
   - a Gestão à vista fica embaixo;
   - os blocos têm o anel claro, o fio de luz no alto e a arte do módulo.
2. **As larguras:**
   - estreite a janela até 900 px: as publicações descem para baixo das outras duas colunas;
   - no celular, aparece uma coluna só, nesta ordem: missões, módulos e publicações.
3. **Pôr um módulo em evidência:**
   - em Configurações › Configurações do Sistema › Módulos em evidência, ponha a Visualização em evidência até amanhã;
   - na tela inicial, ela vem primeiro, grande, pegando fogo, com o selo `Em evidência até <dd/mm>`.
4. **Missões em evidência:** ponha Missões em evidência. O alto da coluna de missões pega fogo.
5. **A unidade de baixo:**
   - numa unidade de baixo, a evidência de cima aparece apagada, com `Do <sigla>: só lá dá para tirar`;
   - ponha outro módulo: ele vale só para ela.
6. **A foto do módulo:**
   - em Imagens dos módulos, ponha uma foto fictícia num módulo. O bloco mostra a foto sob o véu;
   - `Voltar à arte` desfaz.
7. **A coluna de missões:** mostra as pendentes, as `Cumpridas nas últimas 24 horas` e `Ver todas as missões`.
8. **A tela de Missões:**
   - em `Para mim`, troque a situação e o período. As contagens mudam;
   - `Que cadastrei` é a tela de antes.
9. **O menu das Configurações:**
   - tem `Minhas preferências` e `Configurações do Sistema`, sem Enquetes;
   - com uma conta de escalante, as duas seções novas não aparecem.

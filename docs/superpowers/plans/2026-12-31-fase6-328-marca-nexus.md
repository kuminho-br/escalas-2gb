# 6.328: a marca Nexus no site e a animação de entrada, versão 3 — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. **Ative a skill frontend-design** em todas as tarefas de tela. O mockup aprovado é quase gabarito: fidelidade máxima e, no resumo, a lista de cada desvio.

**Goal:** O sistema passa a se chamar Nexus em todo lugar. A marca (o símbolo, o mosquetão com o cabo, e o nome) entra no menu, na barra do topo, no rodapé, na tela de entrar, nos documentos, na aba do navegador, nos e-mails e na mensagem de primeiro acesso. A animação de entrada ganha as três mudanças da versão 3.

**Architecture:**
- Um componente só desenha a marca nos três fundos (claro, vinho e escuro) a partir do SVG aprovado.
- Uma constante só guarda o nome do sistema, para o site e para a API.
- A animação muda só nos dois arquivos que a DESIGN marcou com "V3".

**Tech Stack:** site React + Tailwind (tokens do tema), API Hono (e-mails e documentos), sem migração.

**Spec (os mockups, aprovados pelo usuário em 30 e 31/12/2026):**
- `docs/telas/refatoracao/marca-nexus/convivencia.html`: o lugar a lugar, "hoje" e "aprovada". É o gabarito das telas.
- `docs/telas/refatoracao/marca-nexus/index.html`: a marca, com as cores, os arranjos e as medidas. O SVG está em `marca-nexus/simbolos.js`.
- `docs/telas/refatoracao/marca-nexus/entrar.html`: a tela de entrar. Vale a variante "Com foto, vinho escuro".
- `docs/telas/refatoracao/entrada-v3/index.html`: a animação, com o seletor "Nova / Hoje no site". Junto ficam `entrada-v3/motor/` (`cena.ts`, `linha-do-tempo.ts` e `recorte.ts`, com cada mudança marcada "V3") e as imagens `entrada-v3/img/combate-antes.jpg` e `combate-sem-jato.jpg`.
- As pastas `marca-nexus/estudo-1` a `estudo-5` são histórico. **Não implementar.**

## As decisões

Aprovadas pelo usuário com a DESIGN (30 e 31/12/2026):
1. **A marca.** O símbolo e o nome "NEXUS", em Barlow Semi Condensed 700, com espaço entre letras de 0,028em.
   - O cabo leva riscos a partir de 40 px e fica liso de 32 px para baixo.
   - No fundo claro, o cabo é `#8E1B1B`, e o mosquetão e o nome são `#1C2430`. No fundo vinho, tudo é branco. No fundo escuro, o cabo é `#FF8A3D`, o mosquetão `#C9CED4` e o nome branco.
2. **A tela de entrar.** Vale também para Primeiro acesso e Esqueci minha senha, porque as três usam `MoldeDoAcesso.tsx`.
   - À esquerda fica a foto do combate (`combate-antes.jpg`). À direita, uma coluna `#521010` com o brasão do CBMPE, um traço e o Nexus com a frase "Sistema Integrado de Gestão do CBMPE".
   - No celular, a foto vai em cima e a frase quebra em duas linhas.
   - Saem a foto do quartel, o brasão e o nome do 2º GB.
   - O `#521010` é um tom novo. Entra como token do tema, por exemplo `--color-vinho-profundo`.
3. **A animação de entrada.** É o código do site com três mudanças:
   - as garras só giram com o login aprovado; se a resposta demora, o engate espera encostado;
   - com login errado, a cena não trava, e as mangueiras recuam;
   - o jato só sai quando a água chega ao esguicho.
   O ritmo, a duração (2,6 s com resposta rápida), a regra das 12 h e a entrada curta não mudam.
4. **O menu** (`Trilho.tsx`).
   - O brasão da unidade fica. A 1ª linha é o nome do módulo e a 2ª, "Sistema Nexus". A unidade sai do menu.
   - Os nomes dos módulos no menu são: Confecção de Escalas, Ver Escalas, Pecúlio, Voluntariado, Instruções, Ocorrências, Minha ficha e Configurações. A troca vale só no menu: os blocos da tela inicial não mudam.
   - Recolhido, o menu mostra o brasão e o nome em 12 px (hoje 13), em duas linhas quando precisa.
5. **A barra do topo** (`Topo.tsx`).
   - O Nexus entra no lugar do brasão com o nome antigo, e o brasão da unidade passa para o começo do caminho da unidade.
   - Em tela estreita, só o símbolo. No tema escuro, as cores do item 1.
6. **O rodapé da tela inicial** (`RodapeDaInicial.tsx`): o brasão do CBMPE com o nome e o endereço da unidade. O Nexus assina numa linha própria.
7. **Os documentos.**
   - O cabeçalho fica igual. No pé, "Gerado pelo Sistema Nexus em …" (`apps/api/src/documentos/textos.ts`), com o símbolo pequeno numa cor só.
   - Na ficha do militar (`FolhaDaFicha.tsx`), a frase passa a dizer "no Sistema Nexus".
8. **A aba do navegador.**
   - O símbolo vira o ícone da aba, que hoje não existe.
   - O título passa a ser "{tela} · Nexus" (`titulo-da-aba.ts`, `index.html`).
   - O ícone do celular é a marca branca sobre o vinho `#8E1B1B`.

**Não muda:**
- a enquete dos destaques (o brasão do 2º GB ali é a medalha da unidade);
- o cabeçalho dos documentos.

Do usuário, respondidas à PLANEJAMENTO em 31/12/2026:
- **Nexus em tudo.** O nome antigo sai também:
  - do remetente e do assunto dos e-mails (`acesso-por-email/enviar-email.ts`, `codigo.ts`);
  - da mensagem de primeiro acesso (`lib/primeiro-acesso.ts`).
- **O brasão por unidade como cadastro fica para depois**, numa entrega à parte (fase 11). Nesta entrega vale o brasão de hoje.

Decisões pequenas da PLANEJAMENTO:
- **N1:** os textos ficam assim:
  - o remetente dos e-mails é "Sistema Nexus";
  - o assunto é "Seu código de acesso ao Sistema Nexus";
  - a mensagem de primeiro acesso começa com "Sistema Nexus: {link}";
  - o título da aba é "{tela} · Nexus".
  - O nome fica numa constante só por lado: `NOME_DO_SISTEMA` no site (`titulo-da-aba.ts`) e uma constante equivalente na API.
- **N2:** o documento da permuta não entra aqui, porque a 6.327 tira o .docx. Esta entrega começa **depois de a 6.327 estar mesclada** e não mexe em `permutas/documento.ts` nem em `texto-do-documento.ts`. Se a 6.327 já os apagou, nada a fazer.
- **N3:** as fotos aprovadas vão para `apps/web/public/` com nome próprio (`combate.jpg` e `combate-sem-jato.jpg`). A `quartel.jpg` e a `boas-vindas.jpg` saem se nada mais as usar. Confira com `git grep`.
- **N4:** o brasão do CBMPE é o arquivo de hoje (`brasao-cbmpe.png`, 96 px). A DESIGN pediu ao usuário um arquivo maior; quando ele chegar, só se troca o arquivo.

## Global Constraints

- Sem migração.
- As cores entram como tokens do tema, com o claro e o escuro. Cor literal nos componentes, não: a varredura `guarda-de-estilo` confere.
- O símbolo é SVG em linha, sem imagem de fora. Ele precisa de um texto alternativo ("Nexus") onde não houver o nome ao lado.
- O tempo da entrada não pode ficar mais lento que hoje com resposta rápida. A DESIGN não mediu em celular fraco: meça no perfil lento do navegador e diga o resultado no resumo.

## Review Focus

1. **Login errado durante a animação.** As mangueiras recuam, a tela volta ao formulário com a mensagem de erro, e nada trava. Tentar de novo funciona.
2. **Resposta lenta do login.** O engate espera encostado, sem girar, até a aprovação. A aprovação só chega à cena quando a tela inicial está montada (`aprovar()`), e a trava espera esse momento.
3. **A entrada curta e a regra das 12 h** continuam iguais. Quem entrou há menos de 12 h vê a entrada curta.
4. **O menu recolhido com nomes longos.** "Confecção de Escalas" quebra em duas linhas a 12 px, sem cortar.
5. **O tema escuro** em todos os lugares da marca: o topo, o menu, o rodapé e a tela de entrar.

---

### Tarefa 1: A marca e o nome do sistema

**Files:**
- Create: `apps/web/src/componentes/marca/Nexus.tsx` (o símbolo e o nome).
- Modify: `apps/web/src/lib/titulo-da-aba.ts`, `apps/web/index.html` (o título e os ícones), `apps/web/public/` (o favicon SVG e o ícone do celular), `apps/web/src/lib/primeiro-acesso.ts`.
- Modify: `apps/api/src/acesso-por-email/enviar-email.ts`, `codigo.ts`, `apps/api/src/documentos/textos.ts` e o pé dos PDFs que usam `geradoPeloSistema` (com o símbolo pequeno), `apps/web/src/componentes/minha-ficha/FolhaDaFicha.tsx`.
- Test: `apps/web/src/__testes__/marca-nexus.test.tsx` (novo) e os testes de hoje que esperam o nome antigo. A lista está no fim desta tarefa.

**Interfaces:**
- `<MarcaNexus fundo="claro" | "vinho" | "escuro" mostrarNome?: boolean tamanho?: number />`. Abaixo de 32 px, o cabo é liso; de 40 px para cima, ele leva os riscos (decisão 1). Entre os dois, vale o liso.
- `NOME_DO_SISTEMA = 'Nexus'`. O título da aba é `` `${tela} · ${NOME_DO_SISTEMA}` ``.

- [ ] **Step 1: Escrever os testes que falham.**
  - A marca tem as cores certas nos três fundos.
  - O cabo é liso abaixo de 32 px.
  - O título da aba diz "Militar · Nexus".
  - O e-mail de código tem o remetente "Sistema Nexus" e o assunto "Seu código de acesso ao Sistema Nexus".
  - A mensagem de primeiro acesso começa com "Sistema Nexus: ".
  - O pé dos documentos diz "Gerado pelo Sistema Nexus em ".
  - A ficha diz "no Sistema Nexus".
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.** Atualize os testes de hoje que esperam o nome antigo. A troca é de texto e não de comportamento. Diga no resumo quais testes mudaram. A lista vem de `git grep "Sistema de Gestão" -- apps pacotes`:
  - na API: `acesso-por-email-envio`;
  - no site: `cabecalho`, `cenario-do-login`, `consulta`, `efetivo-da-corporacao`, `enquete-cadastro`, `entrar`, `folha-da-ficha`, `menu`, `missoes-*`, `primeiro-acesso-mensagem`, `publicacao*`, `reorganiza-os-modulos`, `rodape-da-inicial` e `titulo-da-aba`.
  - O `documento-da-permuta` sai com a 6.327.
- [ ] **Step 4: Rodar e ver passar**, e também `git grep "Sistema de Gestão\|Sistema de Escalas" -- apps pacotes`. Só pode sobrar comentário.
- [ ] **Step 5: Commit**: `6.328: a marca Nexus e o nome do sistema em todo lugar`.

### Tarefa 2: As telas (entrar, menu, topo e rodapé)

**Files:**
- Modify: `apps/web/src/componentes/acesso/MoldeDoAcesso.tsx`, `apps/web/src/componentes/Trilho.tsx`, `apps/web/src/componentes/Topo.tsx`, `apps/web/src/componentes/inicio/RodapeDaInicial.tsx`, o CSS dos tokens do tema (`#521010` como token novo).
- Test: `apps/web/src/__testes__/marca-nas-telas.test.tsx` (novo).

**O comportamento** é o de `convivencia.html` e `entrar.html`, lugar por lugar, com as decisões 2, 4, 5 e 6:
- **Entrar:** a foto à esquerda e a coluna `#521010`. No celular, a foto vai em cima.
- **Menu:** o nome do módulo e "Sistema Nexus", sem a unidade. Recolhido, 12 px.
- **Topo:** o Nexus, o brasão da unidade no começo do caminho e, em tela estreita, só o símbolo.
- **Rodapé:** o brasão do CBMPE, o nome e o endereço, e o Nexus numa linha própria.

- [ ] **Step 1: Escrever os testes que falham.** Cubra cada lugar: a frase "Sistema Integrado de Gestão do CBMPE" na tela de entrar, sem o nome do 2º GB; os nomes dos módulos no menu (decisão 4); a unidade fora do menu; o brasão no caminho do topo; o Nexus no rodapé.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar e ver passar.** Rode também `guarda-de-estilo`, `tema-escuro`, `cabecalho`, `menu`, `entrar`, `rodape-da-inicial`, `cores-do-tema`, `foco` e `moldura`. Fotografe cada lugar no desktop claro, no desktop escuro e no celular, com dados fictícios, ao lado do mockup. Liste os desvios.
- [ ] **Step 5: Commit**: `6.328: a marca Nexus na tela de entrar, no menu, no topo e no rodapé`.

### Tarefa 3: A animação de entrada, versão 3

**Files:**
- Modify: `apps/web/src/lib/transicao-login/cena.ts`, `linha-do-tempo.ts`. O `recorte.ts` não mudou, então confira que está igual.
- Modify: `apps/web/src/lib/transicao-login/armazem.ts`, que carrega `combate-sem-jato.jpg` junto com a foto de hoje. `desenhar` passa a receber `semJato`.
- Test: os testes da transição de hoje e um novo, `transicao-login-v3.test.ts`.

**Como fazer:** aplique ao código do site só os trechos marcados "V3" em `docs/telas/refatoracao/entrada-v3/motor/`. Esses arquivos foram copiados da main em 30/12. Se a main mudou depois, aplique a mudança e não o arquivo inteiro. Nada no mockup é "código para colar".

- [ ] **Step 1: Escrever os testes que falham.** Cubra:
  - as garras não giram antes de `aprovar()`;
  - com a recusa, a cena entra em "recuo" e volta ao formulário (Review Focus 1);
  - o jato só aparece depois de a água chegar ao esguicho;
  - com a resposta em 0,45 s, a duração total fica em 2,6 s, com a tolerância dos testes de hoje;
  - a entrada curta não muda (Review Focus 3).
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar e ver passar**, e também os testes de hoje da transição e do login (`cenario-do-login`, `entrar`). Grave um vídeo curto da entrada no desktop e outro no perfil lento do navegador, com dados fictícios.
- [ ] **Step 5: Commit**: `6.328: a animação de entrada, versão 3`.

### Tarefa 4: Fechamento

- [ ] Peça a revisão do diff inteiro ao Opus (medium), com o modelo explícito. Corrija os Críticos e os Importantes, cada um com um teste visto falhar antes.
- [ ] Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Se a suíte travar, rode por arquivo e diga no resumo.
- [ ] Envie à PLANEJAMENTO a branch `fase6-328-marca-nexus` e o resumo. O resumo traz:
  - o que foi feito em cada tarefa;
  - os desvios do mockup, um por um;
  - as decisões pequenas;
  - os testes;
  - a medida no perfil lento;
  - o que ficou para decidir.

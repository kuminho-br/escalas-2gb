# 6.327: o documento da permuta para colar no SEI, e um documento só para as 24 h — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No painel da permuta, "Documento para o SEI" abre uma prévia no formato do formulário do SEI e copia o texto formatado, que se cola com Ctrl+V no editor do SEI. Duas permutas que formam as 24 h do Pronto saem num documento só. O .docx sai.

**Architecture:**
- **API.** Uma rota nova, `GET /permutas/:id/documento-sei`, monta o HTML com os estilos do SEI e devolve também o texto puro e as permutas juntadas. Os textos fixos e as regras de nome e data ficam num arquivo só, `texto-do-sei.ts`, com funções puras e testadas sozinhas.
- **Site.** O site mostra a prévia e copia com `navigator.clipboard.write` (o HTML e o texto puro).
- **O que sai.** O .docx, com a rota e o código dele.

**Tech Stack:** API Hono, contratos, site React. Sem migração.

**Spec:** item 278 do pool da VALIDAÇÃO, versão 3, com as oito decisões do usuário de 30 e 31/12/2026 e as propostas aprovadas no envio (copiadas abaixo). Regras: RN-88 em `docs/negocio/regras/cotas-voluntariado-permutas.md`.

**Atenção:** o formulário de exemplo que o usuário mandou tem nomes, matrículas e assinaturas de militares reais. Ele **não** vai ao repositório, nem a teste nem a plano. Os textos fixos abaixo foram copiados dele, e não têm dado pessoal. Os testes e os exemplos usam só nomes fictícios.

## As decisões (do usuário, 30 e 31/12/2026)

1. No painel da permuta, "Documento para o SEI" abre uma janela com a prévia e o botão "Copiar". No SEI, cola-se com Ctrl+V, com negrito e tabelas. O .docx sai.
2. **Juntar automático.** Se houver outra permuta com os mesmos dois militares, o mesmo serviço e os turnos colados dos dois lados, sai um documento só para as duas. A janela avisa quais são, e o número SEI vale para as duas. O registro não muda: continua uma permuta por turno.
3. Os textos fixos (o título, a abertura e o despacho I a IV) ficam fixos no sistema, iguais aos do formulário. O item III fica como está, com "regime de trabalho de 48 horas de serviço".
4. O texto copiado começa em "FORMULÁRIO DE SOLICITAÇÃO E AUTORIZAÇÃO DE PERMUTA DE SERVIÇO" e termina na linha do cargo e da unidade do gestor. O cabeçalho com os brasões e as assinaturas eletrônicas são do próprio SEI.
5. Quem assina no texto é quem autorizou a permuta no sistema. Antes da autorização, o documento sai sem o nome, e o gestor completa no SEI.
6. A linha de local e data leva o dia em que se copia, autorizada ou não.
7. Na tabela, o nome completo sai em letra normal, com o nome de guerra em caixa alta e sem negrito (ex. fictício: "José Carlos SANTOS Ferreira").
8. Na linha de quem assina, o mesmo da tabela (ex. fictício: "José Carlos SANTOS Ferreira - Asp BM").

**As propostas aprovadas no envio:**
- O formato segue a ordem do formulário (abaixo).
- Letra normal: cada palavra com a primeira letra maiúscula; "de", "da", "do", "das", "dos" e "e" em minúsculas. Se o nome de guerra não aparecer dentro do nome completo, o nome sai todo em letra normal.
- O botão fica onde hoje está o "Exportar .docx", para os mesmos níveis de acesso (quem escala na unidade da permuta, `podeEscalar` da 6.325.1), com a permuta aguardando aprovação ou autorizada.
- O texto copiado usa os mesmos estilos do formulário do SEI. Se o navegador não deixar copiar, a janela avisa e deixa selecionar à mão.
- Juntar: só as duas permutas aguardando aprovação ou autorizadas. O motivo é o da permuta mais cedo. Autorizar, Recusar e Desfazer continuam um por um.

**Decisões pequenas da PLANEJAMENTO:**
- **P1:** a cidade e a UF vêm do endereço em vigor da unidade da permuta (`enderecoEmVigor`, o mesmo do .docx). Sem cidade, fica `____`; sem UF, `PE`.
- **P2:** a linha do cargo é a função do militar que autorizou (`funcao_militar`, a mesma do .docx) mais " da " e as siglas da unidade da permuta e da de cima, com " / " entre elas (ex.: "Subcomandante da 1ª SB / 2º GB"). As unidades que o tipo marca para não aparecer na lotação ficam de fora, como em `unidadesDoCabecalho`. Sem função cadastrada, a linha sai só com as siglas.
- **P3:** o posto na linha de quem assina é a sigla do cadastro mais " BM" ("Asp BM"). Na tabela, só a sigla ("SD").
- **P4:** o número SEI vale para as duas permutas juntadas. Salvar o número numa delas (o campo de hoje no painel) grava nas duas.
- **P5:** o pacote `docx` sai das dependências da API, se nenhum outro arquivo o usa.

## O formato (na ordem; os estilos são os do formulário do SEI)

Cada parágrafo leva a `class` do SEI **e** o estilo inline equivalente, para colar certo no editor do SEI e para a prévia ficar igual:

| Parte | Classe do SEI | Texto |
|---|---|---|
| Título | `Texto_Centralizado`, negrito | `FORMULÁRIO DE SOLICITAÇÃO E AUTORIZAÇÃO DE PERMUTA DE SERVIÇO` |
| Abertura | `Texto_Justificado_Recuo_Primeira_Linha` | `Os militares abaixo relacionados solicitam a permuta do serviço entre os dias {data por extenso do 1º serviço} ({SERVIÇO 1 em caixa alta}) pelo serviço do dia {data por extenso do 2º serviço} ({SERVIÇO 2 em caixa alta}).` |
| Motivo | parágrafo comum, "Motivo" em negrito | `Motivo: {motivo}` |
| Uma tabela por militar | `table` com borda 1, células `Tabela_Texto_Centralizado` | cabeçalho em negrito: `Posto/Grad.` · `Matrícula` · `Nome Completo` · `Assume o serviço no dia:`; a linha: a sigla do posto, a matrícula do cadastro, o nome (decisão 7) e a data no formato `08/JAN/27` |
| Despacho | `Texto_Justificado`, quatro linhas com `<br>` | os quatro itens abaixo, exatos |
| Local e data | `Tabela_Texto_Centralizado` | `{cidade}- {UF} - {dd/mm/aa}` (ex.: `Caruaru- PE - 31/12/26`), o dia em que se copia (decisão 6) |
| Quem assina | `Tabela_Texto_Centralizado` | `{nome (decisão 8)} - {posto} BM`; antes da autorização, a linha não sai |
| Cargo | `Tabela_Texto_Centralizado` | P2; antes da autorização, a linha não sai |

O despacho, exato, com o hífen no I e o travessão (–) nos outros:

```
I - Ciente;
II – Autorizo, conforme Portaria do CG nº 244/2023 de 03 de maio de 2023;
III – Em tempo, informo que os militares interessados na presente permuta estão cientes e são inteiramente responsáveis por qualquer adversidade que porventura venha a acontecer devido ao regime de trabalho de 48 horas de serviço;
IV – À SP para publicar em BGE, conforme Nota 62, publicada no BGE nº036 de 17FEV23.
```

- **A ordem dos militares.** O 1º serviço é o mais cedo dos dois, e a primeira tabela é a do militar que o deixa, que assume o 2º serviço. A segunda tabela é a do outro militar, que assume o 1º.
- **Com duas permutas juntadas**, as datas são a do primeiro turno de cada lado, e o texto não muda.
- **O HTML.** Todo texto do cadastro e do motivo é escapado no HTML.

## Global Constraints

- Sem migração.
- O registro, a autorização, a recusa e o desfazer não mudam: continua uma permuta por turno.
- Só nomes fictícios em teste e exemplo. Nada do formulário real entra no repositório.
- Textos sem jargão; "ADM" em maiúsculas.

## Review Focus

1. **Juntar só o que forma as 24 h.** Entram as mesmas duas pessoas, o mesmo serviço, o fim de um turno igual ao começo do outro dos dois lados, e as duas permutas aguardando aprovação ou autorizadas. Ficam de fora:
   - uma permuta recusada, desfeita ou cancelada;
   - uma com um terceiro militar;
   - uma com serviço diferente;
   - uma com um buraco entre os turnos.
2. **Os dois lados colados.** Se só um lado é colado (A troca A+B por um turno só), não junta.
3. **Nomes difíceis.** Ficam como no exemplo:
   - nome de guerra de duas palavras ("SILVA NETO");
   - nome de guerra com acento diferente do nome completo;
   - nome de guerra que não está no nome;
   - nome completo vazio (vale o nome de guerra em caixa alta).
4. **Antes da autorização.** A prévia sai sem o nome e sem o cargo, mas com a linha de local e data. Depois de autorizada, sai quem autorizou, e não quem está copiando.
5. **O navegador sem permissão de copiar.** A janela diz "Não deu para copiar. Selecione o texto e use Ctrl+C." e deixa o texto da prévia selecionável.

---

### Tarefa 1: Os textos e as regras (funções puras)

**Files:**
- Create: `apps/api/src/permutas/texto-do-sei.ts`
- Test: `apps/api/test/texto-do-sei.test.ts`

**Interfaces (Produces):**
- `TITULO_SEI`, `DESPACHO: readonly string[]` (os quatro itens).
- `aberturaSei(d1: string, servico1: string, d2: string, servico2: string): string`.
- `nomeNoSei(nomeCompleto: string | null, nomeGuerra: string): string`, a decisão 7.
- `diaNaTabela(dia: string): string`: `'2027-01-08'` → `'08/JAN/27'`.
- `localEDataSei(cidade: string | null, uf: string | null, dia: string): string`: → `'Caruaru- PE - 31/12/26'`.
- `assinaturaSei(nome: string, posto: string): string`: → `'José Carlos SANTOS Ferreira - Asp BM'`.
- `cargoSei(funcao: string | null, siglas: string[]): string`.
- `htmlDoSei(d: DadosDoSei): string` e `textoDoSei(d: DadosDoSei): string`, que montam o documento inteiro. `DadosDoSei` traz o 1º e o 2º serviço (data e nome do serviço), o motivo, os dois militares (posto, matrícula, nome completo, nome de guerra e dia que assume), a cidade, a UF, o dia de hoje e o assinante (nulo antes da autorização, ou `{ nome, nomeGuerra, posto, funcao, siglas }`).

- [ ] **Step 1: Escrever os testes que falham.**
  - `nomeNoSei('JOSÉ CARLOS SANTOS FERREIRA', 'SANTOS')` → `'José Carlos SANTOS Ferreira'`.
  - `nomeNoSei('maria das dores silva neto', 'SILVA NETO')` → `'Maria das Dores SILVA NETO'`.
  - `nomeNoSei('Ana Lúcia Ribeiro', 'LUCIA')` → `'Ana LÚCIA Ribeiro'` (a busca ignora acento, e a caixa alta mantém o acento do nome completo).
  - `nomeNoSei('Pedro Alves', 'TONHO')` → `'Pedro Alves'`.
  - `nomeNoSei(null, 'TONHO')` → `'TONHO'`.
  - `diaNaTabela('2027-01-08')` → `'08/JAN/27'`.
  - `diaNaTabela('2026-12-31')` → `'31/DEZ/26'`.
  - `aberturaSei('2027-01-05','Pronto','2027-01-08','Pronto')` → `'Os militares abaixo relacionados solicitam a permuta do serviço entre os dias 5 de janeiro de 2027 (PRONTO) pelo serviço do dia 8 de janeiro de 2027 (PRONTO).'`.
  - O dia 1 sai como "1º de", como em `dataPorExtenso`.
  - `localEDataSei('Caruaru','PE','2026-12-31')` → `'Caruaru- PE - 31/12/26'`. Sem cidade, sai `'____- PE - 31/12/26'`.
  - `htmlDoSei` começa com o título e termina na linha do cargo (decisão 4). Sem assinante, não traz o nome nem o cargo e traz a data. Escapa `<` e `&` do motivo. Tem as classes do SEI da tabela do formato.
  - `textoDoSei` traz o mesmo conteúdo, sem tags.
- [ ] **Step 2: Rodar e ver falhar** com `pnpm --filter api exec vitest run test/texto-do-sei.test.ts`.
- [ ] **Step 3: Implementar.** `dataPorExtenso` vem de `texto-do-documento.ts`: mova-a para cá antes de apagar aquele arquivo, na Tarefa 3.
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit**: `6.327: os textos e as regras do documento para o SEI`.

### Tarefa 2: A rota do documento e o juntar das 24 h

**Files:**
- Create: `apps/api/src/permutas/documento-sei.ts`
- Modify: `apps/api/src/permutas/rotas.ts` (a rota nova); `apps/api/src/permutas/permutas.ts` (`mudarNumeroSei` grava nas juntadas, P4)
- Modify: `pacotes/contratos/src/permutas.ts` (o tipo de resposta)
- Test: `apps/api/test/permutas-documento-sei.test.ts`

**Interfaces:**
- Contrato: `DocumentoParaOSei = { html: string; texto: string; permutas: { id: string; numero: string }[]; numeroSei: string | null }`. `permutas` tem uma ou duas: a pedida e a juntada, na ordem dos turnos.
- `juntadaDe(c, permutaId): Promise<string | null>`: a outra permuta que forma as 24 h com esta, ou nula. Ela é usada pela rota e por `mudarNumeroSei`.
- `documentoParaOSei(c, permutaId, hoje: string): Promise<DocumentoParaOSei>`.
- Rota: `GET /permutas/:id/documento-sei`, com o mesmo acesso e as mesmas situações da rota do .docx de hoje (CADASTRO na unidade da permuta; aguardando aprovação ou autorizada; fora delas, a recusa de hoje).

**A regra do juntar (Review Focus 1 e 2):**
- A outra permuta tem os mesmos dois militares (pelos `militar_original_id`) e o mesmo `servico_id` dos dois lados.
- De cada lado, o turno de uma termina na hora em que o da outra começa: o fim do turno A no dia é igual ao começo do B, e o B pode virar o dia.
- Ela está aguardando aprovação ou autorizada, e a pedida também.
- Com mais de uma candidata, vale a primeira pela ordem dos turnos. Isso é raro, e o teste fixa.

- [ ] **Step 1: Escrever os testes que falham** (no molde de `cenario-da-permuta.ts`, com nomes fictícios):
  - uma permuta sozinha dá um documento com uma permuta e as duas tabelas na ordem certa;
  - as 24 h (A e B dos dois lados, duas permutas) dão um documento só, com `permutas` de tamanho 2, pedido por qualquer uma das duas;
  - não junta com serviço diferente, com outro militar, com um buraco entre os turnos, com um lado só colado ou com a outra recusada ou desfeita (uma por caso);
  - aguardando aprovação, sem o nome; autorizada, com o nome de quem autorizou;
  - a cidade vem do endereço da unidade;
  - salvar o número SEI numa grava nas duas (P4);
  - quem só consulta recebe 403, e a permuta cancelada recebe a recusa de hoje.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.** Uma leitura para a permuta e os itens, uma para a juntada e uma para o assinante. Confira os tetos de `trafego-efetivo-e-permutas` e acrescente a medida da rota nova.
- [ ] **Step 4: Rodar e ver passar.** Rode também `permutas`, `permutas-quem-decide`, `permutas-entre-secoes` e `trafego-efetivo-e-permutas`.
- [ ] **Step 5: Commit**: `6.327: o documento para o SEI, com as 24 h num documento só`.

### Tarefa 3: A janela no site, e o .docx sai

**Files:**
- Create: `apps/web/src/componentes/permutas/DocumentoParaOSei.tsx`
- Modify: `apps/web/src/componentes/permutas/PainelDaPermuta.tsx` (o botão), `apps/web/src/api/permutas.ts` (a consulta)
- Delete: `apps/api/src/permutas/documento.ts`, `apps/api/src/permutas/texto-do-documento.ts`, a rota `GET /permutas/:id/documento` e os testes só dela. Diga no resumo quais testes saíram.
- Modify: o `package.json` da API, se o `docx` não tiver mais uso (P5).
- Test: `apps/web/src/__testes__/documento-para-o-sei.test.tsx`

**Comportamento:**
- **O botão.** "Documento para o SEI", no lugar de "Exportar .docx", com a mesma condição de hoje (`podeEscalar`, aguardando aprovação ou autorizada).
- **A janela.** Ela abre com o título "Documento para o SEI".
  - Se juntou: "Um documento só para as permutas nº 3/2027 e nº 4/2027 (as 24 h).".
  - Depois vem a prévia (o `html` da API, numa caixa com fundo de papel, letra Times New Roman como no SEI, e rolagem).
  - Embaixo, "Copiar" e "Fechar".
- **Copiar.** `navigator.clipboard.write([new ClipboardItem({ 'text/html': …, 'text/plain': … })])`, dentro do clique.
  - Deu certo: o aviso "Copiado. Cole no SEI com Ctrl+V.".
  - Sem `ClipboardItem` ou com a cópia recusada: "Não deu para copiar. Selecione o texto e use Ctrl+C.", e a prévia fica selecionada (Review Focus 5).
- **Fonte da prévia.** A prévia usa o HTML da API, que já vem escapado. Ela é a única fonte: o site não monta texto.
- **Aparência.** Use os tokens do tema na janela; a caixa da prévia é branca nos dois temas, como o papel. Alvo de toque `max-sm:h-11`. Ative a skill frontend-design.

- [ ] **Step 1: Escrever os testes que falham.**
  - O botão "Documento para o SEI" aparece onde estava o "Exportar .docx", e o "Exportar .docx" não existe mais.
  - A janela mostra a prévia e, quando juntou, o aviso das duas.
  - "Copiar" chama `clipboard.write` com os dois tipos.
  - Com a cópia recusada, aparece a frase de selecionar.
  - Quem não escala na unidade da permuta não vê o botão (o caso da 6.325.1).
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar e apagar o .docx.**
- [ ] **Step 4: Rodar e ver passar.** Rode também `permutas-grade`, `permutas-quem-decide`, `grade-permuta`, `guarda-de-estilo`, `tema-escuro` e `so-consulta`, e na API `textos-adm` e `levantamento-heranca`. Fotografe a janela no desktop, claro e escuro, e no celular, com dados fictícios. Se puder, cole a cópia num editor de texto rico (não no SEI) e fotografe.
- [ ] **Step 5: Commit**: `6.327: a janela Documento para o SEI, e o .docx sai`.

### Tarefa 4: Fechamento

- [ ] Peça a revisão do Opus (medium) do diff inteiro, com o modelo explícito. Corrija os Críticos e os Importantes, cada um com um teste visto falhar antes.
- [ ] Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Se a suíte travar, rode por arquivo e diga isso no resumo.
- [ ] Envie à PLANEJAMENTO a branch `fase6-327-documento-da-permuta-para-o-sei` e o resumo. O resumo diz:
  - o que foi feito por tarefa;
  - os desvios do plano;
  - as decisões pequenas;
  - os testes;
  - o que fica para decidir.

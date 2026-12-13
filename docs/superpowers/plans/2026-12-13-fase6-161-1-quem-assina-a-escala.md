# 6.161.1: quem assina a escala

> **Para quem executa:** use superpowers:executing-plans. Cada tarefa tem o seu ciclo de teste. Rode os testes por pacote, um de cada vez. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Tela (Tarefa 2):** ative também a skill `frontend-design:frontend-design`. Não há mockup: siga o padrão dos outros campos do cadastro da escala (`apps/web/src/routes/_app/escalas/$id.tsx`).

**Objetivo:** o cadastro da escala ganha "Quem assina a escala". Ele tem dois campos:
- a escolha do militar;
- a função dele, digitada.

O PDF da escala do mês imprime os dois na assinatura. Hoje a folha sai com a linha da assinatura e "Comandante da {sigla}", sem o nome.

**Origem:** é a Task 5 da 6.161, que esperava a decisão do usuário. **Decisão do usuário de 13/12/2026:**
- Um oficial pode ter várias funções ao mesmo tempo, por exemplo comandante de uma seção e chefe de outra.
- O modelo completo só fica pronto quando o QOD for implementado.
- Por enquanto, fica um campo na escala: quem assina. Ele tem a escolha do militar e um campo para digitar a função dele, e a função é impressa no PDF da escala.

**Branch:** `fase6-161-1-quem-assina-a-escala`. **Migração:** `0099_escala_assinante.sql`. Se a main já tiver uma 0099, use o próximo número livre.

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

- **A. A estrutura:** a tabela `escala` ganha duas colunas:
  - `assinante_id uuid null references militar(id) on delete set null`;
  - `assinante_funcao text null`, com no máximo 80 caracteres e sem espaços nas pontas.

  É uma estrutura provisória, até o QOD. Ela não liga o militar a um cargo na unidade, e não há tabela nova.
- **B. O que sai no PDF** (`documentos/escala-do-mes.ts:77-84`):
  - **com o militar:** a primeira linha, em negrito, traz o nome completo e o posto, no formato de hoje (`NOME COMPLETO · Posto`). A segunda traz a função digitada;
  - **com o militar e sem a função:** só a primeira linha;
  - **sem o militar:** como hoje, só a linha da assinatura e `Comandante da {sigla}`, e a função digitada é ignorada.
- **C. Quem aparece na escolha:** qualquer militar ativo da corporação, pela mesma busca por nome ou matrícula que o site já usa para escolher militar num cadastro. O oficial que assina pode ser de uma unidade acima. A escolha mostra o posto e o nome de guerra, como as outras buscas.
- **D. Quem edita:** quem já edita o cadastro da escala. Os dois campos entram no mesmo formulário e no mesmo PATCH.
- **E. O militar que muda de unidade ou de posto** continua assinando. O PDF lê o posto e o nome da ficha na hora em que é gerado. Só deixa de assinar se o militar for apagado (`on delete set null`).
- **F. A importação das escalas** não ganha coluna. A importação é contrato, e os campos ficam só na tela.
- **G. `comandanteDaUnidade`** (`documentos/comandante.ts`) sai do código. O PDF lê o assinante da escala.

## Global Constraints

- Nenhum dado real: testes só com nomes e matrículas fictícios, e a marca `de_teste` na API.
- **Os textos, exatos:**
  - o título do grupo no formulário: `Quem assina a escala`;
  - os campos: `Militar` e `Função`;
  - o texto de apoio: `Sai no PDF da escala, abaixo da linha da assinatura.`;
  - o exemplo do campo Função: `Comandante da 1ª SB`.
- Os contratos (`pacotes/contratos/src/escalas.ts`):
  - `Escala` ganha `assinante: { militarId: string; posto: string; nomeGuerra: string } | null` e `assinanteFuncao: string | null`;
  - `DadosEscala` ganha os opcionais `assinanteId: z.string().uuid().nullable().optional()` e `assinanteFuncao: z.string().trim().max(80).nullable().optional()`. Sem eles, a edição não muda nada, como `resumoPorMilitar` (linha 14).
- Depois da migração, regenere o DER (`node docs/ferramentas/der/gerar-der.mjs`) e atualize a spec do esquema da tabela `escala`.

## Review Focus

1. **A edição sem os campos novos** (o PATCH de hoje, que não os manda) não apaga o assinante.
2. **A função com só espaços** vira `null`, e o PDF sai só com a primeira linha.
3. **O militar apagado:** a escala fica sem assinante, e o PDF volta a `Comandante da {sigla}`.
4. **O nome longo:** o nome e a função continuam cortados com "…" numa linha (6.161.4), sem quebrar a folha.
5. **A escala dos oficiais,** que também gera o PDF da escala do mês, imprime o assinante dela.

---

### Tarefa 1: a migração, o cadastro e o PDF (API)

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0099_escala_assinante.sql`. A guarda é a da 0097: só age se a coluna ainda não existe. Sem o prefixo do esquema.
- `pacotes/contratos/src/escalas.ts`: o contrato do Global Constraints.
- `apps/api/src/cadastros/escalas.ts`:
  - a leitura (linhas 108-120) traz o assinante, com o posto e o nome de guerra;
  - o PATCH (linha 279) grava os dois campos com `coalesce`, como `resumo_por_militar`;
  - o militar inexistente responde 400 por campo, com `Escolha um militar da lista.`.
- `apps/api/src/documentos/escala-do-mes.ts:77-84`: a assinatura vem da escala, pela decisão B. `Assinatura.cargo` (`folha.ts:15`) passa a ser `string | null`, e `assinatura()` (`folha.ts:771-787`) não desenha a segunda linha quando ele é `null`.
- Apagar: `apps/api/src/documentos/comandante.ts`.
- Testes: `apps/api/test/escalas.test.ts`, mais o teste do PDF da escala do mês que já confere a assinatura.

- [ ] **Passo 1: os testes que falham.**
  - `o PATCH grava o assinante e a função, e a leitura os devolve com o posto e o nome de guerra`;
  - `o PATCH sem os campos novos não apaga o assinante` (Review Focus 1);
  - `a função só com espaços vira null` (Review Focus 2);
  - `o militar que não existe dá 400 no campo`;
  - no PDF, os casos da decisão B:
    - `com o militar e a função, a assinatura traz "NOME COMPLETO · Posto" e a função`;
    - `com o militar e sem a função, só a primeira linha`;
    - `sem o militar, "Comandante da {sigla}"`;
  - `o militar apagado deixa a escala sem assinante` (Review Focus 3).
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: mutações.** Prove que os testes pegam cada uma e desfaça:
  - o PATCH sem o `coalesce`;
  - a segunda linha sempre desenhada;
  - a migração sem a guarda.
- [ ] **Passo 4:** regenere o DER e atualize a spec do esquema. Faça o commit.
  `git commit -m "6.161.1: quem assina a escala (migração 0099) e a assinatura do PDF"`

### Tarefa 2: o formulário da escala (skill frontend-design)

**Arquivos:**
- `apps/web/src/routes/_app/escalas/$id.tsx`: o grupo `Quem assina a escala`, depois dos campos do documento (o título, os militares, os dias e o resumo por militar).
  - Em `Militar` fica a busca da decisão C, com um botão para tirar a escolha.
  - Em `Função` fica um campo de texto, de até 80 caracteres.
  - O texto de apoio vai embaixo, e os dois campos vão no mesmo salvar do formulário.
- Testes: o teste do site da tela da escala, em `apps/web/src/__testes__/`, no arquivo que já testa `$id.tsx`.

- [ ] **Passo 1: os testes que falham.**
  - `escolher o militar e digitar a função manda assinanteId e assinanteFuncao no salvar`;
  - `tirar a escolha manda assinanteId: null`;
  - `a escala com assinante abre com o militar e a função preenchidos`.
- [ ] **Passo 2:** rode e veja falhar. Implemente. Rode e veja passar.
- [ ] **Passo 3: confira no navegador,** com a API de mentira e dados fictícios, a 1440 px e a 390 px. Gere o PDF da escala do mês e veja a assinatura.
- [ ] **Passo 4:** commit.
  `git commit -m "6.161.1: o cadastro da escala escolhe quem assina e a função"`

### Tarefa 3: as regras

- O verbete ou a regra do documento em PDF que fala da assinatura do comandante passa a dizer: "A assinatura é de quem o cadastro da escala indica (o militar e a função digitada); sem ninguém indicado, sai a linha com 'Comandante da {sigla}' (decisão do usuário de 13/12/2026, provisória até o QOD)."
  - Procure "assinatura" em `docs/negocio/regras/` e em `docs/negocio/glossario.md`.
  - Se nada falar dela, acrescente uma frase na regra do documento em PDF.
- [ ] Commit: `git commit -m "6.161.1: a regra da assinatura da escala"`

## Para a VALIDAÇÃO (roteiro, 3 minutos; só militares fictícios, no Laboratório ou numa seção de teste)

1. Em Escalas, abra uma escala. Em `Quem assina a escala`, escolha um militar fictício, digite `Comandante da 1ª SB` e salve.
2. Gere o PDF da escala do mês. Abaixo da linha da assinatura saem o nome completo e o posto, em negrito, e embaixo `Comandante da 1ª SB`.
3. Apague a função e salve. O PDF sai só com o nome e o posto.
4. Tire o militar e salve. O PDF volta a `Comandante da <sigla>`, sem nome.

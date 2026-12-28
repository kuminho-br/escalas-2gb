# 6.312: sai a "Função do adjunto de dia" — plano

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`). Sonnet high executa; Opus medium revisa (só leitura).

**Objetivo:** sai das Configurações da escala (aba Equipes) o campo "Função do adjunto de dia", e com ele tudo o que o sistema fazia sozinho com o adjunto. Nas Funções padrão, a vaga do adjunto vira uma vaga como as outras.

**Origem:** item 270 do pool da VALIDAÇÃO, decidido pelo usuário em 27/12/2026. Motivo: com as Funções padrão, o próprio escalante diz quem é o adjunto.

**Base:** a `main` de hoje (depois do #876). **Migração 0133, aplicada DEPOIS do deploy**: o código deste PR para de ler a tabela.

## Regras (fixas)

1. **Sai o campo** "Função do adjunto de dia" da aba Equipes (`FuncaoDoAdjunto.tsx`, o uso em `configuracoes-da-escala.tsx`, `apps/web/src/api/funcao-do-adjunto.ts`), e sai também a rota (`funcao-do-adjunto-rotas.ts` e o registro em `rotas-do-sistema.ts`).
2. **Sai o adjunto automático da pré-escala** (RN-139, 6.163):
   - a gravação não põe mais o mais antigo do Pronto na vaga do adjunto (`pre-escala.ts` e o trecho de `escala/rotas.ts:187`, com `retificarDoAdjunto`);
   - a prévia perde `adjuntos`, `funcaoDoAdjunto` e `adjuntoTrocado` (`contratos/pre-escala.ts`) e os textos deles em `GerarPreEscala.tsx`.
3. **Sai o aviso ao escalar à mão** "<posto> X é mais antigo que o graduado de dia (<posto> Y).": sai `adjunto-do-dia.ts` e as três chamadas de `avisoDoAdjunto` (`escala/rotas.ts:326` e `:362`, `grade/rotas.ts:134`). O resto da resposta dessas rotas não muda.
4. **Nas Funções padrão** (RN-144; `funcoes-padrao.ts`, `contratos/funcoes-padrao.ts` e `FuncoesPadrao.tsx`), a vaga do adjunto vira uma vaga comum:
   - sai a sugestão do mais antigo (o selo "Sugestão" e o `sugestao` que vinha da função do adjunto). O GET lê o gravado ou o do mês anterior, e só;
   - sai a troca automática ("Adjunto trocado");
   - a função pode ter reserva e acúmulo, como as outras: sai `funcaoDoAdjuntoId` do contrato e a recusa que dependia dele (6.192);
   - vazia, a prévia avisa como nas outras vagas.
5. **Os padrões já salvos** continuam como estão: quem estava gravado na vaga dessa função continua nela.
6. **A função "ADJUNTO DE DIA" do catálogo do ESE não muda.**
7. **A migração 0133** (`0133_funcao_do_adjunto_sai.sql`) apaga a tabela `funcao_do_adjunto` (criada na 0122), com `drop table if exists`. Decisão da PLANEJAMENTO: tirar a tabela em vez de deixá-la sem uso, porque nenhum leitor fica.
   - Os testes de migração que leem a tabela (`migracao-0122.test.ts`) passam a migrar só até a 0132 (`bancoDeTesteAte`, como na 6.307.3).
   - O `docs/ferramentas/der/blocos.json` perde a tabela, se ela estiver lá.
   - Regenere o DER (`docs/der/`).
8. **Docs:**
   - RN-139 sai do catálogo de regras, e o conceito "adjunto de dia" fica só no glossário: é a função que o escalante escolhe nas Funções padrão;
   - RN-144 e RN-103 passam a dizer o que vale agora;
   - a ajuda das Funções padrão e a de Configurações, em `textos-iniciais.ts`, se citarem o adjunto automático. Se a 6.311 já estiver mesclada, parta dela; senão, não mexa nas linhas de Turnos;
   - a linha em `docs/decisoes.md`, que já está no PR do plano.

## Arquivos

- Apagar: `apps/api/src/escala/{adjunto-do-dia,funcao-do-adjunto,funcao-do-adjunto-rotas}.ts`, `apps/web/src/componentes/configuracoes/FuncaoDoAdjunto.tsx`, `apps/web/src/api/funcao-do-adjunto.ts`, e os testes só deles: `aviso-do-adjunto.test.ts`, `funcao-do-adjunto.test.ts` e `pre-escala-adjunto.test.ts`.
- Alterar: `apps/api/src/escala/{funcoes-padrao,pre-escala,rotas}.ts`, `apps/api/src/grade/rotas.ts`, `apps/api/src/rotas-do-sistema.ts`, `pacotes/contratos/src/{funcoes-padrao,pre-escala}.ts`, `apps/web/src/componentes/escala-do-mes/{FuncoesPadrao,GerarPreEscala}.tsx`, `apps/web/src/routes/_app/configuracoes-da-escala.tsx`.
- Criar: `apps/api/banco/migracoes/0133_funcao_do_adjunto_sai.sql`.
- Testes que mudam: `funcoes-padrao.test.ts`, `pre-escala-funcoes-padrao.test.ts`, `travas-nas-rotas.test.ts`, `migracao-0122.test.ts` e, no site, `funcoes-padrao.test.tsx`, `configuracoes.test.tsx`, `escala-do-mes.test.tsx`, `grade-lote.test.tsx`, `grade-painel.test.tsx` e `ajuda-das-funcoes.test.tsx`. Confira também os testes das Instruções e do acervo que aparecem no `grep adjunto`. As Instruções não usam o campo, mas os testes podem semeá-lo.
- Testes novos:
  - `apps/api/test/sem-funcao-do-adjunto.test.ts`:
    - `preEscalaNaoPoeOAdjunto`: com uma guarnição que tem a função de graduado de dia, a pré-escala não ocupa a vaga sozinha, e a prévia não traz `adjuntos`;
    - `escalarAMaoNaoAvisaDoAdjunto`: escalar uma praça mais antiga que o graduado do dia não traz o aviso;
    - `funcaoDoAdjuntoAceitaReservaEAcumulo`: nas Funções padrão, a função do adjunto aceita reserva e acúmulo;
    - `semSugestaoDoMaisAntigo`: sem gravado e sem mês anterior, ninguém vem na vaga do adjunto;
    - `padraoSalvoContinua`: o padrão já gravado na vaga do adjunto continua;
    - `rotaSaiu`: `GET /unidades/:u/funcao-do-adjunto` dá 404.
  - `apps/api/test/migracao-0133.test.ts`: depois da 0133 a tabela não existe, e a 0133 roda duas vezes sem erro.

## Tarefas

### Tarefa 1: o código para de usar o adjunto (regras 1 a 6)
- [ ] **Passo 1:** os testes novos de `sem-funcao-do-adjunto.test.ts`, vistos falhar.
- [ ] **Passo 2:** a mudança na API, nos contratos e no site; apagar os arquivos e os testes só deles.
- [ ] **Passo 3:** `grep -rn "adjunto" apps/api/src apps/web/src pacotes/contratos/src` só acha o que é do ESE ("ADJUNTO DE DIA" no catálogo), textos e comentários atualizados. Passam os testes listados.
- [ ] **Passo 4: commit** `6.312: sai a função do adjunto de dia; a vaga do adjunto vira vaga comum`.

### Tarefa 2: a migração 0133 e os documentos (regras 7 e 8)
- [ ] **Passo 1:** `migracao-0133.test.ts`, visto falhar.
- [ ] **Passo 2:** a migração, os testes de migração antigos, o DER e os documentos.
- [ ] **Passo 3:** `pnpm test && pnpm typecheck && pnpm build:vercel` (por arquivo, se a suíte travar).
- [ ] **Passo 4: commit** `6.312: a migração 0133 tira a tabela da função do adjunto`.

## Foco da revisão

- Uma escala publicada que tinha o adjunto posto pela pré-escala: gerar de novo não tira nem move ninguém. A pré-escala só deixa de pôr.
- A prévia das Funções padrão de um mês sem nada gravado: nenhuma vaga vem preenchida, e o aviso de vaga vazia cobre a do adjunto.
- Uma unidade de baixo que herdava a função de cima: nada quebra, porque nada lê mais a tabela.
- Entre o deploy e a 0133, a tabela existe e ninguém a lê.

Antes de enviar: `pnpm test && pnpm typecheck && pnpm build:vercel`.

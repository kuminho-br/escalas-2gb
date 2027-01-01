# 9.4.5: a planilha da estrutura na ordem da tela

> **Para quem executa:** use superpowers:executing-plans. Sonnet (high) executa e Opus (medium) revisa, com o model explícito. Passos com caixa (`- [ ]`).

**Objetivo:** no "Baixar planilha" da Estrutura, as unidades saem na ordem da árvore da tela: a de cima antes das de baixo, e as irmãs pela sigla, contando os números ("2ª SB" antes de "10ª SB").

**Origem:** achado da UNIVERSIDADE ao gravar o vídeo; o usuário mandou enviar (01/01/2027). Hoje `linhasDaEstrutura` (`apps/api/src/importacao/estrutura.ts`) ordena por `u.caminho`, e cada rótulo do caminho é o id (uuid) da unidade (gatilho `unidade_montar_caminho`, migração 0035). As irmãs saem numa ordem que muda de um banco para outro.

**Tamanho:** API só; sem migração, sem tela.

## Restrições

- A ordem é a de `ordemDaArvore` em `apps/api/src/arvore.ts`: as siglas do alto até a unidade, comparadas com `porSigla`. É a mesma das Cotas (`cadastros/cotas.ts`, `trilha`) e da exportação das cotas. Nada de comparação nova.
- A trilha sai do banco como em `cotas.ts`: `array(select a.sigla::text from unidade a where u.caminho <@ a.caminho order by nlevel(a.caminho))`. A ordenação é feita em TypeScript, depois da consulta.
- Nada mais muda na planilha: as colunas, o caminho mínimo, a extinta de fora, o modelo e a importação ficam como estão.

## Tarefa 1: a ordem da árvore na planilha

**Arquivos:**
- Modificar: `apps/api/src/importacao/estrutura.ts` (`linhasDaEstrutura`: a trilha na consulta e `rows.sort((a, b) => ordemDaArvore(a.trilha, b.trilha))`; sai o `order by u.caminho`).
- Teste: `apps/api/test/estrutura-planilha.test.ts`.

- [ ] **Passo 1: o teste que falha.** `as irmãs saem pela sigla, contando os números, qualquer que seja o id`: cria, debaixo da mesma mãe fictícia, três irmãs com ids escolhidos para ficarem fora da ordem pela sigla (por exemplo, `10ª SB` com o menor uuid, `2ª SB` com o maior e `3ª SB` no meio), cada uma com uma filha. Espera as linhas, em ordem: a mãe, `2ª SB`, a filha dela, `3ª SB`, a filha dela, `10ª SB`, a filha dela. Os ids fixos garantem que o teste falhe com o `order by u.caminho` de hoje.
- [ ] **Passo 2:** rodar `pnpm --filter api exec vitest run test/estrutura-planilha.test.ts` e ver o novo falhar (e os outros passarem).
- [ ] **Passo 3:** trocar a ordem em `linhasDaEstrutura`, como em Restrições.
- [ ] **Passo 4:** rodar de novo e ver passar; rodar também `estrutura.test.ts`, `estrutura-carga.test.ts`, `levantamento-heranca`, `nada-preso-ao-tipo` e os de tráfego que leem a estrutura (`trafego-*`), sem subir nenhum teto.
- [ ] **Passo 5:** `pnpm test && pnpm typecheck && pnpm build:vercel` (por lotes se a suíte travar); commit `9.4.5: a planilha da estrutura na ordem da tela`.

## Foco da revisão

1. A mãe continua antes das filhas, também quando a filha tem sigla "menor" que a da mãe (ex.: a mãe `DInter/1` e a filha `1ª SB`).
2. Com `?raiz=`, a trilha parte do alto da árvore; a ordem continua certa debaixo da raiz escolhida.
3. Baixar e carregar de volta sem mexer em nada continua sem mudar nada.

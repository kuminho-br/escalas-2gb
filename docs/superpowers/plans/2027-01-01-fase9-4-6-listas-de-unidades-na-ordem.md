# 9.4.6: as outras listas de unidades na ordem da árvore

> **Para quem executa:** use superpowers:executing-plans. Sonnet (high) executa e Opus (medium) revisa, com o model explícito. Passos com caixa (`- [ ]`).

**Objetivo:** as listas de unidades que ainda saem na ordem dos códigos internos passam à ordem da árvore da tela: a de cima antes das de baixo, e as irmãs pela sigla, contando os números.

**Origem:** achado do revisor na 9.4.5 ([plano](2027-01-01-fase9-4-5-planilha-da-estrutura-na-ordem.md), #953), mesmo defeito: `order by u.caminho`, e o caminho é feito dos ids (gatilho `unidade_montar_caminho`, migração 0035). O site não reordena essas listas. Decisão pequena da PLANEJAMENTO: vale a mesma regra que o usuário mandou aplicar na planilha.

**Tamanho:** API só; sem migração, sem mudança de tela além da ordem.

## Restrições

- A ordem é a de `ordemDaArvore` e `porSigla` em `apps/api/src/arvore.ts`, como na 9.4.5 e nas Cotas. Nada de comparação nova.
- A trilha sai do banco como em `cadastros/cotas.ts`: `array(select a.sigla::text from unidade a where u.caminho <@ a.caminho order by nlevel(a.caminho)) as trilha`, e a ordenação é feita em TypeScript depois da consulta.
- As consultas continuam com o mesmo filtro e o mesmo número de idas ao banco; os testes `trafego-*` não sobem teto.

## Tarefa 1: as unidades para dar e delegar nível de acesso

**Arquivos:** `apps/api/src/usuarios/rotas.ts` (as duas consultas com `order by u.caminho`: a de `unidadesParaPapel`, perto da linha 121, e a de `quemPodeDelegar`, perto da 141). Teste no arquivo de testes que já cobre o acesso ao sistema do militar (procure `unidadesParaPapel` em `apps/api/test`).

- [ ] **Passo 1: o teste que falha.** `as unidades para dar nível de acesso saem na ordem da árvore, qualquer que seja o id`: três irmãs fictícias debaixo da unidade do gestor, com ids escolhidos fora da ordem pela sigla (`10ª SB` com o menor uuid, `3ª SB` no meio, `2ª SB` com o maior), cada uma com uma filha; espera `unidadesParaPapel` na ordem: a do gestor, `2ª SB`, filha, `3ª SB`, filha, `10ª SB`, filha. O mesmo para `unidadesParaDelegar`.
- [ ] **Passo 2:** rodar e ver falhar.
- [ ] **Passo 3:** trilha na consulta e `rows.sort((a, b) => ordemDaArvore(a.trilha, b.trilha))` antes do `comRotulo`.
- [ ] **Passo 4:** rodar e ver passar.

## Tarefa 2: as unidades dos Links úteis

**Arquivos:** `apps/api/src/links-da-unidade/links.ts` (`unidadesDoAlcance`, perto da linha 75). Teste no arquivo que já cobre os links da unidade (procure `unidadesDoAlcance` ou a rota dele em `apps/api/test`).

- [ ] **Passo 1: o teste que falha**, com as mesmas três irmãs e filhas: a lista sai na ordem da árvore.
- [ ] **Passo 2:** ver falhar. **Passo 3:** trilha e `ordemDaArvore`. **Passo 4:** ver passar.

## Tarefa 3: a raiz de quem tem nível em duas unidades da mesma altura

**Arquivos:** `apps/api/src/cadastros/estrutura.ts` (`raizDaPessoa`, hoje `order by nlevel(a.caminho), a.caminho limit 1`: no empate de altura, quem decide é o id). Teste no arquivo que já cobre a raiz da árvore (procure `raizDaPessoa` em `apps/api/test`).

- [ ] **Passo 1: o teste que falha.** `com nível em duas unidades da mesma altura, a árvore começa pela de sigla menor, contando os números`: a conta tem nível em `10ª SB` (menor uuid) e em `2ª SB` (maior uuid), irmãs; espera a raiz `2ª SB`.
- [ ] **Passo 2:** ver falhar. **Passo 3:** trazer as unidades da menor altura (sem `limit 1`) e escolher com `porSigla`. **Passo 4:** ver passar.

## Fechamento

- [ ] Rodar os arquivos das três tarefas, `levantamento-heranca`, `nada-preso-ao-tipo`, `so-consulta` e os `trafego-*`; depois `pnpm test && pnpm typecheck && pnpm build:vercel` (por lotes se a suíte travar).
- [ ] Commits `9.4.6: …`, um por tarefa.

## Foco da revisão

1. A mãe continua antes das filhas, também quando a filha tem sigla "menor" que a da mãe.
2. Nenhuma das listas muda de conteúdo, só de ordem (o mesmo filtro, as mesmas unidades).
3. Se achar outra lista de unidades com `order by u.caminho` que chega à tela sem reordenar, conte no resumo; não corrija fora destas três.

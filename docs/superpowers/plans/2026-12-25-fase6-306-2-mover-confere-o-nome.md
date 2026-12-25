# 6.306.2: mover a unidade confere o nome único na linha — plano

> **Para quem executa:** use superpowers:executing-plans (ou subagent-driven-development). Os passos usam caixas (`- [ ]`). Sonnet high executa; Opus medium revisa (só leitura).

**Objetivo:** mover uma unidade para outra unidade de cima (a troca de `mae_id`) passa a ser recusado quando algum item da unidade, ou de uma abaixo dela, tem o mesmo nome de um item da nova linha de cima. Valem serviço, escala, guarnição, função e equipe. A recusa vem com a lista dos nomes repetidos.

**Por quê:** a regra da 6.306 (migração 0130) confere o nome ao criar, ao renomear e ao trocar a dona do item. Mas mover a unidade muda a linha de toda a subárvore sem tocar nos itens. Por exemplo, uma seção com "PE Seguro" movida para um GB que já tem "PE Seguro" passa a repetir o nome sem aviso. Decisão do usuário, 25/12/2026: "conferir ao mover".

**Base:** a `main` depois do #849. **Sem migração.** A conferência fica no núcleo (`alterarUnidade`), que é o único caminho do mover: a rota da tela (`estrutura.ts`) e a carga da planilha da Estrutura (`importacao/estrutura-carga.ts`) passam por ele.

## Regras (fixas)

1. **O que conferir:** para cada um dos 5 cadastros, os itens cuja dona é a unidade movida ou uma abaixo dela (`d.caminho <@ un.caminho`) contra os itens cuja dona é o **destino ou uma acima dele** (`a.caminho @> destino.caminho`). A comparação é `lower(btrim(nome))`, a mesma da 0130. Desativados e guardados contam, como na 0130.
   - Os itens da própria subárvore entre si não são conferidos: a linha deles não muda.
2. **Concorrência:** antes de conferir, tomar os mesmos 5 advisory locks da 0130, `pg_advisory_xact_lock(hashtext('nome_unico_' || <tabela>))`, na ordem servico, escala, guarnicao, funcao, equipe. Assim um item criado ao mesmo tempo no destino espera o mover terminar.
3. **Recusa:** 409, com `campos: { maeId: <texto> }` e `nomesRepetidos: { cadastro, nome, unidadeDeBaixo, unidadeDeCima }[]`, no máximo 20 itens, na ordem de cadastro e nome. Textos exatos:
   - erro, com N repetidos (N = total, mesmo acima de 20): `Não dá para mover: <N> nomes já existem na nova linha da árvore. Troque os nomes antes de mover.` Com N = 1: `Não dá para mover: "<nome>" (<cadastro>) de <unidade de baixo> já existe em <unidade de cima>. Troque o nome antes de mover.`
   - `cadastro`, na língua da tela: serviço, escala, guarnição, função, equipe.
   - as unidades pela **sigla**.
4. **A conferência roda só quando a unidade muda de lugar** (`muda === true`). Renomear a unidade não confere nada.
5. **A carga da Estrutura:** a linha da planilha que move recebe a recusa como qualquer outra falha de `alterarUnidade`, isto é, a linha com problema e o texto da regra 3. Nada muda na carga além disso.
6. **A tela:** a recusa aparece no campo da unidade de cima (`maeId`), como as recusas que já existem (`MSG_CICLO`, `MSG_EXTINTA`). Se o diálogo de mover só mostra `erro`, basta isso. Listar `nomesRepetidos` na tela é opcional nesta entrega. Se der para fazer em até ~20 linhas no componente do mover, mostre uma lista simples abaixo da mensagem; senão, anote nos adiados.

## Arquivos

- `apps/api/src/cadastros/estrutura-nucleo.ts`:
  - `export async function nomesRepetidosAoMover(c: Consulta, unidadeId: string, destinoId: string): Promise<{ total: number; itens: NomeRepetidoAoMover[] }>`, uma consulta só (um `union all` dos 5 cadastros), mais `msgNomesRepetidosAoMover(...)`;
  - chamada em `alterarUnidade`, dentro de `if (muda)`, depois de `conferirMovimento` e depois das travas `for update`. Os advisory locks vêm antes da consulta.
- `pacotes/contratos`: o tipo `NomeRepetidoAoMover = { cadastro: 'servico' | 'escala' | 'guarnicao' | 'funcao' | 'equipe'; nome: string; unidadeDeBaixo: string; unidadeDeCima: string }`, se o site usar. Se não, fica só na API.
- Testes: `apps/api/test/mover-confere-nome-na-linha.test.ts` (novo), com a regra da linha ligada, como em `nome-unico-na-linha.test.ts`.
- Docs:
  - RN-111 (`docs/negocio/regras/servicos-e-guarnicoes.md`): uma frase, "mover a unidade confere a nova linha";
  - a RN da estrutura que fala do mover, se houver;
  - linha na `docs/decisoes.md` (25/12, decisão do usuário);
  - LEIAME dos planos.

## Tarefas

### Tarefa 1: a conferência no núcleo

- [ ] Teste `moverRecusaNomeRepetido`: CBMPE > 2º GB (com o serviço "PE Seguro") e CBMPE > 3º GB > 1ª SB (com "PE Seguro"). Mover a 1ª SB para o 2º GB pela rota PATCH da unidade (a que a tela usa) dá 409, com o texto exato de N = 1 e `nomesRepetidos` de 1 item `{ cadastro: 'servico', nome: 'PE Seguro', unidadeDeBaixo: '1ª SB', unidadeDeCima: '2º GB' }`. A `mae_id` da 1ª SB não muda.
- [ ] Teste `moverConfereAbaixoDaMovida`: o nome repetido está numa unidade **abaixo** da movida. A recusa também sai.
- [ ] Teste `moverConfereOsCinco`: um item repetido em cada cadastro (serviço, escala, guarnição, função, equipe), todos semeados direto no banco. Resultado: N = 5, o texto do plural e os 5 em `nomesRepetidos`.
- [ ] Teste `moverSemRepetidoPassa`: nomes diferentes. O mover grava como hoje.
- [ ] Teste `moverConfereCaixaEEspaco`: "pe seguro " contra "PE Seguro" também é recusado.
- [ ] Teste `desativadoConta`: o item do destino está desativado, e a recusa sai mesmo assim.
- [ ] Teste `renomearUnidadeNaoConfere`: com nomes repetidos na nova linha, só trocar a sigla da unidade, sem mover, grava.
- [ ] Teste `cargaDaEstruturaRecusaALinha`: a planilha da Estrutura que move a 1ª SB para o 2º GB volta com a linha com problema e o texto exato. Nada é gravado.
- [ ] Rodar e ver falhar; implementar; rodar e ver passar. Rodar também os testes da estrutura (`estrutura*`, `mover*`, `importacao-estrutura*`) e `nome-unico-na-linha.test.ts`.
- [ ] Commit.

### Tarefa 2: tela (opcional, regra 6), docs e verificação

- [ ] Tela, se couber. Senão, anotar nos adiados.
- [ ] Docs, como na lista de arquivos.
- [ ] `pnpm typecheck` e `pnpm build:vercel` com exit 0. Testes por arquivo dos assuntos tocados.
- [ ] Revisão Opus medium (só leitura). Commit e push. Resumo à PLANEJAMENTO.

## Foco da revisão

1. Mais de 20 repetidos: `total` conta todos, e a lista para em 20.
2. Mover para uma unidade da **própria linha de cima**, como subir um nível para a avó: a regra 1 também vale, porque as de cima continuam na linha. Na prática não há repetido novo, já que a 0130 já conferia. Não pode haver falso positivo do item da própria subárvore com ele mesmo.
3. O laboratório: a consulta não usa o prefixo do esquema, como a 0130.
4. Tráfego: uma consulta para os 5 cadastros, não cinco.
5. A extinção e a exclusão da unidade não mudam.

# 6.293: "Pronto só no dia da equipe" vira uma opção das Regras do processo

> **Para quem executa:** use superpowers:executing-plans. O Sonnet high executa e o Opus medium revisa, com o model explícito. Os passos usam caixas `- [ ]`.

**Objetivo:** a regra da 6.234 (RN-167), que tira o militar do Pronto da lista de candidatos fora do dia da equipe dele, passa a ser um parâmetro `simnao` em Configurações da escala › Regras do processo. O parâmetro vem ligado.

**Arquitetura:** a regra já depende de um ciclo lido por unidade e mês, uma vez por pedido (`lerCiclo` em `escala/ciclo-do-mes.ts`). O parâmetro é lido nesse mesmo ponto e com a mesma memória por `unidade|mês`. Se estiver desligado, `cicloDoDia` devolve `null`, e sem ciclo a lista não esconde ninguém (é o caminho que já existe para a unidade sem âncora). Não entra nenhuma consulta por candidato.

**Tecnologia:** Hono e Postgres na API, o cadastro genérico de parâmetros (`PARAM_SISTEMA_NOVO` e `CHAVES_SISTEMA`) e React no site.

**Origem:** o item 253 do Pool da validação, decisão do usuário de 22/12/2026.

## Restrições gerais

- A chave é `PRONTO_SO_NO_DIA_DA_EQUIPE`, de tipo `simnao`, com padrão `true`, no grupo `Escala`.
- O rótulo é "Pronto só no dia da equipe".
- A descrição é "Ligada, o militar do Pronto só aparece como candidato no turno do Pronto nos dias da equipe dele.".
- Sem migração: o cadastro genérico guarda o valor por unidade e por vigência, e a unidade de baixo herda o da unidade de cima, como `REMESSA_DIA_LIMITE` (6.273).
- **O mês que vale é o do dia da vaga** (`v.data.slice(0, 7)`), o mesmo que `lerCiclo` já usa.
- **A unidade que vale é a da lotação do militar**, a mesma cujo ciclo é lido. Decisão minha, provisória: o rodízio das equipes é da unidade de lotação, e com a herança a escolha feita no 2º GB vale para todas as seções abaixo.
- **Desligada, o militar do Pronto é candidato normal em qualquer dia, sem aviso.** Isso vale nas mesmas listas em que a regra age hoje: Escolher militar da Escala do mês e do Efetivo do dia, os livres do Trocar, o Adicionar serviço e o lote da Grade. No lote, a célula deixa de travar com "Não é o dia da equipe".
- Ligada, tudo fica como hoje.

## O que a revisão deve olhar

1. **Duas unidades no mesmo pedido.** Se a 1ª SB desliga a regra e a 2ª SB não, os candidatos da 1ª SB entram e os da 2ª SB continuam fora do dia, na mesma lista. O teste com as duas unidades fica na Tarefa 1.
2. **A virada do mês.** Desligada em janeiro e ligada em dezembro: a vaga de 31/12 segue a regra, e a de 01/01 não. O teste também fica na Tarefa 1.
3. **A herança.** O 2º GB desliga, e a seção sem valor próprio herda. O teste também fica na Tarefa 1.
4. **Tráfego.** No máximo uma consulta a mais por unidade e mês do pedido, e nunca uma por candidato. Os tetos de `trafego-*` não devem mudar. Se mudarem, diga quanto.
5. **A gravação não muda.** A gravação, o Desfazer, a permuta e a pré-escala já não usam a regra (comentário de `avaliarFaixa`) e continuam assim.

---

### Tarefa 1: o parâmetro e a leitura no ciclo

**Arquivos:**
- Modificar: `pacotes/dominio/src/parametros-sistema-novo.ts`, que recebe a definição nova depois de `REMESSA_DIA_LIMITE`.
- Modificar: `apps/api/src/cadastros/configuracoes.ts`, que recebe `PRONTO_SO_NO_DIA_DA_EQUIPE` no fim de `CHAVES_SISTEMA`.
- Modificar: `apps/api/src/escala/ciclo-do-mes.ts`, em `cicloDoDia`.
- Teste: `apps/api/test/escala-pronto-equipe-do-dia.test.ts`, o mesmo arquivo da 6.234, e `apps/api/test/configuracoes.test.ts`.

**Interfaces:**
- Produz: `cicloDoDia(c, unidadeId, mes)` devolve `null` quando `parametroEmVigor(c, unidadeId, 'PRONTO_SO_NO_DIA_DA_EQUIPE', mes) !== true`. `lerCiclo` não muda e continua guardando a promessa por `unidade|mês`.

- [ ] **Passo 1: escrever os testes que falham**, em `escala-pronto-equipe-do-dia.test.ts`, com nomes fictícios:
  - `desligada na unidade, o militar do Pronto de outra equipe aparece como candidato no turno do Pronto`: grava o parâmetro com `valor: false` para a 1ª SB a partir do mês da vaga; o militar da equipe B no dia da equipe A está em `aptos`, sem motivo.
  - `ligada (padrão), segue fora do dia como na 6.234`: sem parâmetro gravado, o mesmo militar não está nos candidatos.
  - `herda da unidade de cima`: o parâmetro gravado só no 2º GB, com `false`, também libera o militar lotado na 1ª SB.
  - `vale o mês da vaga`: gravado com `false` a partir de janeiro, a vaga de 31/12 ainda esconde o militar, e a de 01/01 não esconde.
  - `duas unidades no mesmo pedido`: a 1ª SB com `false` e a 2ª SB sem valor; na mesma faixa, o militar da 1ª SB entra, e o da 2ª SB, fora do dia, não entra.
- [ ] **Passo 2:** em `configuracoes.test.ts`, a lista de chaves ganha `PRONTO_SO_NO_DIA_DA_EQUIPE` no fim, e `doCatalogo(lista, 'PRONTO_SO_NO_DIA_DA_EQUIPE')` bate com `{ valor: true, origem: 'padrao', rotulo: 'Pronto só no dia da equipe' }`.
- [ ] **Passo 3:** rode `pnpm --filter api exec vitest run test/escala-pronto-equipe-do-dia.test.ts test/configuracoes.test.ts`. Os testes novos devem falhar.
- [ ] **Passo 4:** acrescente a definição em `PARAM_SISTEMA_NOVO` (os valores estão em "Restrições gerais"), a chave em `CHAVES_SISTEMA` e, no começo de `cicloDoDia`, `if ((await parametroEmVigor(c, unidadeId, 'PRONTO_SO_NO_DIA_DA_EQUIPE', mes)) !== true) return null;`, com o comentário `// 6.293 (RN-167): desligada na unidade (herdada de cima), não há rodízio a conferir`.
- [ ] **Passo 5:** rode de novo os dois arquivos, e também `test/escala-candidatos.test.ts`, `test/lote-da-grade.test.ts` e `test/grade-lote*.test.ts`, se existirem. Tudo deve passar.
- [ ] **Passo 6:** faça o commit, com a mensagem `6.293: "Pronto só no dia da equipe" vira parâmetro da unidade (padrão ligado)`.

### Tarefa 2: o lote da Grade e o tráfego

**Arquivos:**
- Ler: `apps/api/src/escala/lote.ts`, por volta da linha 119, onde `equipeDoDia = novosCiclosLidos()`. O lote passa pelo mesmo `avaliarFaixa` com `equipeDoDia`, então não deve precisar de mudança.
- Teste: o arquivo do lote da Grade da API (`lote-da-grade.test.ts`) e `trafego-*`.

- [ ] **Passo 1: escreva o teste que falha:** `lote: desligada, a célula fora do dia da equipe não trava`. No mapa do lote do turno do Pronto, o militar de outra equipe deixa de ter a trava `FORA_DO_DIA_DA_EQUIPE` ("Não é o dia da equipe").
- [ ] **Passo 2:** rode o teste. Se ele já passar por causa da Tarefa 1, registre isso no resumo. Se falhar, corrija no lote sem consulta nova por célula.
- [ ] **Passo 3:** rode todos os `apps/api/test/trafego-*` e todos os `apps/api/test/migracao-*`. O número de consultas pode subir só uma por unidade e mês, e só nas faixas com turno do Pronto. Se algum teto mudar, suba-o com a margem de sempre e diga quanto no resumo.
- [ ] **Passo 4:** faça o commit.

### Tarefa 3: a tela e a documentação

**Arquivos:**
- Conferir: `apps/web/src/routes/_app/configuracoes-da-escala.tsx`, em `RegrasDoProcesso` (linha 170). A tabela lista todo parâmetro do catálogo, menos `CICLO_DO_PRONTO_EQUIPES`, então a regra nova deve aparecer sozinha, com o Sim e Não do tipo `simnao` e "Mudar a partir de…". Só mexa na tela se não aparecer.
- Teste: o teste da tela de Configurações da escala.
- Modificar: `docs/negocio/regras/carga-expediente-choques.md`, linha da RN-167.
- Modificar: `docs/decisoes.md`, com uma linha no fim e 3 colunas.
- Modificar: `docs/superpowers/plans/LEIAME.md`, com a linha deste plano.
- Copiar: este plano para `docs/superpowers/plans/2026-12-22-fase6-293-pronto-so-no-dia-da-equipe-opcional.md`.

- [ ] **Passo 1: escreva o teste da tela:** em Regras do processo, aparece a linha "Pronto só no dia da equipe", com o valor "Sim" e a origem "padrão". O gestor muda para "Não" a partir de um mês, e o PUT de `/unidades/:u/parametros` sai com `{ chave: 'PRONTO_SO_NO_DIA_DA_EQUIPE', valor: false, vigencia }`.
- [ ] **Passo 2:** rode o teste. Ele deve passar sem mudar a tela; se não passar, faça o mínimo para a linha aparecer.
- [ ] **Passo 3: a RN-167** ganha, no fim do texto, esta frase: "É uma opção da unidade em Configurações da escala › Regras do processo ("Pronto só no dia da equipe", ligada por padrão), com vigência por mês e herdada pelas unidades de baixo; o mês é o do dia da vaga, e a unidade, a da lotação do militar. Desligada, o militar do Pronto é candidato normal em qualquer dia, sem aviso, e o lote não trava a célula (6.293, decisão de 22/12/2026)."
- [ ] **Passo 4: a linha em decisoes.md:** `| 22/12/2026 | A regra "Pronto só no dia da equipe" (RN-167, 6.234) vira uma opção das Regras do processo, ligada por padrão; desligada, o militar do Pronto volta a ser candidato normal no turno do Pronto em qualquer dia, sem aviso, e o lote da Grade não trava a célula (item 253). A unidade que vale é a da lotação do militar (provisório). | [RN-167](negocio/regras/carga-expediente-choques.md) |`
- [ ] **Passo 5: a linha no LEIAME dos planos**, no formato das outras: `| [2026-12-22-fase6-293-pronto-so-no-dia-da-equipe-opcional.md](2026-12-22-fase6-293-pronto-so-no-dia-da-equipe-opcional.md) | 6.293: "Pronto só no dia da equipe" vira opção das Regras do processo | PLANEJAMENTO | em produção (#) |`
- [ ] **Passo 6:** rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Tudo deve sair verde.
- [ ] **Passo 7:** faça o commit, empurre a branch `fase6-293-pronto-so-no-dia-da-equipe-opcional` e mande o resumo nas 8 partes, com este roteiro de validação:
  1. Configurações da escala › Regras do processo: aparece "Pronto só no dia da equipe", em Sim, com a explicação.
  2. Ligada, sem mudar nada: na Escala do mês, no Escolher militar de um turno do Pronto, o militar de outra equipe não aparece, como hoje.
  3. Mude para Não a partir deste mês: no mesmo turno, o militar de outra equipe aparece como candidato, sem aviso. No lote da Grade, a célula dele deixa de travar com "Não é o dia da equipe".
  4. No 2º GB em Não, a seção sem valor próprio herda. No mês anterior à mudança, a regra continua valendo.
  5. JES, PJES e diária não mudam, porque a regra nunca valeu neles.

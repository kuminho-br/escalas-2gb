# 6.306.1.1: o aviso da escala e da guarnição herdadas só quando a planilha difere — plano

> **Para quem executa:** use superpowers:executing-plans. Os passos usam caixas (`- [ ]`). Sonnet high executa; Opus medium revisa (só leitura).

**Objetivo:** na importação, os avisos `Escala <nome>: é herdada de …` e `Guarnição <nome>: é herdada de …`, que vêm da 6.306.1, passam a sair só quando a planilha traz algo **diferente** do cadastro de cima. O aviso do serviço herdado já funciona assim.

**Por quê:** quem reimporta a planilha padrão todo mês hoje recebe um aviso por escala e por guarnição herdada, mesmo quando elas são idênticas. Decisão do usuário, 25/12/2026: "avisar só quando difere".

**Decisão do usuário no mesmo dia, que não muda:** a guarnição herdada com composição inválida na planilha (CNH, limites) **continua** dando problema na linha. A planilha está errada de qualquer jeito. Esta entrega não mexe nisso.

**Base:** a `main` com o #851 (6.306.1). **Sem migração.** Só `apps/api/src/importacao/servicos-escalas.ts` e `apps/api/src/importacao/guarnicoes.ts`.

## Regras (fixas)

1. **Escala herdada:** compare com a escala de cima pelos **mesmos campos** que o importador compara numa escala própria: o título, militares e dias do documento, e o conjunto dos serviços pedidos. Para os serviços, use a lista que o importador monta para a própria (`servicosDaEscala`), aplicada ao id da herdada. Linhas da aba de vínculos para a escala herdada também contam, comparadas com a versão de vínculos em vigor no mês da planilha, pela mesma comparação da escala própria. Se algum campo difere, sai o aviso de hoje, com o mesmo texto. Se nada difere, a linha só conta em `iguais`.
   - Um campo vazio na planilha, que numa escala própria significaria "não mexer", não conta como diferença.
2. **Guarnição herdada:** compare as versões da planilha com as da guarnição de cima por `diferencasDeVersao` (`cadastros/guarnicoes-regras.ts`), a mesma da guarnição própria. As versões vêm de `versoesDasGuarnicoes` com o id da herdada. Se houver diferença, sai o aviso de hoje. Se não, a linha conta só em `iguais`.
3. O texto dos avisos não muda.
4. **Tráfego:** no máximo uma consulta a mais por cadastro (as versões ou os dados das herdadas, de uma vez), nunca uma por linha. O teste de tráfego da importação continua passando.

## Tarefas

### Tarefa 1: escala

- [ ] Teste `escalaHerdadaIgualSemAviso`: o 2º GB tem a escala "Ordinário" (título e serviços). A planilha da 1ª SB traz a mesma escala, igual. Resultado: `iguais` conta, e nenhum aviso começa com `Escala Ordinário:`.
- [ ] Teste `escalaHerdadaDiferenteAvisa`: a mesma planilha com outro título. Sai o aviso exato de hoje.
- [ ] Teste `escalaHerdadaComOutroServicoAvisa`: a planilha pede um serviço a mais. Sai o aviso.
- [ ] Ajustar os testes da 6.306.1 que esperavam o aviso de uma escala igual (`escalaHerdada` em `importacao-liga-ao-herdado.test.ts`) para usar uma planilha que difere, ou para esperar a falta do aviso.
- [ ] Ver falhar, implementar, ver passar. Commit.

### Tarefa 2: guarnição

- [ ] Teste `guarnicaoHerdadaIgualSemAviso`: o 2º GB tem "ABT 1" com a mesma composição da planilha. Sem aviso, e `iguais` conta.
- [ ] O teste `guarnicaoHerdadaComposicaoDiferente` (6.306.1) continua com o aviso.
- [ ] Teste `guarnicaoHerdadaInvalidaContinuaProblema`: composição com CNH inválida para a herdada. Continua a linha com problema (a decisão de 25/12).
- [ ] Ver falhar, implementar, ver passar. Rodar `importacao-guarnicoes`, `importacao-servicos-escalas`, `importacao-trafego`, `importacao-liga-ao-herdado` e `nome-unico-na-linha`. Commit.

### Tarefa 3: verificação

- [ ] RN-111: trocar a frase do aviso por "só quando a planilha difere". Linha no LEIAME dos planos.
- [ ] `pnpm typecheck` e `pnpm build:vercel` com exit 0. Revisão Opus medium (só leitura). Push. Resumo à PLANEJAMENTO.

## Foco da revisão

1. A diferença só de caixa ou de espaços (por exemplo, o título "ordinário" contra "Ordinário"): use a mesma comparação que a escala própria usa. Se a própria trata isso como diferença, a herdada também trata.
2. A guarnição de cima com versão futura (a do mês que vem, coberta pelo teste `guarnicaoDeCimaDoMesQueVem` da 6.306.1): compare com a versão do mês da planilha.
3. A escala herdada que aparece só na aba de vínculos.

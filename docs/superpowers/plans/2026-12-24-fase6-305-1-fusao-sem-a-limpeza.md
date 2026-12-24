# 6.305.1: o script das fusões perde a opção de apagar

> **Para quem executa:** use superpowers:executing-plans, tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** tirar do `fundir-heranca.ts` a limpeza das alocações de teste (`apagarAntesDe`, 6.305). Ela serviu para uma gravação só.

**Origem:** decisão do usuário de 24/12: "o script não deve ser usado novamente, apenas essa vez". A gravação da 6.305 no banco real foi feita em 24/12, depois da cópia das 16:37, e deu 0 recusas. Saíram 395 alocações, 40 remoções e 2 permutas de antes de 01/12/2026. Hoje não há nenhuma alocação de antes de dezembro.

**Arquitetura:** a volta ao que era antes da 6.305 no código das fusões. Só uma coisa fica: um arquivo de decisões que ainda traga `apagarAntesDe` é **recusado** por `lerDecisoes`, com mensagem, em vez de ser lido em silêncio. Assim ninguém roda o arquivo antigo achando que vai apagar. Não há migração, e as junções (6.304) continuam iguais.

**Plano anterior:** [6.305](2026-12-24-fase6-305-fusao-apaga-os-testes-antigos.md).

## Restrições gerais

- Mensagem do campo recusado (exata): `"apagarAntesDe" não existe mais: a limpeza das alocações de teste foi feita uma vez só, em 24/12/2026.` Ela vem com o prefixo de sempre de `lerDecisoes` (`Arquivo de decisões inválido: `).
- Sem `apagarAntesDe`, o relatório e a gravação ficam exatamente como na 6.304.
- Nenhum dado real em teste; nomes fictícios.

## Foco da revisão

- Um arquivo de decisões com `"apagarAntesDe": null` também é recusado. A chave presente já basta, seja qual for o valor.
- A prévia e o `--aplicar` com um arquivo só de `junta` seguem com o mesmo relatório de antes, sem a seção "Apagado antes das fusões" e sem a linha do resumo.
- Nenhuma importação ficou apontando para `apagar-testes-antigos.ts` (o typecheck pega).

---

### Tarefa 1: tirar a limpeza e recusar o campo

**Arquivos:**
- Apagar: `apps/api/src/heranca/apagar-testes-antigos.ts`
- Alterar: `apps/api/src/heranca/fusoes.ts`: tirar `apagarAntesDe` de `Decisoes`, `MENSAGEM_DO_APAGAR_ANTES_DE` e `apagarAntesDeValido`; `lerDecisoes` recusa a chave.
- Alterar: `apps/api/src/heranca/executar.ts`: tirar a chamada a `apagarTestesAntigos`, a contagem final `alocacoesAntesDe` e o campo `apagados` do resultado.
- Alterar: `apps/api/src/heranca/relatorio-das-fusoes.ts`: tirar a seção "## Apagado antes das fusões", a linha do resumo e a linha do fim que vieram na 6.305.
- Alterar: `apps/api/scripts/fundir-heranca.ts`: tirar o comentário da limpeza (linha 7) e a parte da saída no terminal que conta o que foi apagado.
- Teste: `apps/api/test/fusoes-heranca.test.ts`: tirar os testes da 6.305 (bloco `apagarAntesDe…` e o de limpeza no banco, de ~1160 até o fim deles) e pôr os de baixo.

- [ ] **Passo 1: os testes que falham**

```ts
it('apagarAntesDeRecusado: o campo não existe mais e recusa o arquivo, qualquer que seja o valor', () => {
  for (const v of ['2026-12-01', null, '', 0]) {
    expect(() => lerDecisoes({ mantem: [], apagarAntesDe: v }), String(v))
      .toThrow('Arquivo de decisões inválido: "apagarAntesDe" não existe mais: a limpeza das alocações de teste foi feita uma vez só, em 24/12/2026.');
  }
});
it('semOCampoLeComoAntes: o arquivo só com junta é lido igual', () => {
  const junta = [{ cadastro: 'funcao', nome: 'Chefe', em: 'Chefe de Guarnição' }];
  expect(lerDecisoes({ mantem: [], junta })).toEqual({ mantem: [], junta });
});
```

Deixar também, no teste de banco das fusões que já existe (a junção sem limpeza), a garantia de que o relatório não contém `Apagado antes das fusões` e de que uma alocação com data de antes de dezembro, semeada no teste, **continua lá** depois do `--aplicar`.

- [ ] **Passo 2:** `pnpm --filter api test fusoes-heranca`: os novos falham (o campo hoje é aceito).
- [ ] **Passo 3:** tirar o código listado em "Arquivos" e, em `lerDecisoes`, recusar quando `'apagarAntesDe' in bruto`.
- [ ] **Passo 4:** `pnpm --filter api test fusoes-heranca levantamento-heranca heranca` passa; `grep -rn "apagarAntesDe\|apagarTestesAntigos\|alocacoesAntesDe" apps/api/src apps/api/scripts` só acha a recusa em `fusoes.ts`.
- [ ] **Passo 5:** `pnpm test && pnpm typecheck && pnpm build:vercel` passam.
- [ ] **Passo 6: commit** `6.305.1: o script das fusões perde a opção de apagar (uso único, decisão de 24/12)`.

Ao fim: no [LEIAME dos planos](LEIAME.md), a linha da 6.305.1 passa a "em produção (branch, sem PR ainda)". Enviar a branch e o resumo à PLANEJAMENTO.

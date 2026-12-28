# 6.315.1: o horário no formato só também na API e nos PDFs — plano

> **Para quem executa:** use superpowers:executing-plans. Sonnet executa, Opus (medium) revisa. Passos com caixa (`- [ ]`).

**Objetivo:** o que o servidor escreve (mensagens de erro e de choque, a planilha do Espelho, os PDFs) sai no mesmo formato que o site já usa desde a 6.315: "8h às 20h".

**Origem:** sobra da 6.315 (item 46 da VALIDAÇÃO, decisão do usuário de 27/12: um formato só para o horário em todo o sistema). Decisão da PLANEJAMENTO de 28/12: entrega curta, só texto, sem migração.

**Arquitetura:** a regra do formato passa a morar num lugar só, `pacotes/contratos/src/horario.ts`, usada pela API e pelo site. O site deixa de ter cópia própria.

## Regras do formato (as da 6.315, sem mudança)

- Sem zero à esquerda: "8h", não "08h". Os minutos só quando houver: "7h30".
- "às" entre o início e o fim.
- A meia-noite no fim é "24h" ("16h às 24h"); no início é "0h" ("0h às 8h").
- O turno que vira o dia fica como é: "20h às 8h".
- Fora do alcance: os eixos da régua ("00h, 06h, 12h") e as horas de um instante ("09h10"). Não são horário de turno e continuam com dois dígitos.

## Restrições

- Sem migração e sem mudança de contrato de entrada.
- Nada de texto lido de volta pelo sistema muda de formato sem conferir quem o lê. Se algum texto trocado for usado como chave (importação, comparação, busca), não troque, e diga no resumo.
- Os testes que conferem o texto antigo mudam para o novo; não apague teste.

## Foco da revisão

1. A meia-noite do fim nos PDFs sai "24h", e a do início, "0h" (os dois no mesmo PDF).
2. A mensagem de choque e a de troca (`escala/trocar.ts`) mostram o horário certo dos dois lados ("8h às 20h" e "20h às 8h").
3. A planilha do Espelho das Ocorrências mostra "das 8h às 20h" na linha de rodapé, e a tela do Espelho também.
4. Nenhum teste da API ficou com o formato antigo "08h–20h" ou "08:00–20:00" em mensagem que o usuário vê.
5. A importação de serviços e escalas não lê de volta nenhum desses textos.

---

### Tarefa 1: a regra num lugar só

**Arquivos:**
- Criar: `pacotes/contratos/src/horario.ts`, com `horaDoTurno(hhmm: string, comoFim = false): string` e `horarioDoTurno(inicio: string, fim: string): string`, movidos de `apps/web/src/lib/horario.ts` sem mudar o corpo. Exportar no índice do pacote.
- Mudar: `apps/web/src/lib/horario.ts` passa a reexportar de `contratos` (os importadores do site não mudam).
- Mudar: `pacotes/contratos/src/servicos.ts`: `textoHora` e `textoFaixa` passam a devolver o formato novo (`textoFaixa(i, f) === horarioDoTurno(i, f)`; `textoHora(h) === horaDoTurno(h)`). Os comentários dizem o formato novo.
- Mudar: `pacotes/contratos/src/motoristas-do-dia.ts`: o formatador recebido como parâmetro na 6.315 sai; usa `horarioDoTurno` direto (o site deixa de passar).
- Teste: `pacotes/contratos/test/horario.test.ts`: "8h às 20h", "20h às 8h", "16h às 24h", "0h às 8h", "7h30 às 19h30", "08:00:00" igual a "08:00"; e `textoFaixa('08:00','20:00') === '8h às 20h'`.

- [ ] Teste vermelho em contratos, depois verde.
- [ ] Os testes do site que usam o horário seguem verdes (`horario`, `motoristas-do-dia`, `efetivo-por-dia`).
- [ ] Commit.

### Tarefa 2: as mensagens da API e o Espelho

**Arquivos (os que a 6.315 listou):** `apps/api/src/cadastros/escalas.ts` (~468), `escala/trocar.ts` (~19-24 e ~130), `grade/dia.ts` (~225), `grade/lancar-no-dia.ts` (~25), `importacao/servicos-escalas.ts` (~590, 605, 630, 701), `voluntariado/leitura.ts` (~245, e o `textoHora` local da linha ~244 sai, se for só a cópia do formato antigo). Pacote: `pacotes/contratos/src/ocorrencias-consultas.ts`, `LAYOUT_DO_ESPELHO.turnos[].horas`: "das 8h às 20h" e "das 20h às 8h".

- [ ] Grep de `textoFaixa`, `textoHora`, `'–'` e `08h` na API; troque toda montagem local de horário pela de `contratos`. As que já chamam `textoFaixa` mudam sozinhas pela Tarefa 1: confira só os testes.
- [ ] Conferir que nada lê de volta esses textos (Foco 5). A importação usa o horário só na mensagem?
- [ ] Ajustar os testes da API que conferem o texto antigo (rodar por arquivo os que o grep de `08h` e `08:00–` acha em `apps/api/test`).
- [ ] Commit.

### Tarefa 3: os PDFs

**Arquivos:** `apps/api/src/documentos/comum.ts` (`horaCurta`, linha ~30), `documentos/efetivo-do-dia.ts` (~23 e ~96), `documentos/escala-do-mes.ts` (~61).

- [ ] `horaCurta` sai; os três lugares usam `horarioDoTurno(inicio, fim)` de `contratos`, que já põe o "24h" no fim.
- [ ] Teste: um PDF (ou a função que monta o título) com um turno de "16:00" a "00:00" diz "16h às 24h", e um de "00:00" a "08:00" diz "0h às 8h".
- [ ] Commit.

### Fim

- [ ] `pnpm test` por arquivo nos tocados, `pnpm typecheck`, `pnpm build:vercel`.
- [ ] Resumo em 8 partes à PLANEJAMENTO, com o roteiro de validação no texto.

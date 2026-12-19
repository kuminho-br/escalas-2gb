# 6.278: Motoristas do dia, a CNH resumida e a tabela numa folha nova do PDF. Plano de implementação

> **Para quem executa:** use superpowers:executing-plans. O Sonnet high executa e o Opus medium revisa, com o model explícito. Os passos usam caixas (`- [ ]`) para acompanhar.

**Objetivo:** fazer duas mudanças na lista "Motoristas do dia" da 6.266 (PR #799).
- A coluna CNH mostra só a A, se o militar tiver, e a maior das outras, juntas e sem vírgula. Vale na página e no PDF.
- No PDF, a tabela começa sempre numa folha nova.

**Arquitetura:**
- Uma função pura nos contratos, `resumoDaCnh`, faz o resumo. A `motoristasDoDia` passa a usá-la, então a API e o site recebem o mesmo texto sem nenhuma outra mudança.
- O bloco `parte` da folha ganha a opção `folhaNova`, que só o bloco dos motoristas liga.

**Tecnologias:** TypeScript, Vitest, pdf-lib (a `folha.ts` que já existe) e React.

**Origem:** o item 239 do Pool da validação, decidido pelo usuário em 19/12/2026. A foto do item vem da produção, com nomes e matrículas reais: não entra no repositório, e os testes usam nomes fictícios.

## Regras gerais

- Hierarquia da CNH (CLAUDE.md, fixa no código): a A é isolada; a B habilita B; a C habilita C e B; a D habilita D e C; a E habilita E e D (e, pela cadeia, C e B). Por isso bastam a A e a maior das outras.
- Os resumos possíveis são estes nove, e não há outros: AB, AC, AD, AE, A, B, C, D, E.
- O militar do quadro sem nenhuma categoria continua com `SEM_CNH` ("—").
- Sem migração e sem rota nova.
- A coluna CNH fica estreita, numa linha só.
- A tabela que não couber na folha nova continua na seguinte, com "· continuação", como hoje.
- A linha da decisão vai em `docs/decisoes.md`: 19/12/2026, item 239, com "Onde está" apontando para a RN-175.

## Pontos para a revisão conferir

1. A entrada da `resumoDaCnh` traz as categorias que a carteira habilita (`cnhParaEscala`), já expandidas. Com ['B','C','D'], ['D'] ou ['A','B','C','D','E'], o resultado vem da maior: D, D e AE.
2. Com a A e mais nada, o resumo é "A", sem letra a mais.
3. Na entrada, as letras podem vir fora de ordem ou repetidas.
4. Com `folhaNova` e a folha ainda vazia (o PDF de várias unidades desenha os motoristas num documento próprio), não sai uma folha em branco a mais.
5. A página de visualização mostra o mesmo texto que o PDF, sem uma segunda conta no site.

---

### Tarefa 1: `resumoDaCnh` nos contratos

**Arquivos:**
- Modificar: `pacotes/contratos/src/motoristas-do-dia.ts`
- Teste: `pacotes/contratos/test/motoristas-do-dia.test.ts`

**Interfaces:**
- Produz: `export function resumoDaCnh(categorias: readonly string[]): string`.
- A `LinhaDoMotorista.cnh` passa a receber o resumo.

- [ ] **Passo 1: escrever os testes, que devem falhar.**

```ts
describe('resumoDaCnh (6.278)', () => {
  it.each([
    [['A', 'B'], 'AB'], [['A', 'B', 'C'], 'AC'], [['A', 'B', 'C', 'D'], 'AD'], [['A', 'B', 'C', 'D', 'E'], 'AE'],
    [['A'], 'A'], [['B'], 'B'], [['B', 'C'], 'C'], [['B', 'C', 'D'], 'D'], [['B', 'C', 'D', 'E'], 'E'],
  ])('%j vira %s', (entrada, esperado) => expect(resumoDaCnh(entrada)).toBe(esperado));
  it('fora de ordem e repetida dá o mesmo', () => expect(resumoDaCnh(['D', 'A', 'B', 'D', 'C'])).toBe('AD'));
  it('sem categoria é o traço', () => expect(resumoDaCnh([])).toBe(SEM_CNH));
});
```

Mude também as expectativas que já existem no mesmo arquivo: `'B, C, D'` passa a `'D'`, nas linhas ~20 e ~63.

- [ ] **Passo 2:** rodar `pnpm --filter contratos test motoristas-do-dia` e ver os testes falharem, porque `resumoDaCnh` ainda não existe.
- [ ] **Passo 3: escrever a função.**
  - Leva "A" se a lista tiver A.
  - Depois, a maior das outras pela ordem `['B','C','D','E']`, numa constante local `ORDEM_SEM_A`.
  - Lista vazia devolve `SEM_CNH`.
  - Exportar no `index.ts` se o arquivo já não for reexportado por inteiro.
  - Na `motoristasDoDia`, trocar `[...l.motorista.cnh].sort().join(', ')` por `resumoDaCnh(l.motorista.cnh)`.
  - Atualizar o comentário da função: "A CNH vem resumida: a A e a maior das outras (6.278)".
- [ ] **Passo 4:** rodar `pnpm --filter contratos test` e ver tudo verde.
- [ ] **Passo 5: commit.** `git commit -m "6.278: a CNH resumida dos motoristas do dia (a A e a maior das outras)"`

### Tarefa 2: a tabela dos motoristas numa folha nova do PDF

**Arquivos:**
- Modificar: `apps/api/src/documentos/folha.ts`. O tipo `BlocoDaFolha`, na variante `parte` (~linha 40), e o método `parte()` (~linha 1023).
- Modificar: `apps/api/src/documentos/efetivo-do-dia.ts`, na `blocoDosMotoristas`.
- Teste: `apps/api/test/documentos-folha.test.ts`.
- Teste: `apps/api/test/efetivo-do-dia-motoristas.test.ts` (ou `documentos-efetivo-do-dia.test.ts`, onde já estiverem os testes do PDF dos motoristas).

**Interfaces:**
- Na variante `parte` do `BlocoDaFolha`, entra `folhaNova?: boolean`, documentada como "6.278: começa sempre numa folha nova (a dos motoristas do dia)".

- [ ] **Passo 1: escrever os testes, que devem falhar.** Eles usam o `registro` da folha, que já existe nos testes da 6.266.
  - Num documento com um bloco `turno` e depois um `parte` com `folhaNova: true`, o título da parte está na página 2, e não na 1, mesmo quando cabe na 1.
  - Num documento só com o `parte` com `folhaNova: true`, há uma página só, sem folha em branco.
  - No PDF de uma unidade com motoristas, o título "Motoristas do dia" está numa página depois da do último turno.
  - Nos testes de API que esperam a CNH, `'B, C, D'` vira `'D'`.
- [ ] **Passo 2:** rodar os testes e ver falharem.
- [ ] **Passo 3: escrever o código.**
  - Na `parte()`, antes do bloco que já existe: `if (b.folhaNova && this.paginaTemConteudo()) this.novaPagina();`. Aí o `if (this.paginaTemConteudo())` que já existe não age, porque a folha está vazia.
  - Na `blocoDosMotoristas`, pôr `folhaNova: true` e mudar o peso da coluna CNH de 0.8 para 0.6.
  - Atualizar o comentário da função: "numa folha nova (6.278)".
- [ ] **Passo 4:** rodar os testes de novo e ver tudo verde. Rodar também `documentos-*`, `efetivo-do-dia-*`, `trafego-efetivo-do-dia` e os `trafego-*`.
- [ ] **Passo 5: commit.** `git commit -m "6.278: a tabela dos motoristas do dia numa folha nova do PDF"`

### Tarefa 3: a página, a decisão e a regra

**Arquivos:**
- Conferir: `apps/web/src/componentes/visualizacao/MotoristasDoDia.tsx`. Ele já escreve `l.cnh`, então não muda. Se a coluna da tabela de desktop tiver largura própria, deixar a CNH estreita, com `whitespace-nowrap`.
- Teste: o teste da página dos motoristas no site. Procure-o com `grep -rln "Motoristas do dia" apps/web/src/__testes__`.
- Docs:
  - `docs/negocio/regras/estados-e-visualizacao.md`: na RN-175, trocar a frase da CNH por "a CNH resumida: a A, se tiver, e a maior das outras, juntas (AB … E; 6.278)" e acrescentar "no PDF, numa folha nova";
  - `docs/decisoes.md`: uma linha no fim, com 3 colunas.

- [ ] **Passo 1:** no teste da página, a célula CNH de um motorista com ['A','B','C','D'] mostra "AD". Rodar e ver passar: o texto vem do contrato.
- [ ] **Passo 2:** escrever os textos da RN-175 e do decisoes.md.
- [ ] **Passo 3: verificação geral.** `pnpm test && pnpm typecheck && pnpm build:vercel`, mais os `apps/api/test/migracao-*` e `trafego-*`.
- [ ] **Passo 4: commit, push e resumo nas 8 partes.**

## Roteiro para a VALIDAÇÃO

1. No Efetivo do dia, a lista "Motoristas do dia" mostra a CNH resumida:
   - quem tem A, B, C e D aparece "AD";
   - quem tem só B, C e D aparece "D";
   - quem tem só A aparece "A";
   - quem está sem categoria aparece "—".
   - A coluna fica estreita, numa linha só.
2. No PDF de uma unidade, a tabela "Motoristas do dia" começa numa folha nova, depois do último turno. Se não couber, continua na folha seguinte com "· continuação".
3. No PDF de várias unidades, a folha dos motoristas continua uma só, no fim, sem folha em branco antes.

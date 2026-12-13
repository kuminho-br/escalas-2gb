# 6.82.1: "Adicionar serviço" guarda a vaga pela guarnição e função

> **Para quem executa:** use superpowers:executing-plans. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`.

**Objetivo:** no painel do dia da Grade, em "Adicionar serviço neste dia", a vaga escolhida na lista fica guardada pela guarnição e pela função, e não pela posição dela na lista. Assim, quando a lista muda (outra pessoa ocupa uma vaga, a tela relê), o "Escalar" continua mandando para a vaga que o escalante escolheu.

**Origem:** a parte da 6.82 que pode sair sozinha, como já anotado no roadmap. O usuário mandou planejar em 10/12. O resto da 6.82 (a escala dos oficiais por todos os serviços) continua esperando o desenho da tela e a decisão do saldo.

**Branch:** `fase6-82-1-vaga-pela-chave`. Só tela: sem API e sem migração.

**Como funciona hoje:** em [apps/web/src/componentes/grade/AdicionarServico.tsx](../../../apps/web/src/componentes/grade/AdicionarServico.tsx), `LinhaDoTurno`:
- guarda `vaga` como **índice** em `turno.vagas` (linha 48), e o `<option>` usa `value={i}` (linha 80);
- se a lista muda entre a escolha e o "Escalar" (uma vaga é ocupada e some, ou a ordem muda), o mesmo índice aponta para outra vaga.

## Decisões da PLANEJAMENTO

- **A. A chave da vaga** é `${guarnicaoId ?? ''}|${funcaoId ?? ''}`, a mesma que o `key` do `<option>` já usa. O estado guarda a chave, e o `value` do `<option>` passa a ser ela.
- **B. A vaga escolhida sumiu da lista:** volta à vaga padrão de quando abre ("Sem guarnição" se o turno a tem; senão a primeira). O serviço escolhido volta ao primeiro da vaga, como já acontece ao trocar de vaga.

## Review Focus

1. **A lista encolhe depois da escolha:** escolhida a 2ª vaga, a 1ª é ocupada e some. O "Escalar" manda para a vaga escolhida, e não para a que ficou na 2ª posição.
2. **A vaga escolhida some:** a seleção volta à padrão (decisão B), sem erro e sem tela em branco.
3. **O serviço sem escala** (6.106) não tem vaga para escolher e continua como está.

---

### Task 1: a vaga pela chave

**Arquivos:**
- Modificar: `apps/web/src/componentes/grade/AdicionarServico.tsx`, em `LinhaDoTurno`.
- Teste: o teste do "Adicionar serviço" que já existe (achar com `grep -rln "Adicionar serviço neste dia" apps/web/src/__testes__`). Se não houver, criar `apps/web/src/__testes__/adicionar-servico-vaga.test.tsx`.

- [ ] **Step 1: os testes falhando.**
  - Turno com as vagas "ABT · Motorista", "ABT · Chefe" e "Sem guarnição". Escolher "ABT · Chefe" e renderizar de novo, com a lista sem "ABT · Motorista". Clicar "Escalar": `aoEscolher` recebe a opção de "ABT · Chefe" (Review Focus 1).
  - Escolher "ABT · Chefe" e renderizar de novo sem ela: a lista mostra "Sem guarnição" marcada (Review Focus 2).
  - A opção do serviço sem escala continua sem a lista de vagas (Review Focus 3).
- [ ] **Step 2:** rodar e ver falhar.
- [ ] **Step 3: implementar** (decisões A e B). O resto da linha (o seletor de serviço, a etiqueta "não marcou", o botão) não muda.
- [ ] **Step 4:** ver passar; depois as suítes da Grade.
- [ ] **Step 5:** commit `6.82.1: o Adicionar serviço guarda a vaga pela guarnição e função`.

---

**Para a VALIDAÇÃO:** no painel do dia, escolher uma vaga em "Adicionar serviço neste dia". Noutra aba, ocupar uma vaga que vem antes dela na lista. Voltar e clicar "Escalar": o militar entra na vaga escolhida.

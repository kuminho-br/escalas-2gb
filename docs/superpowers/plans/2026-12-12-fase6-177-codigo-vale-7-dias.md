# 6.177: o código de acesso vale 7 dias, e o pedido novo não mata o anterior

> **Para quem executa:** use superpowers:executing-plans. Rode os testes por pacote, um de cada vez. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. Testes só com militares e e-mails fictícios.

**Objetivo:**
- O código do primeiro acesso e do "Esqueci minha senha" passa a valer **7 dias**, contados do pedido. Hoje vale 24 horas.
- **Um pedido novo não mata o código anterior.** Até 3 códigos ficam vivos por militar, e qualquer um deles serve.

**Por quê:** vários usuários disseram que o código chegou vencido (DEPURAÇÃO, 12/12/2026, pela leitura do código e do deploy).
- O e-mail institucional chega a levar de 1 a 2 horas pelo Brevo.
- A tela manda olhar o spam depois de 5 minutos, e então a pessoa pede de novo. Cada pedido **substitui** o código vivo (`on conflict (militar_id) do update`, em `apps/api/src/acesso-por-email/rotas.ts:99-104`). Assim, o primeiro e-mail que chega traz um código que já morreu.
- Só aumentar a validade não resolve.

**Decisão do usuário (12/12/2026, opção C, trazida pela DEPURAÇÃO):**
1. Validade de 7 dias, contada do pedido.
2. Vários códigos vivos por militar. Vale qualquer código vivo.
3. Teto de 3 vivos por militar: o 4º pedido apaga o mais antigo.
4. As tentativas erradas contam **por militar**. Com 5 erros, todos os códigos vivos dele somem.
5. O código certo serve uma vez e apaga todos os vivos do militar. A troca de senha por outro caminho também apaga todos, como hoje.
6. Continuam os limites de pedido de hoje: 3 por hora e 6 em 24 horas por endereço, 10 por hora por origem, a cota de 280 por dia e as 5 tentativas.
7. Os textos ficam mais claros (abaixo, em Global Constraints).

**Branch:** `fase6-177-codigo-vale-7-dias`. **Migração:** `0096_codigo_de_acesso_por_pedido.sql`, a próxima livre depois da 0095 da 6.102.9. A PLANEJAMENTO aplica depois do deploy, com a autorização do usuário.

## Decisões da PLANEJAMENTO (leves, listadas para o usuário)

- **A. Uma linha por pedido.** `codigo_de_acesso` passa a ter a chave em `pedido_id` e um índice em `militar_id`. Os códigos de 24 h que existirem na hora da migração continuam valendo até o fim do prazo deles: a linha não muda, só a chave.
- **B. O contador por militar mora nas linhas dele:**
  - todas as linhas vivas do militar têm o mesmo valor em `tentativas`;
  - o erro soma 1 em todas;
  - o pedido novo nasce com o maior valor das linhas vivas dele, ou 0 se não houver nenhuma;
  - o contador volta a zero só quando todas as linhas somem: pelo 5º erro, pelo acerto, pela troca de senha ou quando todas vencem.
  - Sem tabela nova.
- **C. Um militar de cada vez.** As duas rotas travam o militar com `pg_advisory_xact_lock(hashtext('codigo_de_acesso:' || militarId))` antes de ler ou gravar `codigo_de_acesso`. Assim, um pedido e uma tentativa ao mesmo tempo não desencontram o contador. O pedido continua travando também o endereço, como hoje.
- **D. O pedido limpa o que venceu.** Antes de inserir, o pedido apaga as linhas vencidas do militar. Se ainda restarem 3 vivas, apaga a mais antiga (a de menor `vale_ate`).
- **E. O envio que falha apaga só o código daquele pedido** (`where pedido_id = $1`), como hoje.

## A chance de adivinhar (conferida para o usuário)

- O código tem 6 números: 1 em 1.000.000.
- Com no máximo 3 vivos, cada tentativa acerta com chance de até 3 em 1.000.000.
- O contador é do militar e não volta a zero com um pedido novo (decisão B). Por isso, cada série de 5 tentativas gasta pelo menos um pedido. Cada pedido acrescenta no máximo um código vivo à série.
- Com 6 pedidos em 24 horas por endereço, a chance de acertar num dia fica em no máximo 6 × 5 ÷ 1.000.000, ou seja, 0,003%. É a mesma conta de hoje, em que cada pedido zera as tentativas de um código só.
- A validade de 7 dias não muda essa conta, porque o limite vem dos pedidos e das tentativas, e não do tempo.
- Somam-se ainda os limites por origem: 10 pedidos e 20 tentativas por hora.
- **Conclusão: o risco não aumenta.** Se o pedido novo zerasse o contador, a chance ficaria até três vezes maior. Por isso o teste da Review Focus 2 é obrigatório.

## Global Constraints

- **Os textos, exatos:**
  - o e-mail, no texto e no HTML: `Ele vale por 7 dias e serve uma vez.` (no lugar de "Ele vale por 24 horas e serve uma vez.");
  - `AVISO_DO_CODIGO`: `O e-mail pode levar até 2 horas para chegar. Procure também no spam. Se não chegar, procure a Seção de Pessoal.`;
  - `MSG_CODIGO_INVALIDO`: `Código inválido ou vencido. Use o do e-mail mais recente.`
- **`VALIDADE_DO_CODIGO_MS = 7 * 24 * 60 * 60_000`**, com o comentário atualizado: 7 dias, decisão do usuário de 12/12.
- **`TENTATIVAS_DO_CODIGO = 5`** passa a contar por militar. Mude o comentário: "Na quinta tentativa errada do militar, todos os códigos vivos dele morrem."
- **O código nunca fica em claro no banco nem no log**, como hoje.
- **A resposta do pedido não muda:** a mesma frase e o mesmo código de resposta, exista a ficha ou não.

## Review Focus

1. **O e-mail do 1º pedido chega depois do 2º pedido:** o código do 1º e-mail ainda serve. É o caso que motivou a entrega. Teste na Tarefa 1.
2. **O pedido novo não zera o contador:** com 4 erros e um pedido novo, o próximo erro apaga os três códigos. Teste na Tarefa 1.
3. **O 4º pedido, mais de uma hora depois dos três primeiros:** o código mais antigo morre, e os outros três servem. Teste na Tarefa 1.
4. **O código de 24 h gravado antes da migração:** depois da 0096 ele continua valendo até o `vale_ate` dele, e um pedido novo convive com ele. Teste na Tarefa 1, com a linha inserida como a 0051 deixava.
5. **O acerto com um dos três códigos:** os três somem, e só o pedido daquele código fica `concluido`. Os outros pedidos continuam `enviado`. Teste na Tarefa 1.

---

### Tarefa 1: a migração, as duas rotas e os textos

**Arquivos:**
- Criar: `apps/api/banco/migracoes/0096_codigo_de_acesso_por_pedido.sql`.
  - Troca a chave de `codigo_de_acesso` de `militar_id` para `pedido_id` e cria o índice `codigo_de_acesso_do_militar` em `militar_id`.
  - Sem o prefixo do esquema, e idempotente: o bloco `do $$` confere em `information_schema` / `pg_constraint` do `current_schema()` antes de mudar.
  - O comentário diz que os códigos vivos continuam valendo até o fim do prazo deles.
- Modificar: `apps/api/src/acesso-por-email/rotas.ts`.
  - `POST /acesso/codigo`, depois de achar o militar:
    - trava o militar (decisão C);
    - apaga as linhas vencidas dele;
    - se restarem 3 vivas, apaga a de menor `vale_ate`;
    - insere a linha nova com `tentativas` igual ao maior valor das vivas, ou 0.
    - O `on conflict` sai.
  - O envio que falha apaga `where pedido_id = $1` (decisão E).
  - `POST /acesso/senha`:
    - trava o militar;
    - lê todas as linhas vivas dele com `for update`;
    - o contador é o maior `tentativas` delas. Sem nenhuma viva, ou com o contador ≥ 5, a resposta é `invalido`.
    - Compara o código com todas as vivas, com `iguais`, sem parar na primeira.
    - Sem acerto: `tentativas + 1` em todas. No 5º erro, apaga todas as linhas do militar.
    - Com acerto: o caminho de hoje, apagando todas as linhas do militar e concluindo o pedido da linha que acertou.
  - `VALIDADE_DO_CODIGO_MS` e os comentários das Global Constraints.
- Modificar: `apps/api/src/acesso-por-email/codigo.ts:22` e `:26`, com o texto do e-mail.
- Modificar: `pacotes/contratos/src/usuarios.ts:69` e `:71`, com `AVISO_DO_CODIGO` e `MSG_CODIGO_INVALIDO`.
- Modificar: o comentário de `apps/api/src/rotas/eu.ts:228` ("ele vive 7 dias desde a 6.177"). Os três apagamentos por `militar_id` (`rotas/eu.ts:229`, `usuarios/rotas.ts:283`, `app.ts:55`) já apagam todos os códigos do militar e não mudam.
- Modificar: `docs/superpowers/specs/2026-11-16-esquema-banco/estrutura-e-pessoas.md`, seção `codigo_de_acesso`. Passa a dizer: uma linha por pedido (a chave é `pedido_id`); até 3 vivas por militar; as `tentativas` são do militar e repetidas nas linhas vivas dele; migrações `0051_codigo_de_acesso` e `0096_codigo_de_acesso_por_pedido`.
- Regenerar o DER: `node docs/ferramentas/der/gerar-der.mjs`.
- Testes: `apps/api/test/acesso-por-email-envio.test.ts`, `acesso-por-email-pedido.test.ts`, `acesso-por-email-senha.test.ts` e `trocar-senha.test.ts`, e um arquivo novo, `apps/api/test/migracao-0096.test.ts`.

- [ ] **Passo 1: os testes.**
  - **envio:**
    - `0096_codigo_de_acesso_por_pedido.sql` não tem `public.`;
    - dois códigos do mesmo militar, com pedidos diferentes, convivem;
    - dois com o mesmo `pedido_id` são recusados.
    - Isso substitui o teste "um militar tem um só código vivo".
  - **pedido:**
    - "um pedido novo não mata o código anterior": dois pedidos, e os dois códigos servem (Review Focus 1);
    - "o código vale 7 dias a partir do pedido": vale em 7 dias menos 1 minuto e não vale em 7 dias mais 1 minuto;
    - "o 4º pedido apaga o mais antigo": três pedidos, mais de uma hora depois um 4º, e o 1º código não serve, mas os outros três servem (Review Focus 3);
    - "o envio que falha apaga só o código daquele pedido": o código de antes continua vivo;
    - o e-mail diz `Ele vale por 7 dias e serve uma vez.`, no texto e no HTML.
  - **senha:**
    - "o contador é do militar": 4 erros, um pedido novo e mais 1 erro, e nenhum dos códigos serve (Review Focus 2);
    - "o 5º erro apaga todos os vivos": com 2 vivos, nenhum serve depois;
    - "o acerto com um dos três apaga os três, e só o pedido dele fica concluído" (Review Focus 5);
    - o helper `codigoVivo` passa a contar linhas (`>= 1`).
  - **trocar-senha:** com 2 códigos vivos, a troca da senha apaga os dois.
  - **migracao-0096:** uma linha gravada como a 0051 deixava (um código de 24 h) continua valendo depois da 0096, e um pedido novo convive com ela (Review Focus 4). A segunda execução da migração não falha.
- [ ] **Passo 2: rodar e ver falhar.** `pnpm --filter api exec vitest run test/acesso-por-email-envio.test.ts test/acesso-por-email-pedido.test.ts test/acesso-por-email-senha.test.ts test/trocar-senha.test.ts test/migracao-0096.test.ts`. Esperado: FAIL.
- [ ] **Passo 3: implementar** a migração, as rotas, os textos, o comentário, a spec e o DER.
- [ ] **Passo 4: rodar e ver passar.**
  - Rodar o mesmo comando, depois `pnpm --filter contratos test`, `pnpm --filter api test` e `pnpm --filter web test` (a tela usa `AVISO_DO_CODIGO`).
  - Por fim, `pnpm typecheck` e `pnpm build:vercel`.
  - Esperado: PASS e exit 0.
- [ ] **Passo 5: commit.** `git commit -m "6.177: o código vale 7 dias, até 3 vivos por militar, e as tentativas contam por militar"`

## Para a VALIDAÇÃO

- **Primeiro acesso, pedindo duas vezes:** peça o código, peça de novo antes de o primeiro e-mail chegar e use o código do **primeiro** e-mail. Ele serve.
- **O e-mail** diz "Ele vale por 7 dias e serve uma vez."
- **A tela do código** diz "O e-mail pode levar até 2 horas para chegar. Procure também no spam. Se não chegar, procure a Seção de Pessoal."
- **Código errado:** aparece "Código inválido ou vencido. Use o do e-mail mais recente." Na quinta vez errada, nenhum código serve mais, e é preciso pedir de novo.
- **Depois de criar a senha:** os outros códigos que chegarem não servem mais.

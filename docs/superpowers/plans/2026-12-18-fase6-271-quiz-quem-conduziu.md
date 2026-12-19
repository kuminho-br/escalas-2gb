# 6.271: Quiz, quem já conduziu uma sala do baralho não compete (item 205)

> **Para quem executa:** use superpowers:executing-plans. Os passos têm caixas (`- [ ]`). O Sonnet (alto) executa e o Opus (médio) revisa.

**Objetivo:** quem já conduziu uma sala de um baralho, ou de uma cópia dele, não compete nesse baralho. Vale a mesma regra de quem montou (6.205).

**Arquitetura:** na entrada da sala (`entrar` em `apps/api/src/quiz/sessao.ts:72`), junto de `montouOBaralho`, entra uma segunda checagem, `conduziuOBaralho`. Ela olha a família de cópias do baralho e as salas que o militar conduziu. **Sem migração:** `quiz_sessao.conduz_usuario_id` e `quiz_baralho.origem_baralho_id` já existem.

**Pilha:** Hono e Postgres, `contratos` e vitest.

**Origem:**
- Pool da validação, item 205: o usuário escolheu a opção A em 18/12.
- O código foi conferido em `origin/main` (ffd7b6b):
  - `apps/api/src/quiz/acervo.ts:120`, com `montouOBaralho`, que sobe a cadeia de origens;
  - `apps/api/src/quiz/sessao.ts:76`;
  - `pacotes/contratos/src/quiz.ts:68`, com `MSG_AUTOR_NAO_COMPETE`;
  - a migração 0075.

## Decisões

- **A família do baralho** é a árvore inteira de cópias:
  - sobe pela `origem_baralho_id` até a raiz conhecida;
  - desce por todas as cópias dessa raiz, inclusive cópias de cópias e cópias irmãs, porque todas têm os mesmos cartões;
  - a origem apagada corta a cadeia, como em `montouOBaralho`.
- **Conduziu:** existe uma `quiz_sessao` de um baralho da família cujo `conduz_usuario_id` é uma conta do militar (`usuario.militar_id`).
  - Vale qualquer estado, inclusive a sala atual.
  - **Limite conhecido:** a sala guarda só quem a conduz por último. Quem passou a condução a outro deixa de contar por aquela sala. Registre esse limite no comentário da função e na RN; não crie tabela.
- **A frase nova**, em `contratos`: `MSG_CONDUTOR_NAO_COMPETE = 'Quem já conduziu uma sala deste baralho não compete nele. Você pode conduzir a sessão.'`. O status é 403, como o do autor.
  - Quando o militar montou o baralho **e** conduziu uma sala, vale a frase de quem montou, que é conferida primeiro.
- **Docs:**
  - a RN do Quiz que hoje diz "quem montou não compete" passa a dizer "quem montou ou já conduziu uma sala do baralho, ou de uma cópia dele"; procure `não compete` em `docs/negocio/regras/`;
  - uma linha em `docs/decisoes.md`: "18/12, item 205: quem já conduziu uma sala do baralho (ou de uma cópia) também não compete".
  - **Sem RN nova.**

## Restrições globais

- Os testes usam nomes fictícios e não tocam o banco real.
- Não há rota nova.

## O que a revisão deve olhar

- Quem conduziu a sala da **cópia** e tenta competir no **original**: recusa.
- Quem conduziu o **original** e tenta competir numa **cópia irmã** (outra cópia do mesmo original): recusa.
- Quem conduziu a sala de **outro** baralho, que não é da família: entra normalmente.
- O original apagado (`origem_baralho_id` vazio): a cópia vira uma raiz nova, e quem conduziu o original apagado não é mais conhecido.
- Uma consulta só, recursiva, sem laço em TypeScript, porque a entrada na sala é um momento de pico.

---

### Tarefa 1: a regra e a frase

**Arquivos:**
- Alterar: `pacotes/contratos/src/quiz.ts`, com `MSG_CONDUTOR_NAO_COMPETE`.
- Alterar: `apps/api/src/quiz/acervo.ts`. Crie `conduziuOBaralho(c: Consulta, baralhoId: string, militarId: string): Promise<boolean>`.
- Alterar: `apps/api/src/quiz/sessao.ts`, em `entrar`.
- Teste: o arquivo de teste da sessão do quiz em `apps/api/test/` (procure `MSG_AUTOR_NAO_COMPETE`).

- [ ] Escreva os testes:
  - `quem conduziu uma sala do baralho não entra na sala seguinte dele` (403, com `MSG_CONDUTOR_NAO_COMPETE`);
  - `quem conduziu a sala de uma cópia não compete no original`;
  - `quem conduziu o original não compete numa cópia irmã`;
  - `quem conduziu outro baralho entra`;
  - `quem montou e conduziu recebe a frase de quem montou`.
- [ ] Rode os testes e veja que falham.
- [ ] Implemente `conduziuOBaralho` com um `with recursive`:
  - primeiro sobe até as raízes;
  - depois desce de todas elas pela `origem_baralho_id`;
  - por fim, faz o `exists` em `quiz_sessao s join usuario u on u.id = s.conduz_usuario_id where s.baralho_id in (família) and u.militar_id = $2`.
- [ ] Em `entrar`, chame a função logo depois do `montouOBaralho`.
- [ ] Rode `pnpm --filter api test quiz` e veja que passa.
- [ ] Rode `pnpm test && pnpm typecheck`. Faça o commit com a RN e `docs/decisoes.md`: `6.271: quem já conduziu uma sala do baralho não compete`.

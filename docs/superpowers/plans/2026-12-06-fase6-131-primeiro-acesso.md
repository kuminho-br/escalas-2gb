# 6.131: o primeiro acesso, a mensagem para o WhatsApp e o código de 24 horas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Duas melhorias do primeiro acesso, e a retirada da rota antiga do telefone (decisão do usuário de 6/12, retorno da 6.116), numa entrega só (item 149 do pool da VALIDAÇÃO e decisão do usuário de 06/12 trazida pela SAC):
1. **A mensagem pronta para o WhatsApp.** Ao gerar a senha provisória, o "Copiar" leva uma mensagem pronta para colar no WhatsApp: o link do sistema, o e-mail de entrada, a senha provisória, a validade e as instruções.
2. **O código de 24 horas.** O código do primeiro acesso por e-mail passa a valer 24 horas, e não mais 15 minutos. O Brevo chega ao e-mail institucional com 1 a 2 horas de atraso.

**Architecture:** sem migração.
- **Site:** `apps/web/src/componentes/militares/AcessoAoSistema.tsx`. A função `copiar`, linha ~86, e a janela "Senha provisória", no fim do arquivo. A mensagem é montada numa função pura nova, `mensagemDoPrimeiroAcesso`, em `apps/web/src/lib/primeiro-acesso.ts`.
- **API:**
  - `apps/api/src/acesso-por-email/rotas.ts:14-15`: `VALIDADE_DO_CODIGO_MS` passa a 24 horas, e o comentário muda junto.
  - `apps/api/src/acesso-por-email/codigo.ts:22 e 26`: o texto e o HTML do e-mail passam a dizer "24 horas".

**Tech Stack:** React, Hono, Vitest.

**Spec:**
- o item 149 do pool da VALIDAÇÃO (com duas imagens da janela de hoje);
- o envio de 06/12 da VALIDAÇÃO;
- a decisão do usuário de 06/12 sobre o código de 24 horas, trazida pela SAC;
- a linha nova em `docs/decisoes.md`;
- o plano da 6.68 (`2026-11-26-fase6-68-codigo-de-acesso-por-email.md`).

## Global Constraints

**A mensagem.** Decisão leve minha, pela recomendação da VALIDAÇÃO. O texto é exatamente este, em linhas:

```
Sistema de Gestão - 2º GB: {link}
Entre com o e-mail: {e-mail de entrada}
Senha provisória: {senha} (vale até {dd/mm/aaaa, hh:mm})
Ao entrar, o sistema pede que você crie a sua senha.
Se a senha vencer, use "Primeiro acesso" na tela de entrada: o código chega ao seu e-mail institucional (pode demorar e cair no spam).
```

- **O link** é `window.location.origin`, o endereço do próprio site. O mesmo caminho já existe em `PublicacaoAberta.tsx`. Assim o link vale para a produção e para o Laboratório, sem endereço fixo no código.
- **O e-mail** é o de entrada da própria pessoa (`acesso.email`). A mensagem só leva dados dela, sem nome de outro militar.
- **A janela mostra o texto** que vai ser copiado, numa caixa de leitura abaixo da senha, para o auxiliar conferir antes de colar. O "Copiar" copia a mensagem inteira e passa a dizer "Copiada".
- **Se o navegador recusar a cópia,** o texto fica selecionável na caixa, como hoje com a senha.
- **Sem e-mail de entrada:** a mensagem não sai. O "Gerar senha provisória" de hoje já não funciona sem e-mail; confira o comportamento e mantenha.

**O código de 24 horas** (decisão do usuário):
- vale 24 horas e continua de uso único;
- ficam as 5 tentativas e os limites de pedidos (recomendação da SAC), porque o código passa mais tempo na caixa de e-mail;
- o e-mail diz "Ele vale por 24 horas e serve uma vez.".

**Fora desta entrega:** o domínio próprio no Brevo, plano B, sem decisão do usuário.

**Dados:** nada pessoal nos testes; e-mails e nomes fictícios.

## Review Focus

1. **O código pedido há 23 horas** ainda entra, e **o de 25 horas** não entra. O teste fica na Task 2.
2. **Um segundo pedido de código** dentro das 24 horas: o anterior continua valendo ou deixa de valer, como já é hoje (não mude a regra). Os limites de pedidos continuam. O teste fica na Task 2.
3. **A mensagem com um e-mail comprido a 390 px:** a caixa quebra a linha e não rola para o lado. A conferência fica na Task 1, pela foto.
4. **A senha provisória que vence à meia-noite:** a data e a hora da mensagem são as mesmas do "Vale até" da janela. O teste fica na Task 1.

---

### Task 1: A mensagem para o WhatsApp

**Files:**
- Create: `apps/web/src/lib/primeiro-acesso.ts`
- Modify: `apps/web/src/componentes/militares/AcessoAoSistema.tsx`
- Test: `apps/web/src/__testes__/primeiro-acesso-mensagem.test.tsx`

**Interfaces:**
- Produces: `mensagemDoPrimeiroAcesso({ link, email, senha, validaAte }: { link: string; email: string; senha: string; validaAte: string }): string`.

- [ ] **Step 1: Os testes que falham.**
  - `a mensagem tem as cinco linhas, com o link, o e-mail, a senha e a validade`;
  - `"Copiar" copia a mensagem inteira, não só a senha`;
  - `a janela mostra o texto antes de copiar`;
  - Review Focus 4.
- [ ] **Step 2:** Rode `pnpm --filter web test -- primeiro-acesso-mensagem`. Esperado: FALHA.
- [ ] **Step 3: Implemente.** A validade usa o mesmo formato do "Vale até" (`dataDoInstante`).
- [ ] **Step 4:** Rode. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.131: a mensagem pronta para o WhatsApp`.

### Task 2: O código de 24 horas

**Files:**
- Modify: `apps/api/src/acesso-por-email/rotas.ts` e `apps/api/src/acesso-por-email/codigo.ts`
- Test: ajuste `apps/api/test/acesso-por-email-envio.test.ts` (~83), `acesso-por-email-pedido.test.ts` (~164) e `acesso-por-email-senha.test.ts` (~118)

- [ ] **Step 1: Os testes que falham.**
  - `o e-mail diz "24 horas"`;
  - Review Focus 1 e 2.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3:** Implemente: `VALIDADE_DO_CODIGO_MS = 24 * 60 * 60_000`, com o comentário e os dois textos do e-mail.
- [ ] **Step 4:** Rode `pnpm --filter api test -- acesso-por-email`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.131: o código do primeiro acesso vale 24 horas`.

### Task 3: O telefone só pelo pedido (decisão do usuário de 6/12)

A rota antiga `PATCH /api/eu/telefone` grava o telefone na hora, sem aprovação, mesmo com a seção Contato fechada pela unidade. Desde a 6.116, Minha ficha pede o telefone como os outros campos, e nenhuma tela usa a rota. Ela sai.

**Files:**
- Modify: o arquivo que monta a rota (ache com `git grep -n "eu/telefone" apps/api/src`) e o contrato, se houver um só dela
- Test: o teste que usava a rota; troque-o por um que confirma a resposta 404

- [ ] **Step 1: O teste que falha.** `PATCH /api/eu/telefone dá 404`; e o pedido do telefone pela Minha ficha continua funcionando.
- [ ] **Step 2:** Rode. Esperado: FALHA.
- [ ] **Step 3:** Tire a rota e o que só ela usava. Confira com `git grep` que nada no site a chama.
- [ ] **Step 4:** Rode e rode `pnpm --filter api test`. Esperado: PASSA.
- [ ] **Step 5: Commit.** `6.131: o telefone só pelo pedido`.

### Task 4: Fechamento

- [ ] **Step 1:** Rode `pnpm test && pnpm typecheck && pnpm build:vercel`. Esperado: tudo verde.
- [ ] **Step 2:** No site local com dados fictícios, em 1440 e 390 px: gere a senha provisória, confira o texto na janela, copie e cole num editor. Fotografe.
- [ ] **Step 3:** Revisão pelo Opus medium. Envie a branch e o resumo à PLANEJAMENTO.

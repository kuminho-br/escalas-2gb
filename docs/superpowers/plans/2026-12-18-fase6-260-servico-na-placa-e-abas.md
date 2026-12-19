# 6.260 — O serviço como etiqueta na placa e os grupos em abas (itens 225 e 230)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, com frontend-design:frontend-design (é tela). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** no Escolher militar e no Trocar serviço, duas mudanças:
- o serviço vira uma etiqueta dentro da placa, na cor do serviço;
- os grupos voltam a ser abas.

**Architecture:** só o site. Os arquivos são:
- `apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx` (`itemDe`, a lista do Acumulando e os `GrupoRecolhivel` das linhas ~203–233);
- `apps/web/src/componentes/grade/TrocarServico.tsx` (a aba "Por outro militar");
- `apps/web/src/componentes/escala-do-mes/ItemEmChoque.tsx`.

As abas voltam pelo `Tabs` de `componentes/ui/tabs`, no desenho do commit `41c4052` (6.174); leia com `git show 41c4052:apps/web/src/componentes/escala-do-mes/EscolherMilitar.tsx`. Sem API e sem migração.

**Tech Stack:** React, Tailwind, Vitest.

**Spec:** os itens 225 e 230 do pool da VALIDAÇÃO, decididos pelo usuário em 17/12 e 18/12.
- **225, opção A:** "Uma peça só: o serviço entra dentro da placa, na ponta direita, como etiqueta com a cor do serviço vinda de Configurações. Quando dá para trocar o serviço, a etiqueta ganha uma setinha e abre a lista ao tocar; quando é fixo, fica sem setinha. Clicar no resto da placa escala." No grupo Em choque, "Acumular mesmo assim" vira só "Acumular".
- **230:** "Abas nos dois: no Escolher militar e no Trocar. No Trocar, abas dentro da aba 'Por outro militar' (o 'Já escalados neste dia' vira mais uma aba)." Isso desfaz a parte da decisão de 14/12 (item 176, 6.189) que pôs os grupos recolhíveis. As propostas aprovadas junto:
  - cada aba com a contagem;
  - a busca e a chave valem para todas, e as contagens acompanham;
  - abre na primeira aba que tem alguém;
  - a aba vazia diz "Ninguém nesta aba." (com busca: "Ninguém com esse nome nesta aba.");
  - o rodapé "Ficaram de fora: …" continua embaixo, fora das abas.

## Global Constraints

- **A etiqueta e o clique da placa (botão dentro de botão não vale).** A linha vira um contêiner (`li` com `relative`), com dois irmãos:
  - o botão da placa, que ocupa a linha inteira e escala;
  - a etiqueta, posicionada por cima, na ponta direita (`absolute right-2 top-1/2 -translate-y-1/2`).

  A placa reserva à direita o espaço da etiqueta (`pr-` igual à largura dela), para o nome nunca ficar embaixo. Os dois casos da etiqueta:
  - **Fixa (um serviço só):** é um `span` com `pointer-events-none`; clicar nela escala, como o resto da placa.
  - **Com troca (mais de um serviço):** é um `<select>` nativo transparente sobre a etiqueta desenhada, com a mesma caixa, o `aria-label` `Serviço de <nome>` e a setinha (`ChevronDown`). Assim a lista abre ao tocar no celular e no computador, e o clique não chega ao botão da placa.
- **A cor:** o fundo e o texto da etiqueta vêm de `corLegivel(cor do serviço)`, de `apps/web/src/lib/cores.ts`, como a 6.240, com o anel de `estiloDaMarca` onde a cor some. A cor vem do turno ou serviço do candidato. Se o `Candidato['servicos']` não trouxer a cor, ela entra no contrato e na API dos candidatos, como campo `cor` em cada serviço. Diga isso no resumo.
- **O que não pode quebrar:**
  - a 6.253: a nota e a faixa vinho dentro do cartão;
  - a 6.253: o "Escolher" com o `sr-only` "Escalar mesmo assim";
  - a 6.243: o serviço fixo aparece só quando a faixa tem mais de um serviço (`faixaTemMaisDeUmServico`); numa faixa de um serviço, nem etiqueta nem caixa;
  - a 6.237 e a 6.249: as marcas de nota.
- **"Acumular mesmo assim" → "Acumular"** no texto visível. O nome acessível continua "Acumular mesmo assim: <posto nome>", pelo mesmo `sr-only` da 6.253.
- **As abas:**
  - **Escolher militar:** Da unidade, Externos, Acumulando, Em choque.
  - **Trocar › Por outro militar:** Da unidade, Externos, Acumulando, Em choque, Já escalados neste dia.

  A busca e a chave ficam acima das abas.
- **`GrupoRecolhivel.tsx`:** se ficar sem uso, saia. Confira com grep.
- **`docs/decisoes.md`:** uma linha de 18/12: "os grupos do Escolher militar e do Trocar voltam a ser abas (item 230), o que muda a parte da decisão de 14/12 (item 176) dos grupos recolhíveis; o serviço vira etiqueta na placa (item 225)".
- Nomes fictícios nos testes.

## Review Focus

- **Nome comprido com a etiqueta com troca:** o nome corta e não fica embaixo da etiqueta; a setinha continua visível.
- **Tocar na etiqueta com troca:** abre a lista e não escala. Tocar no resto da placa escala com o serviço escolhido.
- **Aba aberta com a busca:** filtrar até zerar a aba aberta mostra "Ninguém com esse nome nesta aba.", e as contagens das outras acompanham.
- **Abrir com a primeira aba vazia:** abre na primeira que tem alguém.
- **Leitor de tela:** a placa é lida com o "Escalar mesmo assim" quando é o caso, e a etiqueta com troca é lida como "Serviço de <nome>, <serviço>".

---

### Task 1: A etiqueta na placa

**Files:**
- Modify: `EscolherMilitar.tsx`, `TrocarServico.tsx`, `ItemEmChoque.tsx`, mais um componente novo `apps/web/src/componentes/escala-do-mes/EtiquetaDoServico.tsx`
- Modify, só se faltar a cor: `pacotes/contratos/src/escala-do-mes.ts` (`Candidato.servicos[].cor`) e o ponto da API que monta os serviços do candidato
- Test: `apps/web/src/__testes__/escolher-militar-grupos.test.tsx`

**Interfaces:**
- `EtiquetaDoServico({ servicos, turnoId, aoTrocar, nome }: { servicos: { turnoId: string; nome: string; cor: string }[]; turnoId: string; aoTrocar?: (turnoId: string) => void; nome: string })`. Com um serviço, sai a etiqueta fixa; com mais de um, a etiqueta com o `select`.

- [ ] **Step 1: os testes que falham.**
  - Com um serviço, numa faixa de dois: a etiqueta fixa com o nome do serviço, na cor ajustada, dentro do `li` e fora do botão. Clicar nela escala.
  - Com dois serviços: o `combobox` "Serviço de X" sobre a etiqueta. Trocar e depois clicar na placa escala no serviço trocado.
  - Numa faixa de um serviço: nem etiqueta nem caixa (6.243).
  - "Acumular" no texto e "Acumular mesmo assim" no nome acessível.
  - A nota e a faixa da 6.253 continuam.
- [ ] **Step 2:** rodar, implementar, rodar. Acerte os testes que olhavam a `Selecao` separada e conte as trocas no resumo.
- [ ] **Step 3:** commit `6.260: o serviço vira etiqueta na placa, na cor dele (item 225)`.

### Task 2: As abas

**Files:**
- Modify: `EscolherMilitar.tsx` e `TrocarServico.tsx`; e `GrupoRecolhivel.tsx`, se ficar sem uso
- Test: `escolher-militar-grupos.test.tsx` e o teste do Trocar (`grade-trocar.test.tsx`)

- [ ] **Step 1: os testes que falham.**
  - As abas com as contagens.
  - Abre na primeira com alguém.
  - "Ninguém nesta aba." e "Ninguém com esse nome nesta aba.".
  - A busca e a chave valem para todas.
  - O rodapé "Ficaram de fora" fica fora das abas.
  - No Trocar, as abas dentro de "Por outro militar", com "Já escalados neste dia" como a última.
- [ ] **Step 2:** rodar, implementar, rodar.
- [ ] **Step 3:** a linha em `docs/decisoes.md`. Depois, `pnpm test && pnpm typecheck && pnpm build:vercel` → verde.
- [ ] **Step 4:** commit `6.260: os grupos do Escolher militar e do Trocar voltam a ser abas (item 230)`.

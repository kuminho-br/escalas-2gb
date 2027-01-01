# 9.3.1: mais um traço na ponta de baixo da corda do Nexus

> **Para quem executa:** use superpowers:executing-plans. Sonnet (high) executa e Opus (medium) revisa, com o model explícito. Passos com caixa (`- [ ]`).

**Objetivo:** a ponta da corda que aparece embaixo do mosquetão, à direita, ganha um traço, como o resto da corda, para não parecer lisa.

**Origem:** pedido do usuário de 01/01/2027, trazido pela DOMÍNIO; o usuário viu as opções e aprovou o traço centrado na ponta, para valer em tudo o que já existe. Acerto da 9.3 ([plano](2026-12-31-fase9-3-marca-nexus.md), #931).

**Tamanho:** site só; sem migração, sem API.

## Restrições

- O traço, no quadro de 100 × 100, mesma máscara e mesma grossura (2) dos outros, **no fim da lista de riscos**: `M63.3 89.45L56.7 94.05`.
- Vale só onde a corda já é riscada: o símbolo de 40 px para cima e o ícone do celular.
- **Não muda:** a corda lisa abaixo de 40 px; o `icone.svg` da aba; o símbolo dos PDFs (`apps/api/src/documentos/folha.ts`), lisos por decisão da 9.3. Os mockups em `docs/telas/` e a vinheta dos vídeos são da DESIGN; a regravação dos vídeos, da UNIVERSIDADE.

## Tarefa 1: o traço no símbolo e no ícone do celular

**Arquivos:**
- Modificar: `apps/web/src/componentes/marca/Nexus.tsx` (a constante `RISCOS`: acrescentar o traço no fim).
- Modificar: `apps/web/public/icone-do-celular.svg` (o mesmo caminho no fim do `d` dos riscos, na máscara `c`).
- Regerar: `apps/web/public/icone-do-celular.png` a partir do SVG, no mesmo tamanho de hoje (180 × 180, fundo sem transparência, como o atual). Ferramenta (sharp, resvg…) instalada fora do repositório, sem entrar no `package.json`.
- Teste: `apps/web/src/__testes__/marca-nexus.test.tsx`.

- [ ] **Passo 1: o teste que falha.** Em `marca-nexus.test.tsx`:
  - `o símbolo de 40 px tem o traço da ponta de baixo da corda`: renderiza `<MarcaNexus tamanho={40} />` e espera que o `d` de `[data-riscos]` termine em `M63.3 89.45L56.7 94.05`;
  - `o ícone do celular tem o traço da ponta de baixo da corda`: lê `apps/web/public/icone-do-celular.svg` e espera que o `d` dos riscos da máscara `c` termine no mesmo traço;
  - os testes de hoje seguem valendo: abaixo de 40 px, sem `[data-riscos]`; o `icone.svg` sem riscos.
- [ ] **Passo 2:** rodar `pnpm --filter web exec vitest run src/__testes__/marca-nexus.test.tsx` e ver os dois novos falharem.
- [ ] **Passo 3:** acrescentar o traço em `Nexus.tsx` e no `icone-do-celular.svg`; regerar o PNG.
- [ ] **Passo 4:** rodar de novo e ver passar; rodar também `marca-nas-telas`, `guarda-de-estilo` e `tema-escuro`.
- [ ] **Passo 5:** fotografar o símbolo (tela de entrar, menu, rodapé) e o PNG do celular ampliado, antes e depois, com dados fictícios.
- [ ] **Passo 6:** `pnpm test && pnpm typecheck && pnpm build:vercel` (por lotes se a suíte travar); commit `9.3.1: mais um traço na ponta de baixo da corda do Nexus`.

## Foco da revisão

1. O traço entra no fim da lista, sem mexer nos outros riscos nem na máscara do mosquetão.
2. O PNG do celular sai do SVG novo, no mesmo tamanho e sem fundo transparente (o iPhone pinta de preto o transparente).
3. Nada muda no `icone.svg` da aba nem no símbolo dos PDFs.

# 6.102.7: o mapa das unidades

> **Para quem executa:** use superpowers:executing-plans. Antes de enviar a branch: `pnpm test && pnpm typecheck && pnpm build:vercel`. **Tela:** ativar também a skill `frontend-design:frontend-design`.

**Objetivo:**
- O cadastro da unidade ganha a posição no mapa (latitude e longitude).
- O rodapé da tela inicial ganha "Ver no mapa", que abre "As unidades no mapa": a unidade da pessoa em destaque e as demais, com a lista ao lado.

**Spec:** `docs/superpowers/specs/2026-12-02-tela-inicial-v4-design.md`: seção 11 ("O mapa das unidades"), Dados novos 6, Pergunta em aberto 2 e critério de aceite 9. **Mockup:** o mapa da proposta F em `docs/telas/refatoracao/inicio-v4/` (procurar "As unidades no mapa" no `inicio-v4.js`). O mapa do mockup é um desenho; aqui ele é um mapa de verdade.

**Branch:** `fase6-102-7-mapa-das-unidades`. **Migração:** a próxima livre (a 6.161 usa a 0091). Plano pedido pelo usuário em 10/12; vai à DESENVOLVIMENTO só com a ordem dele.

## Decisões da PLANEJAMENTO (o usuário pode corrigir)

- **A. O mapa** é o OpenStreetMap, sem chave, como a DESIGN sugeriu (Pergunta em aberto 2).
  - Biblioteca: `leaflet` 1.9.4, com `@types/leaflet`, carregada só quando a janela abre (`import()` dinâmico), para não pesar a tela inicial.
  - Atribuição obrigatória: "© OpenStreetMap".
- **B. Quem preenche a posição:** quem edita o endereço da unidade (Configurações, `EnderecoDaUnidade`), com a mesma permissão.
  - São dois campos, "Latitude" e "Longitude", com a dica "No Google Maps, toque e segure no ponto: os dois números aparecem em cima."
  - Valem os dois ou nenhum: latitude entre −90 e 90 e longitude entre −180 e 180, com até 6 casas.
  - Clicar no mapa para marcar fica para depois.
- **C. "2º GB" ou "Todas":** a escolha "do grupamento" é a unidade da pessoa, se ela tem unidades de baixo; senão, a unidade de cima dela. Vale com todas as de baixo dessa. O rótulo é a sigla ("2º GB"). Abre nessa escolha.
- **D. A unidade sem posição** não entra no mapa nem na lista. O rodapé mostra "Ver no mapa" só se alguma unidade da escolha "Todas" tem posição.
- **E. "Abrir a rota"** abre o Google Maps numa aba nova: `https://www.google.com/maps/dir/?api=1&destination=<lat>,<long>`. "Ver na Árvore hierárquica" leva a `/estrutura` com a unidade escolhida.

## Global Constraints

- **Textos da spec:**
  - "Ver no mapa" e o título "As unidades no mapa";
  - a escolha "2º GB" / "Todas";
  - "N unidades no mapa" (com 1: "1 unidade no mapa");
  - "Voltar à tela inicial", "Abrir a rota" e "Ver na Árvore hierárquica".
- **Os pontos são losangos** (o `Losango` que a tela inicial já tem):
  - o da unidade da pessoa é vermelho, com o pulso de radar;
  - o escolhido é em brasa e mostra o nome.
  - Com menos movimento, o pulso não pulsa.
- **A janela é um diálogo:** fecha com Esc e devolve o foco a "Ver no mapa". No celular, a lista desce para baixo do mapa.
- **Leitura de tela:** cada losango tem o nome da unidade como texto.

## Review Focus

1. **Nenhuma unidade com posição** (o banco de hoje): "Ver no mapa" não aparece, e nada quebra.
2. **A unidade da pessoa sem posição e as outras com:** o mapa abre enquadrando as que têm, sem destaque.
3. **Latitude com vírgula** ("-8,05"): o formulário aceita e grava com ponto. Só um dos dois preenchido: a frase "Preencha a latitude e a longitude, ou nenhuma das duas."
4. **Celular (390 px):** o mapa ocupa a largura, a lista desce, e nada rola para o lado.
5. **Sem internet para os mapas** (a camada não carrega): a lista continua funcionando.

---

### Task 1: a posição no cadastro

**Arquivos:**
- Migração `NNNN_posicao_da_unidade.sql`, com o próximo número livre:
  - `alter table unidade add column latitude numeric(9,6), add column longitude numeric(9,6)`;
  - `check ((latitude is null) = (longitude is null))`, mais os intervalos.
- `pacotes/contratos`: os dois campos no esquema do endereço da unidade, com a mensagem do Review Focus 3.
- A rota que grava o endereço da unidade (achar com `grep -rn "logradouro" apps/api/src`): grava e devolve os dois.
- `apps/web/src/componentes/configuracoes/EnderecoDaUnidade.tsx`: os dois campos e a dica (decisão B).
- Testes:
  - API: gravar e ler; só um dos dois é recusado; fora do intervalo é recusado;
  - site: a vírgula vira ponto.

- [ ] **Step 1:** os testes falhando.
- [ ] **Step 2:** implementar; ver passar.
- [ ] **Step 3:** regenerar o DER (`node docs/ferramentas/der/gerar-der.mjs`) e conferir o diff.
- [ ] **Step 4:** commit `6.102.7: a posição da unidade no cadastro`.

### Task 2: as unidades no mapa

**Arquivos:**
- API: `GET /unidades/no-mapa`, para toda conta com sessão. Devolve as unidades com posição: `{ id, sigla, nome, deCima: string | null, endereco: string[], latitude, longitude }[]`, mais o `grupamento: { id, sigla, ids: string[] }` da decisão C.
- `pacotes/contratos`: `UnidadeNoMapa`.
- Web:
  - criar `apps/web/src/componentes/inicio/MapaDasUnidades.tsx`, a janela com o Leaflet;
  - `RodapeDaInicial.tsx` ganha "Ver no mapa" embaixo do endereço (decisão D).
- `apps/web/package.json`: `leaflet` e `@types/leaflet`, com versões fixas.
- Testes:
  - API: a lista, e o `grupamento` para quem está numa SB (a de cima) e para quem está no GB (a própria);
  - site, com o Leaflet substituído no teste:
    - "Ver no mapa" abre a janela;
    - a escolha troca a lista e "N unidades no mapa";
    - Esc fecha e devolve o foco;
    - Review Focus 1.

- [ ] **Step 1:** os testes falhando.
- [ ] **Step 2:** implementar; ver passar.
- [ ] **Step 3:** conferir no navegador com unidades fictícias posicionadas em Pernambuco, em 1440 e 390 px.
- [ ] **Step 4:** commit `6.102.7: as unidades no mapa`.

---

**Depois do deploy (PLANEJAMENTO):** aplicar a migração e regenerar e republicar o DER. Até alguém preencher as posições, "Ver no mapa" fica escondido (Review Focus 1). A VALIDAÇÃO preenche a posição de duas ou três unidades para testar.

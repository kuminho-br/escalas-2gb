# Nexus (Sistema de Escalas 2º GB)

Nexus é o nome do sistema nas telas desde 31/12/2026; o repositório e as pastas mantêm o nome antigo. Automação das escalas de serviço da 1ª SB / 2º GB (Corpo de Bombeiros Militar de Pernambuco).

- **Sistema novo (onde está o trabalho):** API Hono + Postgres, site React e um motor de regras em TypeScript. A fase atual e o que vem depois estão em `docs/superpowers/plans/2026-11-16-roadmap-migracao.md`; este arquivo não registra o estado do projeto.
- **Protótipo:** Google Apps Script + Google Sheets, usado como referência das regras. Instruções em `prototipo/CLAUDE.md`.
- Repositório: `kuminho-br/escalas-2gb` (privado). Código local: `C:\projetos\escalas-2gb`.

## Onde está cada coisa

| Pasta | O que tem |
|---|---|
| `pacotes/dominio/` | Motor de regras (puro: sem banco, sem tela) |
| `pacotes/contratos/` | Esquemas zod de entrada e saída da API, usados pela API e pelo site |
| `apps/api/` | API: rotas por assunto em `src/` (`cadastros`, `escala`, `efetivo`, `grade`, `voluntariado`, `usuarios`…), importação em `src/importacao`, migrações em `banco/migracoes` |
| `apps/web/` | Site: `routes/_app`, componentes, `__testes__` |
| `casos/` | Casos gravados do protótipo, referência do motor (ver `casos/LEIAME.md`) |
| `prototipo/` | Apps Script (escopo global único) |
| `docs/` | Documentação. Comece por `docs/LEIAME.md` |

## Como trabalhar

- Uma branch por entrega, a partir da `main`, com nome `faseN-<tema>` (ex.: `fase4-5-<tema>`), `pN-M-<tema>` nas entregas paralelas (ex.: `p1-1-quadros`) ou `docs-<tema>`. Uma entrega por PR. **Merge só com anuência do usuário.**
- Cada sessão trabalha na sua pasta (`C:/projetos/escalas-2gb-<sessão>`, criada com `git worktree`). Nunca trocar de branch na pasta de outra sessão.
- Antes de abrir PR: `pnpm test && pnpm typecheck`; mexeu na API ou no site: `pnpm build:vercel`.
- `pnpm test:prototipo` roda só os testes do protótipo.
- Mudou uma regra no protótipo: `pnpm casos:gravar`, conferir `git diff casos` e `pnpm --filter dominio test`. Regra só do sistema novo não grava caso: testa em `pacotes/dominio/test`.
- Nenhum dado pessoal real em repositório, teste ou CI: nomes fictícios. A matrícula não diz o que é teste (`990xxx-x` é de militar real): no banco, o militar de teste tem a marca `de_teste`, e teste nunca grava nem apaga no banco real. Nunca ler nem imprimir segredos (`.env*`).

## Sessões

Cada sessão tem um papel; **só a DESENVOLVIMENTO e a DESENVOLVIMENTO 2 alteram código**.

| Sessão | Papel |
|---|---|
| DESENVOLVIMENTO | Implementa e testa; ao fim da entrega, envia a branch e o resumo à PLANEJAMENTO |
| DESENVOLVIMENTO 2 | O mesmo papel, em paralelo, na própria pasta (`C:/projetos/escalas-2gb-desenvolvimento-2`); a PLANEJAMENTO distribui as entregas entre as duas sem sobrepor arquivos nem migrações |
| PLANEJAMENTO | Specs e planos de cada entrega; abre o PR e mescla; põe no roadmap as ideias vindas da CONCEPÇÃO |
| VALIDAÇÃO | Recebe entregas prontas; o usuário testa à mão e dá o retorno |
| SAC | Responde às dúvidas do usuário sobre o sistema e as regras; as decisões que surgem vão à PLANEJAMENTO (substituiu a DÚVIDAS) |
| DESIGN | Interface e experiência de uso (UI e UX): telas, mockups e o caminho do usuário no aplicativo |
| DOCUMENTAÇÃO | Controla os documentos, mede a qualidade e propõe melhorias; checagem quando o usuário pede |
| CONCEPÇÃO | Esclarece com o usuário as ideias novas que mudam o domínio ou o escopo e faz a modelagem inicial, só de estrutura (entidades, colunas e relações); registra em `docs/ideias/<tema>.md` e envia à PLANEJAMENTO |
| DOMÍNIO | Dona do modelo do domínio (ontologia, tesauro, restrições): confere se ideias, regras e migrações cabem nele; modela com o usuário numa branch `docs-*` e envia à PLANEJAMENTO |
| BACK-END | Servidor, deploy, banco de dados e o acompanhamento deles, com foco no tráfego do banco (egress do Supabase): mede, diagnostica e propõe; o que virar entrega vai à PLANEJAMENTO |
| DEPURAÇÃO | Diagnostica os defeitos do aplicativo (regra, tela ou resposta da API): acha a causa e traz alternativas com recomendação; decidido pelo usuário, pede o plano à PLANEJAMENTO. Causa de servidor, deploy, banco, custo ou tráfego vai à BACK-END |
| UNIVERSIDADE | Onde o usuário aprende sobre o sistema e as tecnologias dele, do geral ao específico; só explica |

**Ideia nova** (decisão do usuário, 22/11/2026):
1. A CONCEPÇÃO esclarece a ideia e registra a modelagem em `docs/ideias/<tema>.md`, numa branch `docs-ideia-<tema>`.
2. A PLANEJAMENTO põe a ideia no ponto do roadmap mais adequado para elucidá-la e abre o PR. A ideia sempre entra, com ajustes de domínio se for o caso, e o ponto pode mudar durante a elucidação.

O roadmap é atualizado pela PLANEJAMENTO e pela DOCUMENTAÇÃO.

## Domínio, em poucas linhas

- **Serviço:** origem administrativa da hora (Pronto, JES, Saldo, Diária, PJES). **Guarnição:** posto operacional (ABT, APH, ACO…). **Escala:** agrupamento de serviços com a mesma demanda.
- **Saldo:** militar do Adm que cobre um turno do Pronto; é alocado por último.
- **Jornadas:** Adm (expediente em dias úteis) e Pronto (turnos A, B e C; os de 12 h são A e B).
- **Voluntário:** Diária não exige o atributo "Voluntário PJES" (basta o formulário mensal); todo serviço do tipo PJES (JES, CPRH, Defensoria…) exige esse atributo no cadastro (RN-04, RN-46).
- Glossário completo: `docs/negocio/glossario.md`. Regras: `docs/negocio/regras/LEIAME.md`.

**CNH** (hierarquia do CTB, fixa no código, decisão de 18/11/2026): A é isolada, não habilita nenhuma outra e nenhuma outra a habilita. B habilita B; C habilita C e B; D habilita D e C; E habilita E e D (e, pela cadeia, C e B).

## Princípios de design

- **Barreira de suporte:** até onde o sistema ajuda o escalante a não errar. **Barreira de automação:** até onde faz sozinho com as entradas certas. A meta é a automação alcançar o suporte.
- O escalante nunca deve ser bloqueado de fechar a escala.
- Painéis sucintos, com pouca informação na tela. Textos sem jargão.
- Preferir cadastro pelo usuário a constante no código (exceção: a hierarquia de CNH).

## Documentação

O repositório é a versão oficial de todos os documentos. Índice, quem cuida de cada um e a régua de qualidade: `docs/LEIAME.md`.

Nada de "Adendo": a mudança vai direto no texto, e a decisão do usuário ganha uma linha em `docs/decisoes.md` no mesmo PR.

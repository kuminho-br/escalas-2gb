# Estrutura organizacional e competências — design

30/11/2026 · modelagem da sessão DOMÍNIO com o usuário (29 e 30/11/2026) · plano de implementação: a cargo da PLANEJAMENTO · atualiza `2026-11-23-arvore-generica-design.md` e `2026-11-23-camadas-de-visao-design.md`

## Por quê

A árvore de unidades é a base de tudo: lotação, herança de configurações e acesso. Ela representa bem a linha de comando, mas não a realidade de quem cuida de quê. Três sintomas:

- **O pessoal do Adm não entra na escala da SB.** A escala só pega quem está lotado exatamente na unidade dela. Se o Adm for lotado nas seções da Divisão Administrativa (onde o QOD o põe), a 1ª SB não o escala no Saldo. Hoje funciona porque ele está lotado na própria 1ª SB.
- **O rótulo da lotação** tem dois formatos (ficha e placa) e não segue o uso: "1ª SB / 2º GB" para quem está numa seção de bombeiros, o nome da própria unidade para os outros, sem a divisão.
- **O acesso funcional não existe.** A Seção de Pessoal cuida do Pecúlio do GB inteiro, a Seção de Instrução cuida da instrução, e nada disso sai da árvore: sai da especialidade da seção.

## O que o QOD mostra

O QOD (Quadro de Organização e Distribuição do CBMPE) organiza o 2º GB assim:

```
2º GB
├─ Comando, Subcomando, Secretaria e Ajudância (+ NAS)
├─ Divisão de Operações: chefe + auxiliares próprios
│   ├─ Seção de Instrução e Coordenação Técnica (SICT)
│   ├─ Seção de Estatística Operacional
│   └─ 1ª a 7ª Seção de Bombeiros
└─ Divisão Administrativa: chefe
    └─ Seções de Pessoal, Tesouraria, Almoxarifado, Transporte/SG/Telemática, Material Operacional
```

- **As divisões são nós de comando de verdade:** têm chefe e efetivo próprio, e o chefe da SB responde ao chefe da Divisão de Operações (usuário, 29/11/2026). A árvore de hoje está certa.
- **"Seção" nomeia duas coisas diferentes.** A Seção de Bombeiros é subunidade operacional (comando e quartel próprios, de 20 a 90 militares, com guarnições). A seção administrativa é órgão de apoio do comando (3 a 14 militares, no quartel do GB). As SBs vêm da hierarquia; as seções administrativas vêm das especializações administrativas.
- **SB = Seção de Bombeiros** (aba de siglas do QOD). Fecha a pendência P1 do glossário (para a DOCUMENTAÇÃO).
- **O QOD tem encargos:** um militar acumula a chefia de outra seção (o chefe da Secretaria responde também pela Seção de Pessoal). Fica para quando o QOD for modelado (Não objetivos).

## Decisões do usuário (29 e 30/11/2026)

1. A árvore é a linha de comando e continua a base da estrutura.
2. **Competência na unidade** (caminho A, entre três: ver Abordagens). Uma unidade recebe competências: um **assunto** e um **alcance**.
3. O alcance padrão de uma seção administrativa é **tudo o que está abaixo do nó que ela assessora**.
4. Competências do 2º GB: Pecúlio (Seção de Pessoal), Instrução (SICT), Escalas (Divisão de Operações e filhos). A Divisão de Operações escala quem é do GB, mesmo fora da árvore dela.
5. Embora a Seção de Pessoal seja a dona do Pecúlio do GB, a Divisão de Operações e as SBs editam o Pecúlio da própria árvore. O que é só da dona: **a fiscalização e o cuidado com o Pecúlio como um todo**.
6. O alcance de Escalas vale para as SBs: um auxiliar da Seção de Pessoal tira Saldo na 2ª SB escalado pelo escalante de lá, e um militar do Pronto da 3ª SB é escalado num JES da 1ª SB sem a 3ª SB saber.
7. O nível de divisão é ignorado no rótulo da lotação, sem regra fixa no código.
8. A estrutura é a mais genérica e flexível possível, moldável pelo usuário: (1) criar e configurar a estrutura (relação hierárquica); (2) gerenciar o acesso por função (relação funcional).
9. O "Coordenador" (`gestor_lateral`) ficou obsoleto e deixa de existir.
10. Os acoplamentos (soluções fixas no código) são rastreados e eliminados na implementação.
11. Sem mockups agora: a PLANEJAMENTO faz o plano de implementação.

## Abordagens

| Caminho | Como funciona | Por que não / por que sim |
|---|---|---|
| **A. Competência na unidade** (escolhido) | A unidade diz o que cuida e sobre quem; quem tem nível de acesso nela ganha o assunto sobre o alcance | O acesso segue a estrutura (quem muda de seção leva e perde o acesso junto); usa a árvore e os níveis que já existem; é o degrau para o QOD |
| B. Perfil por módulo | O administrador cria perfis e os dá a pessoas, com alcance | Solto da estrutura: a especialidade fica em dois lugares (lotação e perfil) e o perfil sobra quando a pessoa muda. "Equipe como especialização" misturaria o ciclo da escala com a organização |
| C. Modelar o QOD | Cada unidade tem vagas (chefe, auxiliares, posto); a pessoa ocupa a vaga, com encargo | O mais fiel, mas pesado agora: centenas de vagas para cadastrar e manter. Entra depois, dentro das unidades que já têm competência |

## O modelo

Termos da ontologia ORG do W3C, para quem for estender: a unidade é `org:OrganizationalUnit`; a competência faz o papel de `org:purpose` (para que a unidade existe); o nível de acesso é o `org:Role` (o tipo de atribuição); a vaga do QOD será o `org:Post` (não entra agora).

### 1. Linha: a árvore

- Continua como está (árvore genérica, 23/11/2026): qualquer tipo abaixo de qualquer tipo, editável pelo administrador e pelo gestor da sua unidade para baixo.
- O nível de acesso numa unidade dá **editar como hoje** na unidade e abaixo dela, nos assuntos que a unidade tem (item 3).

### 2. Tipo de unidade: duas configurações novas

O tipo continua sendo cadastro do usuário (só nome e ordem). Ganha duas marcas, editadas pelo administrador:

| Marca | Efeito | Exemplo |
|---|---|---|
| **Aparece na lotação** (sim/não; padrão sim) | O tipo com "não" é pulado quando o sistema monta o rótulo e quando procura o nó assessorado (alcance padrão) | Divisão: não |
| **Mostra a unidade de cima** (sim/não; padrão não) | O rótulo vira "unidade / primeira unidade acima que aparece" | Seção de Bombeiros: sim |

- O "aparece" vale só para os níveis **acima** da lotação: quem está lotado na própria divisão a vê no rótulo ("DA").
- Com isso o usuário separa a Seção de Bombeiros da seção administrativa, que hoje são o mesmo tipo "Seção" (carga inicial proposta abaixo).

| Tipo | Aparece | Mostra a de cima | Rótulo |
|---|---|---|---|
| Grupamento | sim | não | 2º GB |
| Divisão | não | não | (pulada) |
| Seção de Bombeiros | sim | sim | 1ª SB / 2º GB |
| Seção administrativa | sim | não | SP |

- **Um rótulo só**, na ficha, na placa, nas listas e na escala. Onde unidades de lugares diferentes se misturam, a desambiguação de hoje ("1ª SB (2º GB)") continua.

### 3. Competência

| Campo | Regra |
|---|---|
| Unidade | quem tem a competência |
| Assunto | do catálogo fixo, que acompanha os módulos: **Pecúlio**, **Escalas**, **Instrução** (cresce com os módulos, como os blocos de "Quem vê o quê") |
| Alcance | **uma unidade fixa**, com a marca "inclui as unidades de baixo" (a "própria árvore" saiu na 6.93.1: a hierarquia já dá isso a quem tem nível de acesso). Padrão ao criar: a unidade assessorada, ou seja, a primeira acima cujo tipo aparece na lotação |
| Vigência | desde, até (como os níveis de acesso) |

- **Sem herança para baixo** (decisões do usuário, 3/12/2026): o poder da competência e o alcance dela são coisas diferentes.
  - **O poder sobe e não desce:** quem tem nível de acesso na unidade dona ou numa unidade acima dela tem a competência (a Divisão de Operações ganha a da 1ª SB sem cadastro); quem tem nível só numa unidade abaixo da dona, não. Se o filho pudesse tudo o que o pai pode, o GB não precisaria delegar competências às seções administrativas.
  - **O alcance desce** quando "e as de baixo" está marcado.
  - As competências se somam (6.93.1).
- **Quem recebe:** quem tem **nível de acesso** (gestor ou auxiliar administrativo) na unidade, não qualquer lotado nela (escolha da DOMÍNIO).
- **Quem configura:** quem edita a estrutura daquela unidade (o administrador e o gestor da unidade de cima para baixo) (escolha da DOMÍNIO).
- **Alcance é sempre sobre militares:** de quem eu cuido dos dados, ou de que efetivo eu escalo. Gerir as coisas da própria unidade (as escalas da SB, a meta, as guarnições) continua vindo da linha.

### 4. O acesso final

```
pode(pessoa, assunto, militar ou unidade) =
     administrador
  ou nível de acesso numa unidade U que tem o assunto (cadastrado nela ou numa unidade abaixo dela)
     e o alvo está no alcance daquela competência para U
```

- O módulo aparece na tela inicial para quem tem o assunto em alguma unidade onde tem nível de acesso (mais o que é de todos: Minha ficha, Visualização, Consulta).
- As camadas de visão "todos" e "oficial" continuam como estão. A camada do quinto nível sai (item 7).

### 5. Carga do 2º GB

| Unidade | Assunto | Alcance |
|---|---|---|
| Seção de Pessoal | Pecúlio | 2º GB (fixo) |
| cada SB que escala efetivo de fora (no piloto, a 1ª SB, com alcance na DA) | Escalas | a unidade do efetivo |

A Divisão de Operações não precisa de cadastro: o poder das competências das SBs sobe para ela.
| SICT | Instrução | 2º GB (fixo) |

A PLANEJAMENTO confere com o usuário se as SBs precisam de Instrução na própria árvore (hoje "Registrar a instrução de hoje" é de quem tem nível de acesso).

## Escalas

- Quem administra as escalas de uma unidade: a linha (como hoje).
- **De que efetivo a escala tira gente:** do alcance da competência Escalas da unidade da escala. Para as SBs do 2º GB, o GB inteiro, em qualquer serviço, inclusive o ordinário (Saldo, expediente) e o JES (decisão 6).
- **"Escolher militar"** mostra primeiro os da árvore da unidade da escala, depois "do resto do GB" (o rótulo de cada um diz de onde é). A pré-escala do Pronto continua usando só os da própria árvore, porque segue as equipes da unidade (escolha da DOMÍNIO; a PLANEJAMENTO confirma).
- **Militar externo:** o vínculo externo fica só para quem está **fora** do alcance (outro GB). Quem está no alcance não é externo e entra no ordinário; a regra da 6.64 (o externo só entra em operações) continua para os externos de verdade.

## Pecúlio

- **A dona** (a unidade com o Pecúlio de alcance mais largo, a Seção de Pessoal) faz a fiscalização e o cuidado do todo: edita e confere o Pecúlio do GB inteiro.
- **A linha** (Divisão de Operações e SBs) cuida do Pecúlio da própria árvore.
- **A confirmar pela PLANEJAMENTO com o usuário** (proposta da DOMÍNIO, que o usuário não recusou): CPF, nascimento e endereço, criar militar, importar a planilha do Pecúlio e mover a lotação para fora da própria árvore ficam com a dona; o resto (identificação, contato, afastamentos, comportamento, dados da escala) com as duas.
- Substitui a regra "o Pecúlio é de quem tem nível de acesso numa unidade acima da lotação" (decisões de 22 e 23/11/2026): a dona passa a vir da competência, não da posição na árvore.

## O quinto nível sai

- O `gestor_lateral` ("Coordenador") deixa de existir: o nível, a camada de visão dele na borda de "Quem vê o quê" e o texto de `apps/web/src/lib/papeis.ts`.
- O que ele fazia (ver as unidades irmãs) passa a ser competência, se for preciso.
- **Quem tem o nível hoje:** a PLANEJAMENTO decide a conversão (proposta da DOMÍNIO: vira gestor na mesma unidade, que edita igual e perde só a visão das irmãs).

## Acoplamentos a eliminar

Varredura na `main` de 30/11/2026 (commit `c7fcab6`). A PLANEJAMENTO refaz a varredura ao planejar, porque a main anda.

| Onde | O que está preso | Destino |
|---|---|---|
| `apps/api/src/acesso.ts` (`Papel`, `CADASTRO`, `GESTAO`, `temNivelDeCima`, `temPapelAcima`, `exigirPapelDeCimaDasSecoes`, `siglaDaUnidadeDeCima`) | Lista fixa de níveis com `gestor_lateral`; dono do Pecúlio = "nível acima da lotação"; "seções" no nome | Sai o `gestor_lateral`; o dono do Pecúlio vem da competência; uma função de acesso só (linha + competência) |
| `apps/api/src/cadastros/militares.ts` (239, 323, 477), `cadastros/alterar-situacao.ts` (83), `importacao/peculio.ts` (211), `importacao/rotas.ts` (31, 49) | "Nível acima" decide o Pecúlio, a mudança de situação e a importação | Competência Pecúlio |
| `apps/api/src/escala/elegibilidade.ts:87`, `escala/pre-escala.ts` (41, 67, 95, 161, 235), `grade/grade.ts:65` | Efetivo = lotados **exatamente** na unidade da escala (`l.unidade_id = $1`) | Efetivo do alcance da competência Escalas (pré-escala do Pronto: a própria árvore) |
| `apps/api/src/efetivo/*`, `efetivo/meta.ts` | Escalas e metas por `unidade_id = X` | Conferir: gerir as coisas da unidade é da linha e pode ficar; trocar onde a árvore importa |
| `apps/web/src/lib/modulos.ts` e as telas `configuracoes-da-escala`, `instrucoes_.cronograma`, `instrucoes_.painel`, `oficiais` | Quem vê cada módulo decidido por `temPapel` e `ehGestorNaUnidade` no site | O `/api/eu` devolve os assuntos de cada unidade; o site lê de lá |
| `gestor_lateral` em `cadastros/estrutura.ts`, `usuarios/rotas.ts`, `visao/visao.ts`, `visao/rotas.ts`, `laboratorio/espelho.ts`, `web/api/eu.ts`, `QuemVeOQue.tsx`, `AcessoAoSistema.tsx`, `routes/_app/grade.tsx`, `contratos/usuarios.ts`, `contratos/visao.ts`, migrações 0031, 0032, 0035 | O quinto nível e a camada dele | Sai (migração nova; as antigas ficam) |
| Rótulo da lotação (`importacao/caminho-da-unidade.ts` `rotulosDoBanco`, `usuarios/rotas.ts:103` `mae_sigla`, `FichaDeConsulta.tsx`, `minha-ficha.tsx`, a placa) | Dois formatos, montados de jeitos diferentes | Uma função só, pelas marcas do tipo |
| `tipo_unidade` (migrações 0001, 0007, 0031, 0023) | Códigos `divisao`, `secao` no SQL e no gatilho das divisões | Conferir o que a 0035 deixou ativo; nenhuma regra nova lê o código do tipo, só as marcas |
| `vinculo_externo` em `cadastros/externos.ts`, `escala/elegibilidade.ts`, `visao/consulta.ts` | Externo = quem não está lotado na unidade | Externo = quem está fora do alcance |

Fora deste tema, mas da mesma família (para a PLANEJAMENTO registrar, sem fazer agora): serviços fixos reconhecidos pelo nome (migração 0020) e o `quadro.oficial` como camada de visão.

## Não objetivos

- O QOD com vagas, postos e encargos (caminho C): entra depois, dentro das unidades com competência.
- Acesso personalizado por militar (já registrado para a CONCEPÇÃO, 23/11/2026).
- Mockups: a DESIGN entra se o plano pedir telas novas (Estrutura com competências e marcas do tipo).

## Anti-objetivos

- **Regra presa a nome ou código de tipo.** Toda regra lê marca ou competência cadastrada.
- **Ver virar editar** (como nas camadas de visão).
- **Perder acesso de quem trabalha hoje:** a carga inicial das competências reproduz o que cada pessoa faz agora antes de qualquer corte.
- **A escala travar o escalante:** o efetivo maior aparece em grupo à parte, sem bloquear.

## O que fica para a PLANEJAMENTO

- Dividir em entregas e ordenar com o piloto de dezembro (o problema do Adm no Saldo da 1ª SB é o que mais pesa nele).
- Confirmar com o usuário os pontos marcados "a confirmar" e "escolha da DOMÍNIO".
- A carga inicial: separar o tipo "Seção" em Seção de Bombeiros e seção administrativa, criar as seções administrativas do QOD onde faltarem, e as competências do 2º GB.
- O lugar das telas (Estrutura) e se a DESIGN precisa de mockup.

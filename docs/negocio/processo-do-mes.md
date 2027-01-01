# Processo do mês — diagrama de atividades

Fonte: Diagrama de Atividades do claude.ai (v0.2, rascunho de 15/11/2026), colhido em 20/11/2026; a tabela de versões não veio (histórico no git). Quem cuida: DOCUMENTAÇÃO. As pontas soltas E1, E2 e E5 a E7 seguem em aberto (a E3, a E4 e a E8 foram respondidas); a seção 4 foi refeita para o sistema novo em 25/11/2026 e conferida em 31/12/2026.

## 1. Escopo

Este documento registra o **processo de montagem das escalas** do 2º GB (1ª SB), do disparo do formulário de voluntariado até o envio da escala executada às instâncias superiores. É o processo central: as saídas de outros processos viram entradas deste. Status: **rascunho v0.2**. O fluxo só tem o que o usuário informou; o que não foi confirmado está marcado como EM ABERTO.

- **Início:** dia 20 do mês anterior, quando é disparado o formulário de cadastro de voluntários para o mês seguinte.
- **Fim:** 5 dias após o fim do mês da escala.
- **Atores:**
  - **Militares:** preenchem o formulário de voluntariado e fazem as demandas de permuta.
  - **Escalante:** transcreve as respostas do formulário para a planilha de escala no formato esperado; monta, publica e mantém a escala.
  - **Chefe da SB:** confere e assina a escala após produzida; recebe as demandas de permuta e as aprova ou reprova.

## 2. Atividades por ator

Ordem conforme informada pelo usuário. Onde a ordem ou o responsável não foi confirmado, consta em "Observação" e na seção 5.

| # | Ator | Atividade | Observação |
|---|---|---|---|
| 1 | (dispara) | Dia 20: dispara o formulário de cadastro de voluntários para o próximo mês | Quem dispara: EM ABERTO (E1) |
| 2 | Militares | Preenchem o formulário de voluntariado | |
| 3 | Escalante | Verifica os serviços que precisam ser ativados no ordinário (meta de ativação) | |
| 4 | Escalante | Recebe a lista de voluntários e a transcreve para a planilha de escala, no formato esperado | Entrada: respostas do formulário |
| 5 | Escalante | Cadastra as cotas e as operações do mês | |
| 6 | Escalante | Verifica alterações no cadastro dos militares (adição, exclusão, afastamentos) | |
| 7 | Escalante | Verifica quais escalas precisarão ser produzidas | |
| 8 | Escalante | Faz a pré-escala (Pronto, Saldo, JES) | |
| 9 | Escalante | Cadastra as operações extraordinárias (diárias) | |
| 10 | Escalante | Adiciona as operações extraordinárias à primeira grade da escala | |
| 11 | Chefe da SB | Confere e assina a escala produzida | Em que ponto: EM ABERTO (E2) |
| 12 | Escalante | Publica a pré-escala | |
| 13 | Militares | Fazem demandas de permuta ao longo do mês | Momento: EM ABERTO (E3) |
| 14 | Chefe da SB | Recebe as demandas de permuta e as aprova ou reprova | |
| 15 | Escalante | Realoca, corrige, adiciona e altera alocações à medida que os dias passam | Repete ao longo do mês |
| 16 | Escalante | Ao fim do mês, envia às instâncias superiores a escala efetivamente executada | Prazo: até 5 dias após o fim do mês (só aviso). Quem envia: o chefe da SB, pelo SEI (E4, 18/12/2026) |

## 3. Diagrama

Raias por ator, na mesma ordem da tabela da seção 2. A seta tracejada indica ponto ainda EM ABERTO (seção 5).

```mermaid
flowchart TB
  INI(("Início: dia 20"))
  FIM(("Fim: até 5 dias após o fim do mês"))

  subgraph MIL["Militares"]
    M1["Preenchem o formulário de voluntariado"]
    M2["Fazem demandas de permuta"]
  end

  subgraph ESC["Escalante"]
    E1["Verifica serviços a ativar no ordinário - meta de ativação"]
    E2["Transcreve os voluntários para a planilha de escala"]
    E3["Cadastra cotas e operações do mês"]
    E4["Verifica alterações no cadastro dos militares"]
    E5["Verifica quais escalas produzir"]
    E6["Faz a pré-escala: Pronto, Saldo, JES"]
    E7["Cadastra operações extraordinárias - diárias"]
    E8["Adiciona as extraordinárias à primeira grade"]
    E9["Publica a pré-escala"]
    E10["Realoca, corrige e altera alocações ao longo do mês"]
    E11["Envia a escala executada às instâncias superiores"]
  end

  subgraph CHF["Chefe da SB"]
    C1["Confere e assina a escala"]
    C2{"Aprova a permuta?"}
  end

  INI --> M1
  M1 --> E1
  E1 --> E2
  E2 --> E3
  E3 --> E4
  E4 --> E5
  E5 --> E6
  E6 --> E7
  E7 --> E8
  E8 --> C1
  C1 --> E9
  E9 --> E10
  E9 -.-> M2
  M2 --> C2
  C2 -- "Sim" --> E10
  C2 -- "Não" --> M2
  E10 -- "a cada dia do mês" --> E10
  E10 --> E11
  E11 --> FIM
```

## 4. Onde cada atividade toca o sistema novo (31/12/2026)

Cruzamento com a `main` depois da 9.4.1. A escala de janeiro de 2027 foi feita toda no sistema. Não muda o fluxo da seção 2, que é o que o usuário contou: mostra o que o escalante já faz no sistema e o que ainda faz por fora. O andamento está no [roadmap](../superpowers/plans/2026-11-16-roadmap-migracao.md); as regras, no [catálogo](regras/LEIAME.md).

| # | Atividade | No sistema novo | Situação |
|---|---|---|---|
| 1 | Disparo do formulário | Deixa de existir: cada militar marca o próprio voluntariado quando quiser, de hoje até o fim do mês seguinte (RN-122); do dia 1º ao 10, a tela inicial lembra quem não marcou o mês seguinte. O serviço escalado ocupa o horário a partir da prévia (RN-146) | Feito (6.186) |
| 2 | Militares preenchem o voluntariado | Meu voluntariado, na área pessoal (RN-39) | Feito (7.2) |
| 3 | Meta de ativação | Meta padrão e meta do dia, no Efetivo por dia (RN-108) | Feito |
| 4 | Transcrição dos voluntários | Deixa de existir para quem marca; o escalante lança por quem não marcou, e a correção do que o militar marcou fica no registro (RN-123) | Feito |
| 5 | Cotas e operações do mês | Tela Cotas; a diária é o próprio serviço (RN-33 a RN-35, RN-83) | Feito |
| 6 | Alterações no cadastro dos militares | Pecúlio (a SP), Habilitações na ficha da escala (a seção) e afastamentos (RN-135, RN-136) | Feito |
| 7 | Quais escalas produzir | Cadastro de Escalas, com os serviços de cada uma (RN-100) | Feito |
| 8 | Pré-escala | Pronto nos turnos, já na guarnição e na função de quem tem função padrão, e expediente do ADM; o Saldo e o JES à mão (RN-13, RN-20, RN-22, RN-144) | Feito |
| 9–10 | Operações extraordinárias | Lançadas à mão na Escala do mês, com as cotas restantes à vista (RN-114) | Feito, à mão (a distribuição automática não entra; 18/12/2026) |
| 11 | Conferência e assinatura do Chefe | O gestor publica (RN-119). O PDF da escala do mês sai com a linha de quem assina, indicado no cadastro da escala (RS-01); a assinatura em si é fora do sistema | Em parte |
| 12 | Publicação | Estados da escala: prévia (unidade e as de baixo) e publicada (corporação) (RN-118) | Feito (7.3.1 a 7.5); o documento sai em PDF (6.161) |
| 13–14 | Permutas | O militar pede pela Minha escala ou oferece no mural; o gestor autoriza no sistema, e a Grade só muda depois disso. O gestor também registra pela Grade. O documento para o SEI sai pronto para colar (RN-86 a RN-88) | Feito (6.85, 6.140, 6.324 e 9.2) |
| 15 | Realocações ao longo do mês | Mudança numa escala publicada abre a retificação; o turno que já começou só o gestor altera, com justificativa e registro (RN-85, RN-119, RN-120) | Feito |
| 16 | Envio da escala executada | O botão "Remessar" trava a escala, guarda o número do SEI e gera o PDF "Escala executada", com a folha final de permutas e alterações; o chefe da SB junta o PDF ao processo no SEI (RN-177) | Funciona (6.273) |

## 5. EM ABERTO

Pontos que não podem ser afirmados sem confirmação do usuário:

- **E2 — Momento da assinatura do Chefe da SB:** no sistema novo, quem publica é o gestor (RN-119). Fica em aberto se a assinatura acompanha a publicação, a escala final ao fim do mês, ou as duas.
- **E3 — Permutas:** respondida no sistema novo (RN-87 e RN-88): o militar pede depois que a escala sai do rascunho; se o gestor recusa, a Grade não muda e ele pode pedir de novo; quem autoriza já aplica a troca, sem outro registro.
- **E4 — Envio às instâncias superiores:** respondido em 18/12/2026: a escala executada vai pelo SEI, e quem envia é o chefe da SB (RN-177).
- **E5 — Ordem dos passos 3 a 7:** as verificações e cadastros foram listados nesta ordem pelo usuário; confirmar se a ordem é obrigatória ou se algum passo pode ocorrer em paralelo.
- **E6 — Desvios e exceções:** o diagrama cobre só o fluxo principal (militar não preenche o formulário, escala reprovada na conferência, voluntariado insuficiente para a meta de ativação etc. não foram descritos).
- **E7 — Processos vizinhos:** o usuário indicou que outros processos alimentam este; quais são e o que entregam não foi levantado.
- **E8 — Quem aprova a permuta:** respondida pela RN-88: o gestor da unidade (na seção, o chefe) autoriza no sistema; recusada, a Grade não muda.

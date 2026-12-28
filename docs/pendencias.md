# Pendências conhecidas

Achadas nas revisões e nas validações, ainda sem entrega. Quem cuida: PLANEJAMENTO. Saíram do roadmap em 24/11/2026, para ele ficar só com o mapa das fases. Quando uma pendência vira entrega e é mesclada, sai daqui.

Nenhuma muda quem é escalado. As que já podem ser feitas viraram as entregas 6.15 a 6.18, e saem daqui quando cada uma for mesclada.

**Escala dos oficiais (P1.3)** (lista no PR #102): a tela não recarrega após um 409; o item "Oficiais" não olha o papel na unidade escolhida; o diálogo de troca e as células com pouca informação para o leitor de tela; pequenas diferenças do mockup.

**Contas e papéis (6.1):**
- corrida teórica na regra do último gestor e na criação simultânea do usuário.

**API e importação:**
- unicidade de nome só na aplicação ("ABT" e "Abt" ao mesmo tempo).
- tirar `guarnicao.ese_lancamento_id` e a tabela `guarnicao_funcao_ese`: desde a 6.268.1 o código não os lê nem grava (as marcas do ESE são dos blocos por unidade, `guarnicao_ese` e `guarnicao_ese_funcao`); ficam no banco para o código de antes funcionar durante o deploy, e saem numa limpeza futura (as fusões da 6.301 ainda os citam).

**Site:**
- fechar o diálogo de criação descarta o que foi digitado sem perguntar;
- criar ou renomear função sem pendência nem trava;
- regras repetidas no site (categorias de CNH, jornadas, expressão do mês).

**Revisão final da revisão 3:**
- a migração 0012 conta papéis encerrados e convites vencidos (só se corrige por SQL no banco real).

**Motor e contratos:**
- código repetido entre domínio e contratos (`mesVizinho`/`somarMeses`, `TurnoPadrao`, CNH) (refatoração, fora da conferência da 6.226).

**Conferências visuais, da sandbox** (4.3 a 4.5; o código e os testes de classes já existem, falta ver nos tamanhos de tela):
- a rolagem fixa da Grade (computador de 1440 px e celular de 390 px);
- as colunas finais da Grade com a largura fixa, e a largura da lista da vaga;
- o texto do Voluntariado num mês com muitas horas.

**Da entrega 4.7** (lista no PR #68): dado novo do servidor durante a edição só aparece quando o bloco fica limpo, e não avisa que mudou (decisão de comportamento).

**Da fase 5, entregas 2 e 3** (listas nos PRs #79 e #80):
- **pergunta aberta:** "a faixa do serviço fica mais grossa" (lote de 21/11, entrega 4) — qual elemento;
- quem abre a ficha só pela competência Escalas vê "Nome completo em falta" e não pode editar o campo;
- militar sem período, importado pelo Pecúlio, não ganha período no histórico funcional e, sem nenhuma das colunas do histórico funcional na planilha, nenhum aviso (`importacao/peculio.ts`).

**Da fase 5, entrega 4** (lista no PR #82):
- no toque, o horário do trecho (Efetivo por dia) fica aceso por baixo da janela que o mesmo toque abre (aceso no iPhone).

**Regras próprias por vaga** (pendentes desde a ordem de escala, 18/11/2026, sem fase): o chefe é o mais antigo da guarnição. O graduado de dia ficou feito na 6.163 e saiu na 6.312: hoje é uma vaga comum, que o escalante preenche (RN-144).

**Validação das entregas 3.3 e 4:** o selo "ativada" e a vaga vazia no Efetivo por dia (o "Falta…" saiu do texto): conferir o tom na tela, com o usuário.

// Os textos iniciais da ajuda (6.91): o que a tela mostra enquanto nenhuma unidade tiver escrito o seu. Ficam todos aqui, num lugar só, para o usuário rever.
// São um rascunho, escrito a partir de docs/negocio (glossário, processo do mês e regras) e de docs/decisoes.md; o da Grade geral segue as etapas do processo do mês, e a VALIDAÇÃO e o usuário
// conferem antes do piloto. Valem as listas ("1.", "2." ou "- " no começo da linha) e o **negrito** (6.309): linhas em branco separam parágrafos. HTML e o resto do Markdown (títulos, links, itálico) continuam proibidos: nada de sinais de menor ou maior.
import type { ChaveDeAjuda } from 'contratos';

const FIM = 'Este texto pode ser mudado em Configurações da escala.';

export const TEXTOS_INICIAIS: Record<ChaveDeAjuda, string> = {
  grade: `A Grade geral mostra todo o efetivo da unidade no mês, em equipes, com um dia por coluna. Clique num dia de um militar para ver como ele está e pôr ou tirar serviço.

Para produzir a escala do mês, uma ordem que funciona:
1. Os militares marcam o voluntariado em Meu voluntariado, de hoje até o fim do mês seguinte.
2. Confira a meta de ativação das guarnições, no Efetivo do dia.
3. Cadastre as cotas do mês, na tela Cotas.
4. Confira os militares e os afastamentos.
5. Em Escalas, veja quais escalas serão produzidas.
6. Na Escala do mês, gere a pré-escala (a equipe no Pronto e o ADM no expediente).
7. Lance à mão o Saldo, o JES e as diárias.
8. O gestor publica a escala.
9. Durante o mês, registre as permutas e corrija o que mudar.

Aqui você vê o resultado de tudo isso e pode escalar vários de uma vez, pelo botão "Em lote".

${FIM}`,

  'escala-do-mes': `A Escala do mês mostra uma escala dia a dia: cada dia tem turnos, e cada turno tem as vagas das guarnições.

- Escolha a escala e o mês no alto.
- "Gerar pré-escala" põe a equipe de cada dia no turno do Pronto e o ADM no expediente dos dias úteis. Quem já está escalado não é mexido, a não ser para a reserva das funções padrão assumir a vaga de um titular afastado.
- Clique numa vaga para escolher quem entra. A lista diz por que alguém não pode (afastamento, choque de horário, CNH, voluntariado ou cota).
- Arraste um militar de uma vaga para outra para dar função.
- "Remover" tira o militar da vaga, e o aviso tem "Desfazer".
- A escala passa por estados: rascunho, prévia e publicada. Só o gestor publica. Mudar uma escala já publicada abre a retificação, e o turno que já começou só o gestor altera, com justificativa.

${FIM}`,

  'efetivo-por-dia': `O Efetivo do dia mostra, para um dia, cada guarnição da meta com as funções ao longo do horário.

- O número no canto do cartão é a posição da guarnição na meta do dia. As setas mudam a ordem.
- "Desativar guarnição" tira a guarnição só deste dia. "Voltar ao padrão" devolve a meta padrão.
- A placa mostra o nome e a matrícula. Passe o mouse (ou toque) para ver o serviço e o horário do turno.
- A vaga tracejada pede alguém: clique nela para escalar. Para dar função, arraste a placa de um militar para outra vaga.
- Quem está escalado mas ainda sem função aparece à parte.
- Trocar o dia faz a tela mostrar a meta e o efetivo do novo dia.

${FIM}`,

  oficiais: `A Escala dos oficiais é a escala dos oficiais QOC e QOA, montada por rodada de cotas.

O mês acompanha o estado da escala, e a tela mostra em qual etapa você está:
1. Abrir o mês: o gestor marca quem participa e abre o mês, e as cotas se refazem sozinhas.
2. Escolhas: o JES é lançado à mão primeiro, e o resto sai pela rodada, como Saldo.
3. Publicada: ao publicar a escala, as cotas param de mudar e o saldo do mês é calculado. Daí em diante, trocar um nome é uma cobertura, e o registro guarda quem saiu e quem entrou. Corrigiu? Republique: o saldo é recalculado.
4. Mês encerrado: vem com a remessa da escala. Depois disso, o saldo só muda por ajuste no painel.

O escalante pode marcar os dias vermelhos (dias ruins): eles contam à parte no saldo, só no Saldo. A escala dos oficiais confere o choque de horário e a cota como as outras.

${FIM}`,

  voluntariado: `O Voluntariado mostra, por militar e dia, quando cada um se ofereceu para tirar JES e diárias no mês.

- Cada militar marca o próprio em Meu voluntariado, de hoje até o fim do mês seguinte. Dia que passou não muda.
- O horário de um serviço em que ele está escalado, a partir da prévia, não se marca. Se o serviço considera o voluntariado, a marca que havia fica travada enquanto o serviço existir.
- O escalante pode marcar pelo militar. O que outra pessoa muda fica nas Correções, embaixo do calendário.
- Para ser escalado num serviço do tipo PJES (JES, CPRH, Defensoria…), o militar precisa ter o atributo "voluntário PJES" no cadastro. Quem não marcou o horário aparece na lista com o motivo, e o escalante decide se combina direto com o militar.

${FIM}`,

  cotas: `A cota é quanto de um serviço (PJES ou diária) a unidade pode usar no mês.

1. Escolha o mês.
2. "Adicionar cota": serviço, quantidade e prioridade. A prioridade 1 é preenchida primeiro. A quantidade pode ser 0: a cota fica só com a sobra do mês anterior, se houver.
3. Escolha uma cota na lista para ver os dias dela. Toque num dia para reservar militares nele (e, se quiser, pôr um máximo) ou marque "Sem cota neste dia": o dia some da escala daquele serviço, e a caixa não marca se já há gente escalada. O que mudar só vale depois de "Salvar os dias".
4. "Copiar cotas de" (e o mês anterior) mostra antes o que vai entrar: dá para mudar a quantidade de cada cota e tirar as que não devem ir. "Copiar dias de" (e o mês anterior), dentro de uma cota, traz as reservas e os dias sem cota dela.

A régua de cada cota mostra quantos já foram escalados. Com a cota esgotada, a escala não deixa pôr mais ninguém naquele serviço: o caminho é aumentar a cota aqui. Serviço de PJES ou diária sem cota no mês vale cota zero.

${FIM}`,

  militares: `Os Militares mostram quem é da unidade, com busca por nome ou matrícula e filtros de equipe e jornada.

- Clique num militar para abrir a ficha da escala.
- A seção edita as Habilitações (o quadro de motoristas e a CNH) e os afastamentos. O resto da ficha vem do Pecúlio, e aqui só se vê.
- Ao lançar um afastamento, a ficha mostra os serviços daqueles dias, e você escolhe manter ou remover.
- O atributo "voluntário PJES" também vem do cadastro. Sem ele, o militar não é escalado em nenhum serviço do tipo PJES.
- Na aba "De outras unidades", quem escala traz militares de outras unidades para a escala e tira. Eles aparecem na Grade, em "Externos".

Quem sai da unidade ou muda de equipe deixa de aparecer nas escalas a partir do dia da mudança.

${FIM}`,

  turnos: `Em Turnos ficam os serviços e os turnos de cada um.

- Serviço é de onde vem a hora: Pronto, Saldo, JES, Expediente, diárias e outros que a unidade cadastrar. Cada um tem um tipo (ordinário, PJES ou diária) e uma cor.
- Cada serviço tem turnos (A, B e C), com início e fim. O turno que passa da meia-noite termina no dia seguinte e conta no dia em que começa; no dia seguinte ele aparece como continuação.
- PJES e diária usam cota; o ordinário (como o Pronto) não usa. O voluntariado vale no serviço com a opção "Considera o voluntariado" ligada, na ficha dele.
- O Saldo pode tirar o militar do ADM do expediente.
- O serviço que cumpre um papel na unidade (o do rodízio das equipes, o Administrativo e o Operacional) não pode ser desativado e precisa ser do tipo Ordinário. O nome de qualquer serviço pode mudar.

Um serviço só entra na escala depois de ligado a ela, em Escalas.

${FIM}`,

  escalas: `Uma escala junta os serviços que têm a mesma demanda de pessoas, como o ordinário.

- Crie a escala e escolha os serviços dela.
- Em cada mês, ligue as guarnições às faixas de horário da escala. É isso que cria as vagas da Escala do mês.
- "Ordem de escalação" é a sequência das vagas da escala. Por ora fica guardada, para a montagem automática.
- A escala ativa aparece na Escala do mês. Desative a que não for mais usada.
- A escala dos oficiais (rodada de cotas) também é cadastrada aqui, mas é montada na Escala dos oficiais.

${FIM}`,

  feriados: `Aqui ficam os feriados da unidade, que valem também para as unidades de baixo.

- "Novo feriado": a data e o nome. A opção "Cai no mesmo dia todo ano" marca o feriado fixo.
- "Copiar feriados fixos" leva os fixos de um ano para o outro.
- O feriado aparece marcado nas telas de escala. O expediente do ADM não cai em fim de semana nem em feriado da unidade.

Confira o ano inteiro antes de gerar a pré-escala dos meses.

${FIM}`,

  'configuracoes-da-escala': `As Configurações da escala valem para a unidade de trabalho e para as de baixo.

- Regras do processo: os valores em vigor, com vigência por mês. Uma mudança vale a partir do mês escolhido, e os meses anteriores ficam como estavam. A unidade mais próxima vence.
- Equipes: as equipes do Pronto e do ADM que a unidade usa, e o tamanho do ciclo do Pronto.
- Voluntariado: quais escalas entram nos blocos do dia (a flexibilidade em horas fica nas Regras do processo).
- Meta de ativação: as guarnições que o dia precisa ter, na ordem.
- Ajuda: os textos do botão "?" das telas.

Só o gestor (ou quem está acima) muda; o escalante vê.

${FIM}`,

  permutas: `A permuta é a troca de dois serviços entre dois militares, sempre no mesmo mês. Por padrão trocam serviços iguais e de mesma duração; as Regras do processo podem liberar outros casos.

1. Ligue o modo Permutas, na Grade geral.
2. "Registrar permuta": clique no serviço que sai e, depois, no do colega. Escreva o motivo.
3. O gestor registra e autoriza, ou só registra. O escalante registra e envia ao gestor. A Grade só muda depois de autorizada.
4. O militar também pode pedir pela Minha escala e acompanhar em Minhas permutas.
5. No painel da permuta, "Documento para o SEI" abre o formulário pronto: copie e cole no SEI.

O gestor pode desfazer: os dois serviços voltam aos donos. Para desligar o modo, clique em "Permutas" de novo.

${FIM}`,

  lote: `O lote escala ou tira vários militares seguidos, sem abrir o painel de cada dia.

1. Ligue "Em lote", ao lado de "Permutas".
2. Na faixa, escolha Escalar ou Remover, o serviço e o turno. No Escalar, escolha também a vaga: sem função, "escolher a cada clique" ou uma função de guarnição, em que cada clique já grava.
3. Clique nas células livres. Cada clique grava na hora. Com uma vaga (ou "escolher a cada clique"), quem já está no turno sem função é movido para ela.
4. A célula hachurada está travada: o motivo aparece ao passar o mouse (no celular, na faixa). A de contorno vinho foi feita neste lote.
5. "Desfazer" abre o histórico, onde dá para desfazer um clique ou tudo. "Concluir" fecha o lote e conta o que foi feito.

No Escalar, "Ignorar voluntariado" destrava só quem não marcou o horário: os outros motivos continuam travando.

No Remover, o serviço começa em "Todos": clique no quadradinho do serviço que sai (com um só na célula, clicar em qualquer parte dela o tira). Escolhendo um serviço e um turno, só os quadradinhos dele acendem.

${FIM}`,

  'pre-escala': `A pré-escala põe a equipe de cada dia no turno do Pronto e o ADM no expediente dos dias úteis. Quem tem função padrão (botão "Funções padrão", na Escala do mês) já entra na guarnição e na função dele; quem não tem entra no turno sem função, e depois cada um é movido para uma vaga, à mão.

1. Na Escala do mês, clique em "Gerar pré-escala".
2. Confira a equipe do dia 1. O sistema sugere a do mês anterior, e dá para trocar.
3. Veja o resumo do que entra e clique em "Gravar pré-escala".

Gerar de novo só completa lacunas: ninguém é tirado, e quem foi removido não volta. Para fechar a janela sem gravar, use "Cancelar".

${FIM}`,

  quiz: `No Quiz da instrução, quem conduz libera uma pergunta por vez e cada militar responde no próprio celular. Entra na sala quem está de serviço no horário da instrução.

Como funcionam os pontos:
- O acerto vale de 500 a 1000: quanto mais rápido, mais pontos.
- Errar ou não responder vale 0.
- A cada 3 acertos seguidos, mais 200.

Quem montou o baralho, ou já conduziu uma sala dele ou de uma cópia dele, não compete nele. Pode conduzir a sessão.

${FIM}`,

  ocorrencias: `As ocorrências do serviço, ao vivo. O dia de serviço vai das 8h às 8h.

- Despacha quem está escalado como despachante, quem o gestor habilitou e quem, de serviço, apertar "Assumir o despacho".
- Para registrar, bastam a natureza e a cidade. O resto entra depois.
- Empenhe a guarnição pelo detalhe da ocorrência. A que está voltando pode ser desviada.
- Os horários são de quem despacha e do chefe da guarnição. O toque grava a hora de agora; dá para desfazer e ajustar.
- A guarnição só volta a Disponível com "Chegou no zero".
- Um andamento não se edita: o erro se corrige com outro.
- Na Atendida, a natureza, o grupo e o subgrupo são obrigatórios. A Anulada não conta no Mapa.

${FIM}`,
};

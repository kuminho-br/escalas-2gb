// Os dados da tela do ESE refeita (ese.js): os seis primeiros blocos que o script do cenário lança (o dia 1º, nos dois turnos), na ordem em que ele lança, com os militares inventados da carga de exemplo.
// Saíram da própria exportação do cenário (as linhas de `GET /api/ese/exportacoes/:id`). Mudou o cenário (api/semente-ese.ts), estes dados têm de ser tirados de novo.
(function () {
  var M = function (matricula, posto, nome, completo, funcao, categoria) { return { matricula: matricula, posto: posto, nome: nome, completo: completo, funcao: funcao, categoria: categoria || 'PRONTO' }; };
  var T1 = '1º TURNO - 08:00 às 20:00', T2 = '2º TURNO - 20:00 às 08:00';
  var aph = function () { return [M('1000222', 'SD', 'VIEIRA', 'ELISA VIEIRA DA SILVA', 'CHEFE DE GRUPO'), M('1000233', 'SD', 'XAVIER', 'FÁBIO XAVIER DA SILVA', 'MOTORISTA'), M('1000244', 'SD', 'ZANETTI', 'ANA ZANETTI DA SILVA', 'SOCORRISTA')]; };
  var incendio = function () { return [M('1000188', '2º SGT', 'RAMALHO', 'BRUNO RAMALHO DA SILVA', 'CHEFE DE GRUPO'), M('1000211', '3º SGT', 'URBANO', 'ELISA URBANO DA SILVA', 'COMBATENTE - AUXILIAR DE LINHA'), M('1000200', '3º SGT', 'TELES', 'DIEGO TELES DA SILVA', 'COMBATENTE - CHEFE DE LINHA'), M('1000199', '3º SGT', 'SAMPAIO', 'CARLA SAMPAIO DA SILVA', 'MOTORISTA')]; };
  var salvamento = function (jes) { return [M('1000255', 'SD', 'ARAGAO', 'BRUNO ARAGAO DA SILVA', 'CHEFE DE GRUPO'), jes]; };
  var bloco = function (turno, grupo, lancamento, militares) { return { dia: '01/01/2027', turno: turno, grupo: grupo, lancamento: lancamento, militares: militares }; };
  var doTurno = function (turno, jes) {
    return [bloco(turno, 'ATENDIMENTO PRÉ-HOSPITALAR', 'UNIDADE TÁTICA DE ATENDIMENTO PRÉ-HOSPITALAR', aph()), bloco(turno, 'INCÊNDIO', 'UNIDADE TÁTICA DE INCÊNDIO', incendio()), bloco(turno, 'SALVAMENTO', 'UNIDADE TÁTICA DE SALVAMENTO', salvamento(jes))];
  };
  window.ESE_DADOS = {
    usuario: '2º SGT FONSECA', ome: '2º GB - 2º GRUPAMENTO DE BOMBEIROS', omeCurta: '2º GB', pontoBase: '1ªSB / CARUARU', escala: 'Ordinário',
    // o script diz a hora como o sistema a manda (no formato do computador)
    geradoEm: '2026-12-29T00:40:12.000Z',
    // a frase que a janela do sistema ensina para o Firefox; no Chrome, "permitir colar"
    frase: 'allow pasting',
    total: { blocos: 186, militares: 558 },
    ultimo: '31/01, 2º TURNO - 20:00 às 08:00, SALVAMENTO › UNIDADE TÁTICA DE SALVAMENTO', ultimoMilitares: 2,
    blocos: doTurno(T1, M('1000011', 'ST', 'ANDRADE', 'CARLA ANDRADE DA SILVA', 'MOTORISTA', 'PJES')).concat(doTurno(T2, M('1000022', 'ST', 'BARRETO', 'DIEGO BARRETO DA SILVA', 'MOTORISTA', 'PJES')))
  };
})();

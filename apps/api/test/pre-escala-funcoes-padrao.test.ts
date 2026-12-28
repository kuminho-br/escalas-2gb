import { somarMeses } from 'contratos';
import { diasDoMes } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { gravarMetaDoDia } from '../src/efetivo/meta.ts';
import { planejarPreEscala, textoDosDias } from '../src/escala/pre-escala.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir, situacaoDoMilitar } from './banco-teste.ts';

// 6.182, Tarefa 2: a pré-escala põe cada militar na guarnição e na função padrão dos turnos A e B. Cenário fictício (D7): o da Tarefa 1 (a seção com o ciclo de 4 equipes, a Alfa no dia 1 e daí a cada 4 dias; a GD
// com a função do adjunto de dia; a ABT; a SALV só na faixa A) e a PRAIA (Vigia 1–1) nas duas faixas. Alfa: CB LIMA (o mais antigo), SD ROCHA (CNH B) e SD DIAS. Bravo: CB SOUZA.
let api: ApiDeTeste;
let escala: string;
let pronto: string;
let turnoA: string;
let turnoB: string;
let gd: string;
let abt: string;
let salv: string;
let praia: string;
let graduado: string;
let combatente: string;
let motorista: string;
let vigia: string;
const equipe: Record<string, string> = {};
const militar: Record<string, string> = {};
const atual = hojeRecife().slice(0, 7);
const mes = somarMeses(atual, 1);
const dia = (m: string, n: number) => `${m}-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const A = { inicio: '08:00', fim: '20:00' };
const B = { inicio: '20:00', fim: '08:00' };
const diasDaAlfa = diasDoMes(mes).filter((_, i) => i % 4 === 0);
// a Bravo trabalha nos dias seguintes: o SOUZA, sem padrão em nenhum teste, entra sem função nos dois turnos desses dias
const diasDaBravo = diasDoMes(mes).filter((_, i) => i % 4 === 1);

let seq = 0;
async function criarMilitar(nome: string, o: { posto: string; equipe: string; antiguidade: number; cnh?: string[] }) {
  seq++;
  const posto = (await api.banco.query<{ id: string }>('select id from posto_grad where sigla = $1', [o.posto])).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', {
    matricula: `10${String(7400 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, motorista: (o.cnh ?? []).length > 0, cnh: o.cnh ?? [], voluntario_pjes: false, antiguidade: o.antiguidade, de_teste: true,
  });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, equipe_id: equipe[o.equipe], jornada: 'pronto', desde: `${atual}-01`, situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
const nomeDe = (id: string) => Object.entries(militar).find(([, v]) => v === id)![0];
/** Cada padrão: nome, guarnição e função principais e, se houver, os acúmulos (guarnição e função) e a reserva (nome). */
const gravar = async (padroes: [string, string, string, [string, string][]?, string?][], m = mes) => {
  const r = await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/mes/${m}/funcoes-padrao`, { padroes: padroes.map(([n, g, f, acumulos = [], reserva]) => ({ militarId: militar[n]!, guarnicaoId: g, funcaoId: f, acumulos: acumulos.map(([ag, af]) => ({ guarnicaoId: ag, funcaoId: af })), reservaId: reserva ? militar[reserva]! : null })) });
  expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
};
const limpar = async () => {
  await api.banco.query('delete from funcao_padrao where escala_id = $1', [escala]);
  await api.banco.query('delete from funcao_padrao_mes where escala_id = $1', [escala]);
};
const planejar = (m = mes) => planejarPreEscala(api.banco, escala, m, equipe.Alfa!, api.ids.secao);
const guarnicaoDe = (id: string | null) => (id === gd ? 'GD' : id === abt ? 'ABT' : id === salv ? 'SALV' : id === praia ? 'PRAIA' : id === null ? null : '?');
const funcaoDe = (id: string | null) => (id === graduado ? 'graduado' : id === combatente ? 'combatente' : id === motorista ? 'motorista' : id === vigia ? 'vigia' : id === null ? null : '?');
/** Quem a pré-escala pôs no dia e turno, por nome, com a guarnição e a função. */
const no = (novas: { militarId: string; data: string; turnoId: string; guarnicaoId: string | null; funcaoId: string | null }[], d: string, turnoId: string) =>
  novas.filter((x) => x.data === d && x.turnoId === turnoId).map((x) => [nomeDe(x.militarId), guarnicaoDe(x.guarnicaoId), funcaoDe(x.funcaoId)]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
async function comAfastamento(nome: string, inicio: string, fim: string, tipo: string, teste: () => Promise<void>) {
  const tipoId = (await api.banco.query<{ id: string }>('select id from tipo_afastamento where nome = $1', [tipo])).rows[0]!.id;
  const af = await inserir(api.banco, 'afastamento', { militar_id: militar[nome], tipo_afastamento_id: tipoId, inicio, fim });
  try {
    await teste();
  } finally {
    await api.banco.query('delete from afastamento where id = $1', [af]);
  }
}

beforeAll(async () => {
  api = await montarApi();
  for (const nome of ['Alfa', 'Bravo', 'Charlie', 'Delta']) equipe[nome] = await equipePadrao(api.banco, nome);
  graduado = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Graduado de dia' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  vigia = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Vigia' });
  pronto = ((await (await api.pedir('escalante', 'POST', `${secao()}/servicos`, { nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()) as { id: string }).id;
  turnoA = (await (await api.pedir('escalante', 'POST', `/api/servicos/${pronto}/turnos`, { letra: 'A', ...A })).json()).turnos[0].id;
  turnoB = (await (await api.pedir('escalante', 'POST', `/api/servicos/${pronto}/turnos`, { letra: 'B', ...B })).json()).turnos.find((t: { letra: string }) => t.letra === 'B').id;
  const guarnicao = async (nome: string, prioridade: number, composicao: unknown[]) =>
    (await (await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, { nome, vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade, ativa: true, composicao } })).json()).id as string;
  gd = await guarnicao('GD', 1, [{ funcaoId: graduado, minimo: 1, maximo: 1, cnhExigida: null }]);
  abt = await guarnicao('ABT', 2, [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: 'D' }, { funcaoId: combatente, minimo: 2, maximo: 3, cnhExigida: null }]);
  salv = await guarnicao('SALV', 3, [{ funcaoId: combatente, minimo: 1, maximo: 2, cnhExigida: null }]);
  praia = await guarnicao('PRAIA', 4, [{ funcaoId: vigia, minimo: 1, maximo: 1, cnhExigida: null }]);
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [pronto] })).status).toBe(200);
  const vinculos = [{ guarnicaoId: gd, ...A }, { guarnicaoId: gd, ...B }, { guarnicaoId: abt, ...A }, { guarnicaoId: abt, ...B }, { guarnicaoId: salv, ...A }, { guarnicaoId: praia, ...A }, { guarnicaoId: praia, ...B }];
  for (const m of [atual, mes]) expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/${m}`, { itens: vinculos })).status).toBe(200);
  await criarMilitar('LIMA', { posto: 'CB', equipe: 'Alfa', antiguidade: 9 });
  await criarMilitar('ROCHA', { posto: 'SD', equipe: 'Alfa', antiguidade: 1, cnh: ['B'] });
  await criarMilitar('DIAS', { posto: 'SD', equipe: 'Alfa', antiguidade: 2 });
  await criarMilitar('SOUZA', { posto: 'CB', equipe: 'Bravo', antiguidade: 8 });
}, 120000);
afterAll(async () => {
  await api.fechar();
});

describe('a pré-escala com as funções padrão (6.182)', () => {
  it('cada militar da equipe do dia entra na guarnição e na função padrão nos turnos A e B', async () => {
    await gravar([['LIMA', gd, graduado], ['ROCHA', abt, combatente], ['DIAS', abt, combatente]]);
    try {
      const { novas, previa } = await planejar();
      for (const d of diasDaAlfa) {
        for (const t of [turnoA, turnoB]) expect(no(novas, d, t), `${d} ${t}`).toEqual([['DIAS', 'ABT', 'combatente'], ['LIMA', 'GD', 'graduado'], ['ROCHA', 'ABT', 'combatente']]);
      }
      expect(previa).toMatchObject({ naFuncaoPadrao: diasDaAlfa.length * 6, semFuncao: { total: diasDaBravo.length * 2, semPadrao: diasDaBravo.length * 2 }, naoCouberam: [] });
      expect('adjuntoTrocado' in previa).toBe(false);
    } finally {
      await limpar();
    }
  });

  it('a guarnição sem o turno B: sem função só no B, com o aviso sem_o_turno', async () => {
    await gravar([['ROCHA', salv, combatente]]);
    try {
      const { novas, previa } = await planejar();
      const d = diasDaAlfa[1]!;
      expect(no(novas, d, turnoA).find((x) => x[0] === 'ROCHA')).toEqual(['ROCHA', 'SALV', 'combatente']);
      expect(no(novas, d, turnoB).find((x) => x[0] === 'ROCHA')).toEqual(['ROCHA', null, null]);
      expect(previa.naoCouberam).toEqual([{ motivo: 'sem_o_turno', texto: expect.stringContaining('SALV não tem o turno B.'), servicos: diasDaAlfa.length }]);
    } finally {
      await limpar();
    }
  });

  it('a guarnição inativa no dia pela meta: sem função nesse dia, com o aviso inativa_no_dia', async () => {
    await gravar([['ROCHA', abt, combatente], ['DIAS', abt, combatente]]);
    const d = diasDaAlfa[1]!;
    await gravarMetaDoDia(api.banco, api.ids.secao, d, [gd]);
    try {
      const { novas, previa } = await planejar();
      for (const t of [turnoA, turnoB]) expect(no(novas, d, t).filter((x) => x[0] !== 'LIMA')).toEqual([['DIAS', null, null], ['ROCHA', null, null]]);
      // os outros dias, sem meta própria, não têm restrição
      expect(no(novas, diasDaAlfa[2]!, turnoA).find((x) => x[0] === 'ROCHA')).toEqual(['ROCHA', 'ABT', 'combatente']);
      expect(previa.naoCouberam).toEqual([{ motivo: 'inativa_no_dia', texto: `ABT está inativo no dia ${Number(d.slice(8))}. SD ROCHA e SD DIAS entram sem função nesse dia.`, servicos: 4 }]);
    } finally {
      await api.banco.query('delete from meta_dia where unidade_id = $1', [api.ids.secao]);
      await limpar();
    }
  });

  it('a vaga cheia conta o que a pré-escala acabou de pôr: o mais antigo fica com ela e o mais moderno, sem função (Review Focus 2)', async () => {
    await gravar([['ROCHA', praia, vigia], ['DIAS', praia, vigia]]);
    try {
      const { novas, previa } = await planejar();
      for (const d of diasDaAlfa) {
        for (const t of [turnoA, turnoB]) expect(no(novas, d, t).filter((x) => x[0] !== 'LIMA'), `${d} ${t}`).toEqual([['DIAS', null, null], ['ROCHA', 'PRAIA', 'vigia']]);
      }
      // um item só para os dois turnos (os mesmos dias, o mesmo ocupante e o mesmo que fica sem função)
      expect(previa.naoCouberam).toEqual([{ motivo: 'vaga_ocupada', texto: `Vaga já ocupada. ${textoDosDias(diasDaAlfa.map((x) => Number(x.slice(8))))}, turnos A e B: Vigia da PRAIA já tem o SD ROCHA, posto pela pré-escala. SD DIAS entra sem função.`, servicos: diasDaAlfa.length * 2 }]);
      expect(previa.semFuncao.semPadrao).toBeGreaterThan(0);
    } finally {
      await limpar();
    }
  });

  it('a vaga já ocupada à mão: sem função nesse dia e turno, com o aviso vaga_ocupada; o outro turno entra', async () => {
    await gravar([['LIMA', praia, vigia]]);
    const d = diasDaAlfa[1]!;
    // o ocupante à mão é da Alfa (uma alocação de quem é de outra equipe num dia da Alfa mudaria a equipe do dia 1 que o Pronto já gravado implica)
    const manual = await inserir(api.banco, 'alocacao', { militar_id: militar.DIAS, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: d, guarnicao_id: praia, funcao_id: vigia, origem: 'manual' });
    try {
      const { novas, previa } = await planejar();
      expect(no(novas, d, turnoA).find((x) => x[0] === 'LIMA')).toEqual(['LIMA', null, null]);
      expect(no(novas, d, turnoB).find((x) => x[0] === 'LIMA')).toEqual(['LIMA', 'PRAIA', 'vigia']);
      expect(previa.naoCouberam.map((x) => [x.motivo, x.servicos])).toEqual([['vaga_ocupada', 1]]);
    } finally {
      await api.banco.query('delete from alocacao where id = $1', [manual]);
      await limpar();
    }
  });

  it('a função que não aceita ninguém (máximo 0) não diz "já tem a vaga ocupada": repete a frase do painel do dia (6.191)', async () => {
    const reserva = (await (await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, { nome: 'RESERVA', vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: 5, ativa: true, composicao: [{ funcaoId: vigia, minimo: 0, maximo: 0, cnhExigida: null }] } })).json()).id as string;
    const todos = [{ guarnicaoId: gd, ...A }, { guarnicaoId: gd, ...B }, { guarnicaoId: abt, ...A }, { guarnicaoId: abt, ...B }, { guarnicaoId: salv, ...A }, { guarnicaoId: praia, ...A }, { guarnicaoId: praia, ...B }];
    const vincular = async (itens: unknown[]) => {
      for (const m of [atual, mes]) expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/${m}`, { itens })).status).toBe(200);
    };
    await vincular([...todos, { guarnicaoId: reserva, ...A }, { guarnicaoId: reserva, ...B }]);
    await gravar([['LIMA', reserva, vigia]]);
    try {
      const { previa } = await planejar();
      const dias = textoDosDias(diasDaAlfa.map((x) => Number(x.slice(8))));
      expect(previa.naoCouberam).toEqual([{ motivo: 'vaga_ocupada', texto: `Função completa. ${dias}, turnos A e B: a função Vigia da RESERVA já está completa. CB LIMA entra sem função.`, servicos: diasDaAlfa.length * 2 }]);
    } finally {
      await limpar();
      await vincular(todos);
    }
  });

  it('vaga já ocupada traz o dia, o turno e quem ocupa', async () => {
    await gravar([['LIMA', praia, vigia]]);
    const d = diasDaAlfa[1]!;
    const manual = await inserir(api.banco, 'alocacao', { militar_id: militar.DIAS, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: d, guarnicao_id: praia, funcao_id: vigia, origem: 'manual' });
    try {
      const { previa } = await planejar();
      expect(previa.naoCouberam).toEqual([{ motivo: 'vaga_ocupada', texto: `Vaga já ocupada. Dia ${Number(d.slice(8))}, turno A: Vigia da PRAIA já tem o SD DIAS, posto à mão. CB LIMA entra sem função.`, servicos: 1 }]);
    } finally {
      await api.banco.query('delete from alocacao where id = $1', [manual]);
      await limpar();
    }
  });

  it('o quadro âmbar não traz motivo com zero: o que já estava sem função e continua sem caber não entra de novo na prévia', async () => {
    // o ROCHA (CNH B) com padrão que pede CNH D, e todos da Alfa e da Bravo já postos pela pré-escala sem função: nada novo entra, e o motivo da CNH seria "(0 serviços)"
    await gravar([['ROCHA', abt, motorista]]);
    const ids: string[] = [];
    for (const d of [...diasDaAlfa, ...diasDaBravo]) {
      for (const t of [turnoA, turnoB]) for (const nome of ['LIMA', 'ROCHA', 'DIAS', 'SOUZA']) {
        if ((diasDaAlfa.includes(d) && nome === 'SOUZA') || (diasDaBravo.includes(d) && nome !== 'SOUZA')) continue;
        ids.push(await inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, servico_id: pronto, turno_id: t, data: d, origem: 'pre_escala' }));
      }
    }
    try {
      const { previa, novas } = await planejar();
      expect(novas.filter((x) => x.turnoId === turnoA || x.turnoId === turnoB)).toEqual([]);
      expect(previa.naoCouberam).toEqual([]);
    } finally {
      await api.banco.query('delete from alocacao where id = any($1::uuid[])', [ids]);
      await limpar();
    }
  });

  it('o titular afastado da vaga do graduado de dia não é substituído sozinho: ninguém vai para a vaga dele (6.312)', async () => {
    await gravar([['LIMA', gd, graduado], ['ROCHA', abt, combatente]]);
    const quatro = diasDaAlfa.slice(0, 4);
    await comAfastamento('LIMA', dia(mes, 1), quatro[3]!, 'Férias', async () => {
      try {
        const { novas, previa } = await planejar();
        for (const d of quatro) {
          for (const t of [turnoA, turnoB]) expect(no(novas, d, t), `${d} ${t}`).toEqual([['DIAS', null, null], ['ROCHA', 'ABT', 'combatente']]);
        }
        expect('adjuntoTrocado' in previa).toBe(false);
        expect(novas.some((x) => x.guarnicaoId === gd && quatro.includes(x.data))).toBe(false);
      } finally {
        await limpar();
      }
    });
  });

  it('o texto dos dias junta só os dias seguidos: "Dia 9", "Dias 18 a 22", "Dias 3, 5 e 7" e "Dias 3 a 5 e 9"', () => {
    expect(textoDosDias([9])).toBe('Dia 9');
    expect(textoDosDias([18, 19, 20, 21, 22])).toBe('Dias 18 a 22');
    expect(textoDosDias([3, 5, 7])).toBe('Dias 3, 5 e 7');
    expect(textoDosDias([3, 4, 5, 9])).toBe('Dias 3 a 5 e 9');
    // dois dias seguidos não são um intervalo (6.191)
    expect(textoDosDias([18, 19])).toBe('Dias 18 e 19');
    expect(textoDosDias([18, 19, 21])).toBe('Dias 18, 19 e 21');
    expect(textoDosDias([7, 3, 5])).toBe('Dias 3, 5 e 7');
  });

  it('a função de graduado de dia ocupada à mão em outra guarnição não fecha a vaga da GD: ela é uma vaga como as outras (6.312)', async () => {
    await gravar([['LIMA', gd, graduado]]);
    const d = diasDaAlfa[1]!;
    // a mesma função numa segunda guarnição da unidade, com o ocupante à mão: cada guarnição tem a sua vaga
    const gd2 = ((await (await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, { nome: 'GD2', vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: 9, ativa: true, composicao: [{ funcaoId: graduado, minimo: 1, maximo: 1, cnhExigida: null }] } })).json()) as { id: string }).id;
    const manual = await inserir(api.banco, 'alocacao', { militar_id: militar.DIAS, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: d, guarnicao_id: gd2, funcao_id: graduado, origem: 'manual' });
    try {
      const { novas, previa } = await planejar();
      expect(no(novas, d, turnoA).find((x) => x[0] === 'LIMA')).toEqual(['LIMA', 'GD', 'graduado']);
      expect(no(novas, d, turnoB).find((x) => x[0] === 'LIMA')).toEqual(['LIMA', 'GD', 'graduado']);
      expect(previa.naoCouberam).toEqual([]);
    } finally {
      await api.banco.query('delete from alocacao where id = $1', [manual]);
      await limpar();
    }
  });

  it('sem a CNH: sem função, com o aviso cnh (Review Focus 4)', async () => {
    await gravar([['ROCHA', abt, motorista]]);
    try {
      const { novas, previa } = await planejar();
      expect(no(novas, diasDaAlfa[0]!, turnoA).find((x) => x[0] === 'ROCHA')).toEqual(['ROCHA', null, null]);
      expect(previa.naoCouberam).toEqual([{ motivo: 'cnh', texto: 'Sem a CNH. SD ROCHA está como Motorista do ABT, que pede CNH D, e no cadastro tem B.', servicos: diasDaAlfa.length * 2 }]);
    } finally {
      await limpar();
    }
  });

  it('o padrão que já não cabe (a guarnição saiu da escala) não quebra a pré-escala: entra sem função, com aviso', async () => {
    const fora = await inserir(api.banco, 'guarnicao', { unidade_id: api.ids.secao, nome: 'Tirada da escala' });
    await api.banco.query('insert into funcao_padrao (escala_id, unidade_id, mes, militar_id, guarnicao_id, funcao_id) values ($1, $2, $3::date, $4, $5, $6)', [escala, api.ids.secao, `${mes}-01`, militar.ROCHA, fora, combatente]);
    await api.banco.query('insert into funcao_padrao_mes (escala_id, unidade_id, mes) values ($1, $2, $3::date)', [escala, api.ids.secao, `${mes}-01`]);
    try {
      const { novas, previa } = await planejar();
      expect(no(novas, diasDaAlfa[0]!, turnoA).find((x) => x[0] === 'ROCHA')).toEqual(['ROCHA', null, null]);
      expect(previa.naoCouberam.map((x) => [x.motivo, x.servicos])).toEqual([['sem_o_turno', diasDaAlfa.length * 2]]);
      expect(previa.naoCouberam[0]!.texto).toContain('Tirada da escala');
    } finally {
      await limpar();
    }
  });

  it('o titular da vaga do graduado de dia afastado nos dias 5 a 9: a vaga fica vazia nesses dias, e ninguém assume sozinho', async () => {
    await gravar([['LIMA', gd, graduado], ['ROCHA', abt, combatente]]);
    await comAfastamento('LIMA', dia(mes, 5), dia(mes, 9), 'Férias', async () => {
      try {
        const { novas, previa } = await planejar();
        for (const d of [dia(mes, 5), dia(mes, 9)]) {
          for (const t of [turnoA, turnoB]) expect(no(novas, d, t).filter((x) => x[0] !== 'DIAS'), `${d} ${t}`).toEqual([['ROCHA', 'ABT', 'combatente']]);
        }
        // fora do afastamento, tudo como o padrão manda
        expect(no(novas, dia(mes, 1), turnoA)).toEqual([['DIAS', null, null], ['LIMA', 'GD', 'graduado'], ['ROCHA', 'ABT', 'combatente']]);
        expect('adjuntoTrocado' in previa).toBe(false);
      } finally {
        await limpar();
      }
    });
  });

  it('mês sem padrões gravados usa os do mês anterior (Review Focus 3)', async () => {
    await gravar([['LIMA', gd, graduado], ['ROCHA', praia, vigia]], atual);
    try {
      const { novas } = await planejar();
      expect(no(novas, diasDaAlfa[0]!, turnoA)).toEqual([['DIAS', null, null], ['LIMA', 'GD', 'graduado'], ['ROCHA', 'PRAIA', 'vigia']]);
    } finally {
      await limpar();
    }
  });

  it('gerar de novo põe na vaga padrão quem a pré-escala tinha deixado sem função, e não move quem já está numa vaga', async () => {
    await gravar([['LIMA', gd, graduado], ['ROCHA', abt, combatente], ['DIAS', praia, vigia]]);
    const d = diasDaAlfa[1]!;
    const ids: string[] = [];
    for (const t of [turnoA, turnoB]) {
      ids.push(await inserir(api.banco, 'alocacao', { militar_id: militar.LIMA, escala_id: escala, servico_id: pronto, turno_id: t, data: d, origem: 'pre_escala' }));
      ids.push(await inserir(api.banco, 'alocacao', { militar_id: militar.ROCHA, escala_id: escala, servico_id: pronto, turno_id: t, data: d, origem: 'pre_escala' }));
      // o DIAS já está numa vaga (outra): não é movido
      ids.push(await inserir(api.banco, 'alocacao', { militar_id: militar.DIAS, escala_id: escala, servico_id: pronto, turno_id: t, data: d, guarnicao_id: abt, funcao_id: combatente, origem: 'pre_escala' }));
    }
    try {
      const { novas, atualizar } = await planejar();
      expect(novas.filter((x) => x.data === d)).toEqual([]);
      const porAlocacao = new Map(atualizar.map((x) => [x.alocacaoId, `${guarnicaoDe(x.guarnicaoId)}|${funcaoDe(x.funcaoId)}`]));
      // o LIMA e o ROCHA (nos dois turnos) vão para a vaga padrão; o DIAS não aparece
      expect([...porAlocacao.values()].sort()).toEqual(['ABT|combatente', 'ABT|combatente', 'GD|graduado', 'GD|graduado']);
      expect(ids.filter((id) => porAlocacao.has(id))).toHaveLength(4);
    } finally {
      await api.banco.query('delete from alocacao where id = any($1::uuid[])', [ids]);
      await limpar();
    }
  });

  it('a gravação põe a guarnição e a função das linhas novas; gerar de novo preenche, sem duplicar, quem ficou sem função e agora cabe', async () => {
    const gerar = () => api.pedir('escalante', 'POST', `/api/escalas/${escala}/mes/${mes}/pre-escala`, { equipeDia1Id: equipe.Alfa });
    const doRocha = async () => (await api.banco.query<{ g: string | null; f: string | null }>('select guarnicao_id as g, funcao_id as f from alocacao where escala_id = $1 and militar_id = $2', [escala, militar.ROCHA])).rows;
    // o ROCHA (CNH B) com um padrão que pede CNH D: entra sem função
    await gravar([['ROCHA', abt, motorista], ['LIMA', gd, graduado]]);
    try {
      expect((await gerar()).status).toBe(201);
      const antes = await doRocha();
      expect(antes).toHaveLength(diasDaAlfa.length * 2);
      expect(antes.every((x) => x.g === null && x.f === null)).toBe(true);
      // o LIMA já foi para a GD
      expect((await api.banco.query('select 1 from alocacao where escala_id = $1 and militar_id = $2 and guarnicao_id = $3', [escala, militar.LIMA, gd])).rows).toHaveLength(diasDaAlfa.length * 2);
      // o padrão passa a caber: gerar de novo atualiza as linhas que já existem (mesmo número de linhas)
      await gravar([['ROCHA', abt, combatente], ['LIMA', gd, graduado]]);
      expect((await gerar()).status).toBe(201);
      const depois = await doRocha();
      expect(depois).toHaveLength(diasDaAlfa.length * 2);
      expect(depois.every((x) => x.g === abt && x.f === combatente)).toBe(true);
    } finally {
      await api.banco.query("delete from alocacao where escala_id = $1 and origem = 'pre_escala'", [escala]);
      await limpar();
    }
  });

  it('a prévia conta naFuncaoPadrao e semFuncao com semPadrao', async () => {
    await gravar([['LIMA', gd, graduado], ['ROCHA', abt, combatente]]);
    try {
      const { previa } = await planejar();
      // o DIAS (sem padrão) e o SOUZA (nos dias da Bravo) entram sem função
      expect(previa).toMatchObject({ naFuncaoPadrao: diasDaAlfa.length * 4, semFuncao: { total: (diasDaAlfa.length + diasDaBravo.length) * 2, semPadrao: (diasDaAlfa.length + diasDaBravo.length) * 2 }, naoCouberam: [] });
      expect(previa.entramNoTurno).toBe(diasDaAlfa.length * 6 + diasDaBravo.length * 2);
    } finally {
      await limpar();
    }
  });
});

describe('a pré-escala acumula o que foi configurado (6.192)', () => {
  type Planejado = { militarId: string; data: string; turnoId: string; guarnicaoId: string; funcaoId: string };
  const acumulados = (lista: Planejado[], d: string, turnoId: string) => lista.filter((x) => x.data === d && x.turnoId === turnoId).map((x) => [nomeDe(x.militarId), guarnicaoDe(x.guarnicaoId), funcaoDe(x.funcaoId)]);
  const gerar = async () => {
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escala}/mes/${mes}/pre-escala`, { equipeDia1Id: equipe.Alfa });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    return (await r.json()) as { gravadas: number; acumulos: number };
  };
  /** Os acúmulos gravados na escala: dia, turno, militar, guarnição e função. */
  const noBanco = async () =>
    (await api.banco.query<{ data: string; turno_id: string; militar_id: string; g: string; f: string }>(
      `select to_char(a.data, 'YYYY-MM-DD') as data, a.turno_id, a.militar_id, x.guarnicao_id as g, x.funcao_id as f
         from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id where a.escala_id = $1 order by 1, 2, 3`,
      [escala],
    )).rows;
  const desfazer = async () => {
    await api.banco.query('delete from alocacao where escala_id = $1', [escala]);
    await limpar();
  };

  it('a gravação põe o acúmulo na alocação principal do militar, e a prévia conta', async () => {
    await gravar([['LIMA', gd, graduado], ['ROCHA', abt, combatente, [[salv, combatente]]]]);
    try {
      const { previa, acumulos } = await planejar();
      // a SALV só tem o turno A: no B ele fica só na principal
      expect(previa.acumulos).toBe(diasDaAlfa.length);
      expect(acumulados(acumulos, diasDaAlfa[0]!, turnoA)).toEqual([['ROCHA', 'SALV', 'combatente']]);
      expect(acumulados(acumulos, diasDaAlfa[0]!, turnoB)).toEqual([]);
      expect(previa.naoCouberam).toEqual([{ motivo: 'sem_o_turno', acumulo: true, texto: 'SALV não tem o turno B. SD ROCHA fica sem o acúmulo nesse turno.', servicos: diasDaAlfa.length }]);
      const feito = await gerar();
      expect(feito.acumulos).toBe(diasDaAlfa.length);
      const linhas = await noBanco();
      expect(linhas).toHaveLength(diasDaAlfa.length);
      expect(linhas[0]).toEqual({ data: diasDaAlfa[0], turno_id: turnoA, militar_id: militar.ROCHA, g: salv, f: combatente });
    } finally {
      await desfazer();
    }
  });

  it('a vaga acumulada de um é a principal de outro: a principal vem primeiro, mesmo de quem é mais moderno', async () => {
    // o ROCHA é mais antigo que o DIAS, e mesmo assim a vaga é do DIAS, que a tem como principal
    await gravar([['ROCHA', abt, combatente, [[praia, vigia]]], ['DIAS', praia, vigia]]);
    try {
      const { novas, acumulos, previa } = await planejar();
      const d = diasDaAlfa[0]!;
      expect(no(novas, d, turnoA).filter((x) => x[0] !== 'LIMA')).toEqual([['DIAS', 'PRAIA', 'vigia'], ['ROCHA', 'ABT', 'combatente']]);
      expect(acumulos).toEqual([]);
      expect(previa.acumulos).toBe(0);
      expect(previa.naoCouberam).toEqual([{ motivo: 'vaga_ocupada', acumulo: true, texto: `Vaga já ocupada. ${textoDosDias(diasDaAlfa.map((x) => Number(x.slice(8))))}, turnos A e B: Vigia da PRAIA já tem o SD DIAS, posto pela pré-escala. SD ROCHA fica sem o acúmulo.`, servicos: diasDaAlfa.length * 2 }]);
    } finally {
      await limpar();
    }
  });

  it('o acúmulo que pede uma CNH que o militar não tem não entra, e a prévia avisa', async () => {
    await gravar([['ROCHA', abt, combatente, [[abt, motorista]]]]);
    try {
      const { novas, acumulos, previa } = await planejar();
      expect(no(novas, diasDaAlfa[0]!, turnoA).find((x) => x[0] === 'ROCHA')).toEqual(['ROCHA', 'ABT', 'combatente']);
      expect(acumulos).toEqual([]);
      expect(previa.naoCouberam).toEqual([{ motivo: 'cnh', acumulo: true, texto: 'Sem a CNH. SD ROCHA acumularia como Motorista do ABT, que pede CNH D, e no cadastro tem B.', servicos: diasDaAlfa.length * 2 }]);
    } finally {
      await limpar();
    }
  });

  it('o afastado no dia fica sem a principal e sem o acúmulo, mesmo quem a pré-escala já tinha posto', async () => {
    await gravar([['ROCHA', abt, combatente, [[praia, vigia]]]]);
    const d = diasDaAlfa[1]!;
    await inserir(api.banco, 'alocacao', { militar_id: militar.ROCHA, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: d, guarnicao_id: abt, funcao_id: combatente, origem: 'pre_escala' });
    try {
      await comAfastamento('ROCHA', d, d, 'Férias', async () => {
        const { novas, acumulos } = await planejar();
        expect(novas.filter((x) => x.data === d && x.militarId === militar.ROCHA)).toEqual([]);
        expect(acumulos.filter((x) => x.data === d)).toEqual([]);
        expect(acumulos.length).toBe((diasDaAlfa.length - 1) * 2);
      });
    } finally {
      await desfazer();
    }
  });

  it('gerar de novo completa o acúmulo só nas alocações que a pré-escala fez, na vaga principal do padrão, sem duplicar nem tirar o posto à mão', async () => {
    const [d1, d2, d3] = [diasDaAlfa[0]!, diasDaAlfa[1]!, diasDaAlfa[2]!];
    await gravar([['ROCHA', abt, combatente]]);
    try {
      await gerar();
      expect(await noBanco()).toEqual([]);
      // no d2, o turno A foi movido à mão para outra vaga; no d3, o turno A é um lançamento à mão
      await api.banco.query('update alocacao set guarnicao_id = $1, funcao_id = $2 where escala_id = $3 and militar_id = $4 and data = $5::date and turno_id = $6', [salv, combatente, escala, militar.ROCHA, d2, turnoA]);
      await api.banco.query("update alocacao set origem = 'manual' where escala_id = $1 and militar_id = $2 and data = $3::date and turno_id = $4", [escala, militar.ROCHA, d3, turnoA]);
      // um acúmulo posto à mão no d1
      const doD1 = (await api.banco.query<{ id: string }>('select id from alocacao where escala_id = $1 and militar_id = $2 and data = $3::date and turno_id = $4', [escala, militar.ROCHA, d1, turnoA])).rows[0]!.id;
      await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: doD1, guarnicao_id: salv, funcao_id: combatente });
      await gravar([['ROCHA', abt, combatente, [[praia, vigia]]]]);
      const esperados = diasDaAlfa.length * 2 - 2;
      expect((await planejar()).previa.acumulos).toBe(esperados);
      expect(await gerar()).toMatchObject({ acumulos: esperados });
      const linhas = await noBanco();
      expect(linhas.filter((l) => l.g === praia)).toHaveLength(esperados);
      expect(linhas.filter((l) => l.g === praia && l.turno_id === turnoA && (l.data === d2 || l.data === d3))).toEqual([]);
      expect(linhas.filter((l) => l.g === salv)).toHaveLength(1);
      // gerar outra vez não acrescenta nada
      expect(await gerar()).toMatchObject({ gravadas: 0, acumulos: 0 });
      expect((await noBanco())).toHaveLength(esperados + 1);
    } finally {
      await desfazer();
    }
  });

  it('o acúmulo tirado à mão não volta ao gerar de novo; zerada a escala (as alocações saem), volta', async () => {
    const d = diasDaAlfa[1]!;
    await gravar([['ROCHA', abt, combatente, [[praia, vigia]]]]);
    try {
      await gerar();
      const todos = diasDaAlfa.length * 2;
      expect(await noBanco()).toHaveLength(todos);
      const id = (await api.banco.query<{ id: string }>('select x.id from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id where a.escala_id = $1 and a.data = $2::date and a.turno_id = $3', [escala, d, turnoA])).rows[0]!.id;
      const r = await api.pedir('escalante', 'DELETE', `/api/acumulos/${id}`);
      expect(r.status, JSON.stringify(await r.clone().json())).toBe(200);
      expect((await planejar()).previa.acumulos).toBe(0);
      expect(await gerar()).toMatchObject({ gravadas: 0, acumulos: 0 });
      expect(await noBanco()).toHaveLength(todos - 1);
      await api.banco.query('delete from alocacao where escala_id = $1', [escala]);
      expect(await gerar()).toMatchObject({ acumulos: todos });
    } finally {
      await desfazer();
    }
  });

  it('a função do graduado de dia se acumula como qualquer outra (6.312): o acúmulo gravado nela é posto', async () => {
    await gravar([['ROCHA', abt, combatente]]);
    await api.banco.query('insert into funcao_padrao_acumulo (escala_id, unidade_id, mes, militar_id, guarnicao_id, funcao_id, ordem) values ($1, $2, $3::date, $4, $5, $6, 1)', [escala, api.ids.secao, `${mes}-01`, militar.ROCHA, gd, graduado]);
    try {
      const { acumulos } = await planejar();
      expect(acumulos).toHaveLength(diasDaAlfa.length * 2);
      expect(acumulos.every((x) => x.guarnicaoId === gd && x.funcaoId === graduado && x.militarId === militar.ROCHA)).toBe(true);
    } finally {
      await limpar();
    }
  });
});

describe('a reserva na vaga do titular afastado (6.193)', () => {
  const d1 = diasDaAlfa[1]!;
  const d2 = diasDaAlfa[2]!;
  const n = (d: string) => Number(d.slice(8));
  const dias = () => textoDosDias([n(d1), n(d2)]);
  /** O titular fica afastado no segundo e no terceiro dia da Alfa (e nos dias entre eles, em que a equipe não trabalha). */
  const afastado = (nome: string, teste: () => Promise<void>) => comAfastamento(nome, d1, d2, 'Férias', teste);
  const nosDoisTurnos = (novas: Parameters<typeof no>[0], d: string) => [no(novas, d, turnoA), no(novas, d, turnoB)];

  it('a reserva entra na vaga do titular e sai da própria, que fica vazia, com o aviso; fora do afastamento, tudo como o padrão', async () => {
    await gravar([['ROCHA', abt, combatente, [], 'DIAS'], ['DIAS', praia, vigia]]);
    try {
      await afastado('ROCHA', async () => {
        const { novas, previa } = await planejar();
        for (const d of [d1, d2]) for (const turno of nosDoisTurnos(novas, d)) expect(turno.filter((x) => x[0] !== 'LIMA')).toEqual([['DIAS', 'ABT', 'combatente']]);
        expect(no(novas, diasDaAlfa[0]!, turnoA).filter((x) => x[0] !== 'LIMA')).toEqual([['DIAS', 'PRAIA', 'vigia'], ['ROCHA', 'ABT', 'combatente']]);
        expect(previa.avisos).toContain(`${dias()}: SD DIAS cobriu Combatente, ABT de SD ROCHA, afastado; a vaga Vigia, PRAIA de SD DIAS ficou sem ninguém.`);
      });
    } finally {
      await limpar();
    }
  });

  it('a reserva sem padrão cobre o titular, e o aviso não cita vaga dela', async () => {
    await gravar([['ROCHA', abt, combatente, [], 'DIAS']]);
    try {
      await afastado('ROCHA', async () => {
        const { novas, previa } = await planejar();
        expect(no(novas, d1, turnoA).find((x) => x[0] === 'DIAS')).toEqual(['DIAS', 'ABT', 'combatente']);
        expect(previa.avisos).toContain(`${dias()}: SD DIAS cobriu Combatente, ABT de SD ROCHA, afastado.`);
      });
    } finally {
      await limpar();
    }
  });

  it('o titular e a reserva afastados: a vaga fica vazia, com o aviso', async () => {
    await gravar([['ROCHA', abt, combatente, [], 'DIAS']]);
    try {
      await afastado('ROCHA', () => afastado('DIAS', async () => {
        const { novas, previa } = await planejar();
        expect(no(novas, d1, turnoA).map((x) => x[0])).toEqual(['LIMA']);
        expect(previa.avisos).toContain(`${dias()}: SD ROCHA e a reserva SD DIAS afastados; Combatente, ABT ficou sem ninguém.`);
      }));
    } finally {
      await limpar();
    }
  });

  it('a reserva leva só a principal do titular: os acúmulos dele e os dela ficam sem ninguém no dia, com o aviso', async () => {
    await gravar([['ROCHA', abt, combatente, [[salv, combatente]], 'DIAS'], ['DIAS', salv, combatente, [[praia, vigia]]]]);
    try {
      await afastado('ROCHA', async () => {
        const { acumulos, previa } = await planejar();
        expect(acumulos.filter((x) => x.data === d1)).toEqual([]);
        expect(previa.avisos).toContain(`${dias()}: Combatente, SALV ficou sem ninguém: é acúmulo de SD ROCHA, que está afastado.`);
        expect(previa.avisos).toContain(`${dias()}: Vigia, PRAIA ficou sem ninguém: é acúmulo de SD DIAS, que está na vaga de SD ROCHA.`);
      });
    } finally {
      await limpar();
    }
  });

  it('duas pessoas com a mesma reserva, as duas afastadas: ela cobre a mais antiga, e a outra vaga fica vazia, com o aviso', async () => {
    // o ROCHA é mais antigo que o DIAS; o LIMA é a reserva dos dois
    await gravar([['ROCHA', praia, vigia, [], 'LIMA'], ['DIAS', abt, combatente, [], 'LIMA']]);
    try {
      await afastado('ROCHA', () => afastado('DIAS', async () => {
        const { novas, previa } = await planejar();
        expect(no(novas, d1, turnoA)).toEqual([['LIMA', 'PRAIA', 'vigia']]);
        expect(previa.avisos).toContain(`${dias()}: SD DIAS afastado e a reserva CB LIMA já cobre SD ROCHA; Combatente, ABT ficou sem ninguém.`);
      }));
    } finally {
      await limpar();
    }
  });

  it('a reserva que está na vaga do graduado de dia assume a do titular afastado, e a do graduado fica vazia, com o aviso (6.312)', async () => {
    // antes da 6.312 o graduado de dia não saía da vaga dele; hoje é uma vaga como as outras
    await gravar([['LIMA', gd, graduado], ['ROCHA', abt, combatente, [], 'LIMA']]);
    try {
      await afastado('ROCHA', async () => {
        const { novas, previa } = await planejar();
        expect(no(novas, d1, turnoA).find((x) => x[0] === 'LIMA')).toEqual(['LIMA', 'ABT', 'combatente']);
        expect(novas.some((x) => x.guarnicaoId === gd && x.data === d1)).toBe(false);
        expect(previa.avisos).toContain(`${dias()}: CB LIMA cobriu Combatente, ABT de SD ROCHA, afastado; a vaga Graduado de dia, GD de CB LIMA ficou sem ninguém.`);
      });
    } finally {
      await limpar();
    }
  });

  it('a reserva sem a CNH da vaga fica na própria, e a prévia avisa', async () => {
    await gravar([['ROCHA', abt, motorista, [], 'DIAS'], ['DIAS', praia, vigia]]);
    try {
      await afastado('ROCHA', async () => {
        const { novas, previa } = await planejar();
        expect(no(novas, d1, turnoA).find((x) => x[0] === 'DIAS')).toEqual(['DIAS', 'PRAIA', 'vigia']);
        expect(previa.avisos).toContain(`${dias()}: SD ROCHA afastado e a reserva SD DIAS não tem a CNH D; Motorista, ABT ficou sem ninguém.`);
      });
    } finally {
      await limpar();
    }
  });

  it('gerar de novo não mexe em quem já cobre nem avisa de novo que ficou vazia', async () => {
    await gravar([['ROCHA', abt, combatente, [], 'DIAS']]);
    try {
      await afastado('ROCHA', async () => {
        const r = await api.pedir('escalante', 'POST', `/api/escalas/${escala}/mes/${mes}/pre-escala`, { equipeDia1Id: equipe.Alfa });
        expect(r.status).toBe(201);
        const { novas, atualizar, previa } = await planejar();
        expect(novas.filter((x) => x.data === d1)).toEqual([]);
        expect(atualizar).toEqual([]);
        expect(previa.avisos.filter((a) => a.includes('ficou sem ninguém') || a.includes('cobriu'))).toEqual([]);
      });
    } finally {
      await api.banco.query('delete from alocacao where escala_id = $1', [escala]);
      await limpar();
    }
  });
});

describe('a reserva: o que a prévia diz quando não dá para cobrir (6.193, revisão final)', () => {
  const d1 = diasDaAlfa[1]!;
  const dia1 = `Dia ${Number(d1.slice(8))}`;
  const gerar = async () => {
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escala}/mes/${mes}/pre-escala`, { equipeDia1Id: equipe.Alfa });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
  };
  const desfazer = async () => {
    await api.banco.query('delete from alocacao where escala_id = $1', [escala]);
    await limpar();
  };
  const daReserva = (avisos: string[]) => avisos.filter((a) => a.includes('reserva') || a.includes('cobriu'));

  it('a reserva que já está na mesma função do titular fica nela, com os acúmulos dela, e a prévia diz que falta um', async () => {
    await gravar([['ROCHA', abt, combatente, [], 'DIAS'], ['DIAS', abt, combatente, [[praia, vigia]]]]);
    try {
      await comAfastamento('ROCHA', d1, d1, 'Férias', async () => {
        const { novas, acumulos, previa } = await planejar();
        expect(no(novas, d1, turnoA).find((x) => x[0] === 'DIAS')).toEqual(['DIAS', 'ABT', 'combatente']);
        expect(acumulos.filter((x) => x.data === d1 && x.militarId === militar.DIAS)).toHaveLength(2);
        expect(daReserva(previa.avisos)).toEqual([`${dia1}: SD ROCHA afastado e a reserva SD DIAS já está nessa função; Combatente, ABT ficou com um a menos.`]);
      });
    } finally {
      await limpar();
    }
  });
});

// decisão do usuário de 14/12: gerar de novo mexe no que a própria pré-escala pôs e ainda não começou
describe('gerar de novo move a reserva (6.193)', () => {
  const d1 = diasDaAlfa[1]!;
  const dia1 = `Dia ${Number(d1.slice(8))}`;
  type Linha = { turno_id: string; militar_id: string; g: string | null; f: string | null; origem: string; acumulos: number };
  const doDia = async (d = d1) =>
    (await api.banco.query<Linha>(
      `select a.turno_id, a.militar_id, a.guarnicao_id as g, a.funcao_id as f, a.origem, (select count(*)::int from alocacao_acumulo x where x.alocacao_id = a.id) as acumulos
         from alocacao a where a.escala_id = $1 and a.data = $2::date`,
      [escala, d],
    )).rows;
  /** Quem está no dia e turno, por nome, com a vaga e quantos acúmulos. */
  const no2 = async (turnoId: string, d = d1) => (await doDia(d)).filter((x) => x.turno_id === turnoId).map((x) => [nomeDe(x.militar_id), guarnicaoDe(x.g), funcaoDe(x.f), x.acumulos]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  const gerar = async () => {
    const r = await api.pedir('escalante', 'POST', `/api/escalas/${escala}/mes/${mes}/pre-escala`, { equipeDia1Id: equipe.Alfa });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    return (await r.json()) as { gravadas: number; acumulos: number };
  };
  const desfazer = async () => {
    await api.banco.query('delete from escala_estado where escala_id = $1', [escala]);
    await api.banco.query('delete from alocacao where escala_id = $1', [escala]);
    await limpar();
  };
  const daReserva = (avisos: string[]) => avisos.filter((a) => a.includes('reserva') || a.includes('cobriu') || a.includes('sai, afastado') || a.includes('ROCHA'));
  /** ROCHA na PRAIA, acumulando na SALV, com o DIAS de reserva; o DIAS no ABT, acumulando na SALV. Gerada a pré-escala, o ROCHA fica afastado no dia `d1`. */
  const comAtestado = async (teste: () => Promise<void>, antesDoAtestado: () => Promise<void> = async () => {}) => {
    await gravar([['ROCHA', praia, vigia, [[salv, combatente]], 'DIAS'], ['DIAS', abt, combatente, [[salv, combatente]]]]);
    try {
      await gerar();
      await antesDoAtestado();
      await comAfastamento('ROCHA', d1, d1, 'Férias', teste);
    } finally {
      await desfazer();
    }
  };
  const semMim = (linhas: unknown[][]) => linhas.filter((x) => x[0] !== 'LIMA');
  const naoMexe = async () => {
    const plano = await planejar();
    expect([...plano.saem, ...plano.movem]).toEqual([]);
    return plano;
  };

  it('gerado, depois o atestado: a prévia diz quem sai e quem assume, e gerar de novo põe a reserva na vaga e tira o titular', async () => {
    await comAtestado(async () => {
      expect(semMim(await no2(turnoA))).toEqual([['DIAS', 'ABT', 'combatente', 1], ['ROCHA', 'PRAIA', 'vigia', 1]]);
      const outroDia = await no2(turnoA, diasDaAlfa[0]!);
      const { previa } = await planejar();
      expect(daReserva(previa.avisos)).toEqual(expect.arrayContaining([
        `${dia1}: SD ROCHA sai, afastado; SD DIAS assume Vigia, PRAIA.`,
        `${dia1}: SD DIAS cobriu Vigia, PRAIA de SD ROCHA, afastado; a vaga Combatente, ABT de SD DIAS ficou sem ninguém.`,
      ]));
      expect(previa.avisos.join(' ')).not.toContain('à mão');
      // a prévia não muda nada
      expect(semMim(await no2(turnoA))).toHaveLength(2);
      expect(await gerar()).toMatchObject({ gravadas: 2, acumulos: 0 });
      for (const turno of [turnoA, turnoB]) expect(semMim(await no2(turno)), turno).toEqual([['DIAS', 'PRAIA', 'vigia', 0]]);
      expect(await no2(turnoA, diasDaAlfa[0]!)).toEqual(outroDia);
      // gerar mais uma vez não muda nada nem avisa de novo
      expect(await gerar()).toMatchObject({ gravadas: 0 });
      expect(daReserva((await naoMexe()).previa.avisos)).toEqual([]);
    });
  });

  it('o turno que já começou não muda: ao meio-dia do próprio dia, só o turno da noite é trocado', async () => {
    await comAtestado(async () => {
      const { saem, movem } = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao, { dia: d1, minutos: 12 * 60 });
      expect(saem.map((x) => [x.data, x.turnoId])).toEqual([[d1, turnoB]]);
      expect(movem.map((x) => [x.data, x.turnoId])).toEqual([[d1, turnoB]]);
    });
  });

  it('o titular posto à mão não sai, e a prévia manda tirá-lo', async () => {
    await comAtestado(async () => {
      const { previa } = await naoMexe();
      expect(daReserva(previa.avisos)).toEqual([`${dia1}: SD ROCHA está afastado e continua na vaga Vigia, PRAIA: tire-o e gere de novo para a reserva SD DIAS entrar.`]);
      await gerar();
      expect(semMim(await no2(turnoA))).toEqual([['DIAS', 'ABT', 'combatente', 1], ['ROCHA', 'PRAIA', 'vigia', 1]]);
    }, async () => {
      await api.banco.query("update alocacao set origem = 'manual' where escala_id = $1 and militar_id = $2 and data = $3::date", [escala, militar.ROCHA, d1]);
    });
  });

  it('o titular movido à mão para outra vaga fica onde está', async () => {
    await comAtestado(async () => {
      const { saem, movem } = await planejar();
      expect(saem).toEqual([]);
      expect(movem).toHaveLength(2);
    }, async () => {
      await api.banco.query('update alocacao set guarnicao_id = $1, funcao_id = $2 where escala_id = $3 and militar_id = $4 and data = $5::date', [gd, graduado, escala, militar.ROCHA, d1]);
    });
  });

  it('a reserva posta à mão, ou com um acúmulo que não é do padrão dela, não é movida, e o titular também fica', async () => {
    const aviso = `${dia1}: SD ROCHA afastado e a reserva SD DIAS já está escalada neste horário (mova-a à mão); SD ROCHA continua na vaga Vigia, PRAIA: tire-o.`;
    for (const mexer of [
      () => api.banco.query("update alocacao set origem = 'manual' where escala_id = $1 and militar_id = $2 and data = $3::date", [escala, militar.DIAS, d1]),
      () => api.banco.query('insert into alocacao_acumulo (alocacao_id, guarnicao_id, funcao_id) select id, $1, $2 from alocacao where escala_id = $3 and militar_id = $4 and data = $5::date', [abt, motorista, escala, militar.DIAS, d1]),
    ]) {
      await comAtestado(async () => {
        expect(daReserva((await naoMexe()).previa.avisos)).toEqual([aviso]);
      }, async () => {
        await mexer();
      });
    }
  });

  it('o que está numa permuta não é tocado', async () => {
    await comAtestado(async () => {
      expect((await planejar()).saem).toEqual([]);
    }, async () => {
      const doD1 = (await api.banco.query<{ id: string }>('select id from alocacao where escala_id = $1 and militar_id = $2 and data = $3::date', [escala, militar.ROCHA, d1])).rows;
      await api.banco.transacao(async (tx) => {
        const p = await inserir(tx, 'permuta', { mes: `${mes}-01`, unidade_id: api.ids.secao, numero: 72, ano: Number(mes.slice(0, 4)), motivo: 'teste', situacao: 'autorizada', registrada_como: 'gestor' });
        for (const [i, a] of doD1.entries()) await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: a.id, militar_original_id: militar.ROCHA, militar_novo_id: militar.LIMA, data: d1, servico_id: pronto, turno_id: i === 0 ? turnoA : turnoB });
      });
    });
    await api.banco.transacao(async (tx) => {
      await tx.query('delete from permuta_item');
      await tx.query('delete from permuta');
    });
  });

  it('a vaga já esvaziada pelo "remover serviços": a reserva simplesmente entra', async () => {
    await comAtestado(async () => {
      const { saem, previa } = await planejar();
      expect(saem).toEqual([]);
      expect(previa.avisos.join(' ')).not.toContain('sai, afastado');
      await gerar();
      for (const turno of [turnoA, turnoB]) expect(semMim(await no2(turno))).toEqual([['DIAS', 'PRAIA', 'vigia', 0]]);
    }, async () => {
      await api.banco.query('delete from alocacao where escala_id = $1 and militar_id = $2 and data = $3::date', [escala, militar.ROCHA, d1]);
    });
  });

  it('o serviço com oferta aberta no mural, ou que responde a uma, não sai nem muda de vaga', async () => {
    const doNome = async (nome: string) => (await api.banco.query<{ id: string }>('select id from alocacao where escala_id = $1 and militar_id = $2 and data = $3::date order by turno_id', [escala, militar[nome], d1])).rows;
    const oferta = async (alocacao: string, quem: string) => inserir(api.banco, 'oferta_de_permuta', { alocacao_id: alocacao, motivo: 'consulta médica', publicada_por: militar[quem] });
    // o titular ofereceu o serviço dele
    await comAtestado(async () => {
      expect(daReserva((await naoMexe()).previa.avisos)).toEqual([`${dia1}: SD ROCHA está afastado e continua na vaga Vigia, PRAIA: tire-o e gere de novo para a reserva SD DIAS entrar.`]);
    }, async () => {
      for (const a of await doNome('ROCHA')) await oferta(a.id, 'ROCHA');
    });
    // a reserva respondeu a uma oferta com o serviço dela
    await comAtestado(async () => {
      await naoMexe();
    }, async () => {
      const deOutro = (await api.banco.query<{ id: string }>('select id from alocacao where escala_id = $1 and militar_id = $2 limit 1', [escala, militar.LIMA])).rows[0]!.id;
      const o = await oferta(deOutro, 'LIMA');
      const [a] = await doNome('DIAS');
      await inserir(api.banco, 'resposta_a_oferta', { oferta_id: o, militar_id: militar.DIAS, alocacao_id: a!.id });
      await api.banco.query('update alocacao set origem = $1 where id = $2', ['manual', (await doNome('DIAS'))[1]!.id]);
    });
  });

  it('a gravação que não se completa desfaz tudo: o titular não sai se a reserva não entrar', async () => {
    const pedir = () => api.pedir('escalante', 'POST', `/api/escalas/${escala}/mes/${mes}/pre-escala`, { equipeDia1Id: equipe.Alfa });
    // o banco engole uma das escritas, como se a escala tivesse mudado entre o plano e a gravação
    const engolir = async (evento: 'update' | 'delete', nome: string) => {
      await api.banco.exec(`create or replace function engole_teste() returns trigger language plpgsql as $f$ begin if old.militar_id = '${militar[nome]}' then return null; end if; return ${evento === 'delete' ? 'old' : 'new'}; end $f$`);
      await api.banco.exec(`create trigger engole_teste before ${evento} on alocacao for each row execute function engole_teste()`);
    };
    for (const [evento, nome] of [['update', 'DIAS'], ['delete', 'ROCHA']] as const) {
      await comAtestado(async () => {
        const antes = await no2(turnoA);
        await engolir(evento, nome);
        try {
          const r = await pedir();
          expect(r.status, evento).toBe(409);
          expect(await no2(turnoA)).toEqual(antes);
          expect(await no2(turnoB)).toHaveLength(antes.length);
        } finally {
          await api.banco.exec('drop trigger engole_teste on alocacao');
        }
      });
    }
  });

  it('a reserva que já acumula a vaga do titular, mas também está afastada: ninguém é tirado', async () => {
    await gravar([['ROCHA', salv, combatente, [], 'DIAS'], ['DIAS', abt, combatente, [[salv, combatente]]]]);
    try {
      await gerar();
      await comAfastamento('ROCHA', d1, d1, 'Férias', () => comAfastamento('DIAS', d1, d1, 'Férias', async () => {
        const { previa } = await naoMexe();
        // no turno B, sem a SALV, ele segue escalado sem vaga: o segundo aviso é desse turno
        // 6.206: o mesmo dia dito de dois jeitos, um por turno: cada aviso diz o turno, para não parecerem repetidos
        expect(daReserva(previa.avisos)).toEqual([`${dia1}, turno A: SD ROCHA e a reserva SD DIAS afastados; SD ROCHA continua na vaga Combatente, SALV: tire-o.`, `${dia1}, turno B: SD ROCHA está afastado e continua na escala; tire à mão.`]);
      }));
      // com o atestado até o dia seguinte da equipe, os dias de cada turno seguem juntos
      const d2 = diasDaAlfa[2]!;
      const dias = `Dias ${Number(d1.slice(8))} e ${Number(d2.slice(8))}`;
      await comAfastamento('ROCHA', d1, d2, 'Férias', () => comAfastamento('DIAS', d1, d2, 'Férias', async () => {
        const { previa } = await naoMexe();
        expect(daReserva(previa.avisos)).toEqual([`${dias}, turno A: SD ROCHA e a reserva SD DIAS afastados; SD ROCHA continua na vaga Combatente, SALV: tire-o.`, `${dias}, turno B: SD ROCHA está afastado e continua na escala; tire à mão.`]);
      }));
    } finally {
      await desfazer();
    }
  });

  // 6.197: os avisos que faltavam
  const continua = `${dia1}: SD ROCHA está afastado e continua na escala; tire à mão.`;

  it('o titular afastado que fica ganha o aviso: movido à mão, ou sem vaga posto à mão', async () => {
    for (const mexer of [
      // movido para outra vaga
      () => api.banco.query('update alocacao set guarnicao_id = $1, funcao_id = $2 where escala_id = $3 and militar_id = $4 and data = $5::date', [gd, graduado, escala, militar.ROCHA, d1]),
      // lançado à mão, sem vaga
      () => api.banco.query("update alocacao set guarnicao_id = null, funcao_id = null, origem = 'manual' where escala_id = $1 and militar_id = $2 and data = $3::date", [escala, militar.ROCHA, d1]),
    ]) {
      await comAtestado(async () => {
        expect((await planejar()).previa.avisos.filter((a) => a.includes('continua na escala'))).toEqual([continua]);
      }, async () => {
        await mexer();
      });
    }
  });

  it('o titular que sai, ou que já tem o aviso da vaga, não ganha o segundo aviso', async () => {
    await comAtestado(async () => {
      expect((await planejar()).previa.avisos.join(' ')).not.toContain('continua na escala');
    });
    await comAtestado(async () => {
      expect((await planejar()).previa.avisos.join(' ')).not.toContain('continua na escala');
    }, async () => {
      await api.banco.query("update alocacao set origem = 'manual' where escala_id = $1 and militar_id = $2 and data = $3::date", [escala, militar.ROCHA, d1]);
    });
  });

  it('o afastamento apagado depois de a reserva cobrir: o titular entra sem função, a reserva fica na vaga, e a prévia avisa', async () => {
    // a ABT tem lugar para mais combatentes: mesmo assim o titular não volta para a vaga sozinho
    for (const [guarnicao, funcao, naVaga] of [[praia, vigia, ['PRAIA', 'vigia']], [abt, combatente, ['ABT', 'combatente']]] as const) {
      // o atestado vem antes da primeira geração num caso, e depois dela no outro
      for (const depois of [false, true]) {
        await gravar([['ROCHA', guarnicao, funcao, [], 'DIAS'], ['DIAS', salv, combatente]]);
        const cobre = `${dia1}: SD DIAS cobre SD ROCHA, que não está mais afastado; troque à mão se quiser.`;
        const comoFica = [['DIAS', ...naVaga, 0], ['ROCHA', null, null, 0]];
        try {
          if (depois) await gerar();
          await comAfastamento('ROCHA', d1, d1, 'Férias', async () => {
            await gerar();
            expect(semMim(await no2(turnoA))).toEqual([['DIAS', ...naVaga, 0]]);
          });
          const { previa } = await planejar();
          expect(previa.avisos).toContain(cobre);
          expect(previa.avisos.join(' ')).not.toContain('Vaga já ocupada');
          await gerar();
          for (const turno of [turnoA, turnoB]) expect(semMim(await no2(turno)), turno).toEqual(comoFica);
          // gerar outra vez não o põe na vaga, e o aviso continua
          await gerar();
          for (const turno of [turnoA, turnoB]) expect(semMim(await no2(turno)), turno).toEqual(comoFica);
          expect((await planejar()).previa.avisos).toContain(cobre);
          // posto o titular à mão, o aviso sai
          await api.banco.query("update alocacao set origem = 'manual' where escala_id = $1 and militar_id = $2 and data = $3::date", [escala, militar.ROCHA, d1]);
          expect((await planejar()).previa.avisos).not.toContain(cobre);
        } finally {
          await desfazer();
        }
      }
    }
  });

  it('a reserva arrastada à mão para a vaga do titular que nunca se afastou: ele entra sem função, e não fica de fora', async () => {
    await gravar([['ROCHA', praia, vigia, [], 'DIAS']]);
    // o arrastar à mão não muda a origem: a alocação continua sendo da pré-escala
    const id = await inserir(api.banco, 'alocacao', { militar_id: militar.DIAS, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: d1, guarnicao_id: praia, funcao_id: vigia, origem: 'pre_escala' });
    try {
      const { novas } = await planejar();
      expect(no(novas, d1, turnoA).find((x) => x[0] === 'ROCHA')).toEqual(['ROCHA', null, null]);
    } finally {
      await api.banco.query('delete from alocacao where id = $1', [id]);
      await desfazer();
    }
  });

  it('a reserva posta à mão na vaga do titular não segura o titular fora', async () => {
    await gravar([['ROCHA', praia, vigia, [], 'DIAS']]);
    const id = await inserir(api.banco, 'alocacao', { militar_id: militar.DIAS, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: d1, guarnicao_id: praia, funcao_id: vigia, origem: 'manual' });
    try {
      const { novas, previa } = await planejar();
      expect(no(novas, d1, turnoA).find((x) => x[0] === 'ROCHA')).toEqual(['ROCHA', null, null]);
      expect(previa.avisos.join(' ')).not.toContain('não está mais afastado');
    } finally {
      await api.banco.query('delete from alocacao where id = $1', [id]);
      await desfazer();
    }
  });

  it('a escala publicada recebe a troca e entra em retificação', async () => {
    await comAtestado(async () => {
      await gerar();
      expect(semMim(await no2(turnoA))).toEqual([['DIAS', 'PRAIA', 'vigia', 0]]);
      const escalaDoMes = (await (await api.pedir('escalante', 'GET', `/api/escalas/${escala}/mes/${mes}`)).json()) as { estado: { emRetificacao: boolean } };
      expect(escalaDoMes.estado.emRetificacao).toBe(true);
    }, async () => {
      await api.banco.query("insert into escala_estado (escala_id, unidade_id, mes, estado) values ($1, $2, $3::date, 'publicada')", [escala, api.ids.secao, `${mes}-01`]);
    });
  });
});

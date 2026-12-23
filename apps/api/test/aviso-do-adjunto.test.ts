import { somarMeses } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Consulta } from '../src/banco/banco.ts';
import { avisoDoAdjunto } from '../src/escala/adjunto-do-dia.ts';
import { hojeRecife } from '../src/datas.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';

// 6.163 (RN-139, decisão 4): ao escalar à mão, no mesmo dia e em qualquer serviço menos o expediente, uma praça mais antiga que o adjunto de dia, a resposta traz o aviso, sem travar.
// Cenário fictício (D7): o "Graduado de dia" é a função do adjunto (do 2º GB, herdada pela seção); o SD ROCHA é o graduado de dia (Pronto A, na guarnição GD); o PJES "Operação" (10h–18h)
// tem cota. CB LIMA é mais antigo que ele; SD NOVATO, mais moderno; 2º TEN TENENTE é oficial (QOC).
let api: ApiDeTeste;
let escala: string;
let pronto: { id: string; turno: string };
let operacao: { id: string; turno: string };
let expediente: { id: string; turno: string };
let gd: string;
let graduado: string;
const militar: Record<string, string> = {};
const atual = hojeRecife().slice(0, 7);
const mes = somarMeses(atual, 1);
const dia = (n: number) => `${mes}-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;

let seq = 0;
async function criarMilitar(nome: string, o: { posto: string; antiguidade: number; quadro?: string; jornada?: 'pronto' | 'adm' }) {
  seq++;
  const posto = (await api.banco.query<{ id: string }>('select id from posto_grad where sigla = $1', [o.posto])).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `10${String(6400 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: true, antiguidade: o.antiguidade, de_teste: true });
  const quadro = o.quadro ? (await api.banco.query<{ id: string }>('select id from quadro where sigla = $1', [o.quadro])).rows[0]!.id : null;
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, jornada: o.jornada ?? 'pronto', desde: `${atual}-01`, situacao_id: await situacaoDoMilitar(api.banco, 'Ativa'), quadro_id: quadro });
}
const escalar = (nome: string, data: string, extra: Record<string, unknown> = {}) =>
  api.pedir('escalante', 'POST', `/api/escalas/${escala}/alocacoes`, { militarId: militar[nome], data, turnoId: operacao.turno, guarnicaoId: null, funcaoId: null, ...extra });

beforeAll(async () => {
  api = await montarApi();
  graduado = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Graduado de dia' });
  expect((await api.pedir('gestorGb', 'PUT', `/api/unidades/${api.ids.gb}/funcao-do-adjunto`, { funcaoAdjuntoId: graduado })).status).toBe(200);
  const servico = async (nome: string, tipo: string, inicio: string, fim: string, tira = false) => {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B', tira_do_expediente: tira });
    return { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio, fim }) };
  };
  pronto = await servico('Pronto', 'ordinario', '08:00', '20:00');
  // o PJES tira do expediente: escalar por cima dele é o caminho que resolve o choque
  operacao = await servico('Operação', 'pjes', '10:00', '18:00', true);
  expediente = await servico('Expediente', 'ordinario', '08:00', '16:00');
  gd = ((await (await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, { nome: 'GD', vigencia: atual, versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: graduado, minimo: 1, maximo: 1, cnhExigida: null }] } })).json()) as { id: string }).id;
  escala = ((await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [pronto.id, operacao.id] })).status).toBe(200);
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/${mes}`, { itens: [{ guarnicaoId: gd, inicio: '08:00', fim: '20:00' }] })).status).toBe(200);
  expect((await api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes, servicoId: operacao.id, quantidade: 50, prioridade: 1 })).status).toBe(201);
  await criarMilitar('ROCHA', { posto: 'SD', antiguidade: 5 });
  await criarMilitar('LIMA', { posto: 'CB', antiguidade: 9 });
  await criarMilitar('NOVATO', { posto: 'SD', antiguidade: 50 });
  await criarMilitar('TENENTE', { posto: '2º TEN', antiguidade: 1, quadro: 'QOC', jornada: 'adm' });
  await criarMilitar('ADMIN', { posto: 'CB', antiguidade: 8, jornada: 'adm' });
  // o SD ROCHA é o graduado de dia nos dias 3, 4 e 5
  for (const d of [3, 4, 5]) await inserir(api.banco, 'alocacao', { militar_id: militar.ROCHA, escala_id: escala, servico_id: pronto.id, turno_id: pronto.turno, data: dia(d), origem: 'manual', guarnicao_id: gd, funcao_id: graduado });
});
afterAll(async () => {
  await api.fechar();
});

describe('o aviso ao escalar à mão (decisão 4)', () => {
  it('a praça mais antiga que o graduado de dia, num PJES do mesmo dia: a resposta traz o aviso com o nome da função cadastrada, e a alocação é gravada', async () => {
    const r = await escalar('LIMA', dia(3));
    expect(r.status).toBe(201);
    const corpo = (await r.json()) as { aviso?: string; alocacaoId?: string };
    expect(corpo.aviso).toBe('CB LIMA é mais antigo que o graduado de dia (SD ROCHA).');
    expect(corpo.alocacaoId).toBeTruthy();
  });

  it('o mais moderno que o graduado de dia: sem aviso', async () => {
    const corpo = (await (await escalar('NOVATO', dia(3))).json()) as { aviso?: string };
    expect(corpo).not.toHaveProperty('aviso');
  });

  it('o dia sem adjunto escalado: sem aviso', async () => {
    const corpo = (await (await escalar('LIMA', dia(10))).json()) as { aviso?: string };
    expect(corpo).not.toHaveProperty('aviso');
  });

  it('tirando do expediente para escalar (o caminho que resolve o choque): a resposta traz o aviso também', async () => {
    await inserir(api.banco, 'alocacao', { militar_id: militar.ADMIN, escala_id: null, unidade_id: api.ids.secao, servico_id: expediente.id, turno_id: expediente.turno, data: dia(4), origem: 'pre_escala' });
    const r = await escalar('ADMIN', dia(4), { resolverChoque: { expediente: true } });
    expect(r.status).toBe(201);
    expect(((await r.json()) as { aviso?: string }).aviso).toBe('CB ADMIN é mais antigo que o graduado de dia (SD ROCHA).');
  });
});

describe('quem não dispara o aviso (Review Focus 4)', () => {
  it('o oficial (QOC) não conta: sem aviso', async () => {
    expect(await avisoDoAdjunto(api.banco, api.ids.secao, dia(5), militar.TENENTE!, operacao.turno)).toBeNull();
  });

  it('o serviço que acabou de entrar é o expediente: sem aviso', async () => {
    expect(await avisoDoAdjunto(api.banco, api.ids.secao, dia(5), militar.LIMA!, expediente.turno)).toBeNull();
  });

  it('6.300: o expediente é o Serviço Administrativo, e não o nome: renomeado o Expediente, continua sem aviso', async () => {
    await api.banco.query('alter table servico disable trigger servico_fixo');
    await api.banco.query("update servico set nome = 'Expediente Adm' where id = $1", [expediente.id]);
    await api.banco.query('alter table servico enable trigger servico_fixo');
    try {
      expect(await avisoDoAdjunto(api.banco, api.ids.secao, dia(5), militar.LIMA!, expediente.turno)).toBeNull();
    } finally {
      await api.banco.query('alter table servico disable trigger servico_fixo');
      await api.banco.query("update servico set nome = 'Expediente' where id = $1", [expediente.id]);
      await api.banco.query('alter table servico enable trigger servico_fixo');
    }
  });

  it('o próprio adjunto: sem aviso', async () => {
    expect(await avisoDoAdjunto(api.banco, api.ids.secao, dia(5), militar.ROCHA!, operacao.turno)).toBeNull();
  });

  it('a mesma pessoa e o mesmo dia, num serviço que não é o expediente: o aviso sai', async () => {
    expect(await avisoDoAdjunto(api.banco, api.ids.secao, dia(5), militar.LIMA!, operacao.turno)).toBe('CB LIMA é mais antigo que o graduado de dia (SD ROCHA).');
  });
});

// 6.202 (item 172): a unidade do aviso é a da lotação do militar no dia quando ela é a de quem lança ou está abaixo dela (a Grade de cima lança quem é das seções); nos outros casos, a de quem lança
describe('de que unidade é o graduado de dia do aviso', () => {
  const deFora = async (nome: string, matricula: string, lotacao: string | null) => {
    const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'CB'")).rows[0]!.id;
    const id = await inserir(api.banco, 'militar', { matricula, posto_grad_id: posto, nome_guerra: nome, antiguidade: 1, de_teste: true });
    if (lotacao) await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: lotacao, jornada: 'pronto', desde: `${atual}-01`, situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
    return id;
  };
  const outraSecao = async () => (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  const frase = (quem: string) => `CB ${quem} é mais antigo que o graduado de dia (SD ROCHA).`;

  it('lançado pela unidade de cima, o militar da seção é comparado com o graduado de dia da seção dele', async () => {
    expect(await avisoDoAdjunto(api.banco, api.ids.gb, dia(5), militar.LIMA!, operacao.turno)).toBe(frase('LIMA'));
  });

  it('a seção do militar sem graduado de dia escalado não dá aviso, lançado de cima', async () => {
    const id = await deFora('SEMGRADUADO', '106490-0', await outraSecao());
    expect(await avisoDoAdjunto(api.banco, api.ids.gb, dia(5), id, operacao.turno)).toBeNull();
  });

  it('o militar de outra seção, de uma unidade de cima ou sem lotação é comparado com o graduado de quem lança', async () => {
    for (const [nome, matricula, lotacao] of [['DEOUTRA', '106491-1', await outraSecao()], ['DECIMA', '106492-2', api.ids.gb], ['SEMLOTACAO', '106493-3', null]] as const) {
      const id = await deFora(nome, matricula, lotacao);
      expect(await avisoDoAdjunto(api.banco, api.ids.secao, dia(5), id, operacao.turno), nome).toBe(frase(nome));
    }
  });
});

// 6.163.1, Tarefa 1: o mesmo aviso, com menos idas ao banco (eram umas 9 a cada lançamento)
describe('o aviso do adjunto vai pouco ao banco (6.163.1)', () => {
  const contada = () => {
    const vistas: string[] = [];
    const c: Consulta = { exec: (sql) => api.banco.exec(sql), query: (sql, params) => { vistas.push(sql); return api.banco.query(sql, params); } } as Consulta;
    return { c, vistas };
  };

  it('o caso que devolve a frase: a mesma frase, em no máximo 5 consultas (o turno e o serviço; a cadeia e a config; o adjunto com a função; os dois militares)', async () => {
    const { c, vistas } = contada();
    const aviso = await avisoDoAdjunto(c, api.ids.secao, dia(5), militar.LIMA!, operacao.turno);
    expect(aviso).toBe('CB LIMA é mais antigo que o graduado de dia (SD ROCHA).');
    expect(vistas.length, vistas.map((v) => v.replace(/\s+/g, ' ').slice(0, 60)).join('\n')).toBeLessThanOrEqual(5);
  });

  it('o expediente, o dia sem adjunto e o mais moderno seguem sem aviso, e sem mais consultas que o caso da frase', async () => {
    const { c, vistas } = contada();
    expect(await avisoDoAdjunto(c, api.ids.secao, dia(5), militar.ADMIN!, expediente.turno)).toBeNull();
    expect(vistas.length).toBe(1); // o expediente para na primeira consulta
    expect(await avisoDoAdjunto(c, api.ids.secao, dia(11), militar.LIMA!, operacao.turno)).toBeNull();
    expect(await avisoDoAdjunto(c, api.ids.secao, dia(5), militar.NOVATO!, operacao.turno)).toBeNull();
    expect(vistas.length).toBeLessThanOrEqual(1 + 4 + 5);
  });
});

// 6.163.1, Tarefa 2: o serviço lançado sem escala (o painel da Grade, 6.106) também traz o aviso; o expediente que volta por essa rota, não (Review Focus 2)
describe('o aviso no serviço sem escala (6.163.1)', () => {
  const semEscala = (nome: string, data: string, turnoId: string) => api.pedir('escalante', 'POST', `${secao()}/alocacoes-sem-escala`, { militarId: militar[nome], data, turnoId });
  let sobreaviso: { id: string; turno: string };

  beforeAll(async () => {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Sobreaviso', tipo: 'ordinario', cor: '#555555', sem_escala: true });
    sobreaviso = { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio: '21:00', fim: '23:00' }) };
    await api.banco.query('update servico set sem_escala = true where id = $1', [expediente.id]);
  });

  it('um CB lançado sem escala num dia em que um SD é o graduado de dia: a resposta traz o aviso, e a alocação é gravada', async () => {
    const r = await semEscala('LIMA', dia(5), sobreaviso.turno);
    expect(r.status).toBe(201);
    const corpo = (await r.json()) as { alocacaoId: string; aviso?: string };
    expect(corpo.aviso).toBe('CB LIMA é mais antigo que o graduado de dia (SD ROCHA).');
    expect((await api.banco.query('select 1 from alocacao where id = $1', [corpo.alocacaoId])).rows).toHaveLength(1);
  });

  it('o mais moderno, ou o dia sem graduado de dia: sem aviso', async () => {
    expect(await (await semEscala('NOVATO', dia(5), sobreaviso.turno)).json()).not.toHaveProperty('aviso');
    expect(await (await semEscala('LIMA', dia(12), sobreaviso.turno)).json()).not.toHaveProperty('aviso');
  });

  it('o Expediente lançado sem escala (o que volta depois de tirado) não avisa, mesmo para quem é mais antigo (Review Focus 2)', async () => {
    const r = await semEscala('ADMIN', dia(5), expediente.turno);
    expect(r.status).toBe(201);
    expect(await r.json()).not.toHaveProperty('aviso');
  });
});

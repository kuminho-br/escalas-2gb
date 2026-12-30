import type { ConferenciaDaPermuta, Permuta } from 'contratos';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { inserir } from './banco-teste.ts';
import { antesDasPermutas } from '../src/permutas/antes-das-permutas.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.324 (RN-87): uma chave por restrição das permutas. Todas nascem desligadas; ligada, a regra não barra e a permuta passa com um aviso ao gestor, guardado nela. Cenário fictício (D7), dezembro de 2026,
// na 1ª SB: Pronto (A 08–20, B 20–08, C 08–14; só do Pronto), JES (PJES, A 08–20) e Bioma (diária, A 08–16 e C 16–00); guarnição ABT (Motorista CNH D; Combatente). Cada caso cria os militares dele.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

let api: ApiDeTeste;
let escala: string;
let abt: string;
let motorista: string;
let combatente: string;
let sd: string;
let tipoAfastamento: string;
const servico: Record<string, { id: string; a: string; b?: string; c?: string }> = {};
const militar: Record<string, string> = {};
const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;

const servicoComTurnos = async (nome: string, tipo: string, turnos: [string, string, string][], extra: Record<string, unknown> = {}) => {
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B', ...extra });
  const ids: Record<string, string> = {};
  for (const [letra, inicio, fim] of turnos) ids[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
  servico[nome] = { id, a: ids.a!, b: ids.b, c: ids.c };
};
type Letra = 'a' | 'b' | 'c';
const alocar = (nome: string, servicoNome: string, letra: Letra, data: string, funcao: string | null = null) =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome], escala_id: escala, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]![letra]!, data,
    guarnicao_id: funcao ? abt : null, funcao_id: funcao, origem: 'manual',
  });
let seq = 0;
async function criar(nome: string, extra: { cnh?: string[]; jes?: boolean; jornada?: 'pronto' | 'adm'; unidadeId?: string } = {}) {
  seq++;
  const id = await inserir(api.banco, 'militar', { matricula: `109${100 + seq}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, motorista: (extra.cnh ?? []).length > 0, cnh: extra.cnh ?? [], voluntario_pjes: extra.jes ?? false, de_teste: true });
  militar[nome] = id;
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: extra.unidadeId ?? api.ids.secao, jornada: extra.jornada ?? 'pronto', desde: '2026-10-01' });
  return id;
}
const afastar = (nome: string, inicio: string, fim = inicio) => inserir(api.banco, 'afastamento', { militar_id: militar[nome], tipo_afastamento_id: tipoAfastamento, inicio, fim });

const registrar = (a: string, b: string, extra: object = {}, quem: Quem = 'gestorGb') => api.pedir(quem, 'POST', '/api/permutas', { alocacaoA: a, alocacaoB: b, motivo: 'Troca combinada entre os dois', ...extra });
const decidir = (id: string, acao: 'autorizar' | 'desfazer', corpo: object = {}) => api.pedir('gestorGb', 'POST', `/api/permutas/${id}/${acao}`, corpo);
const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;
const posicao = async (id: string) => (await api.banco.query<{ militar_id: string; guarnicao_id: string | null; funcao_id: string | null }>('select militar_id, guarnicao_id, funcao_id from alocacao where id = $1', [id])).rows[0]!;
const donoDe = async (id: string) => (await posicao(id)).militar_id;
const chaves = new Set<string>();
const mudar = async (chave: string, valor: 'true' | 'false', vigencia = '2026-12', unidade = secao()) => {
  chaves.add(chave);
  expect((await api.pedir('admin', 'POST', `${unidade}/parametros`, { chave, valor, vigencia })).status).toBe(201);
};
const ligar = (chave: string, vigencia = '2026-12') => mudar(chave, 'true', vigencia);

beforeAll(async () => {
  api = await montarApi();
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  await servicoComTurnos('Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00'], ['C', '08:00', '14:00']], { quem_tira: 'pronto' });
  await servicoComTurnos('JES', 'pjes', [['A', '08:00', '20:00']]);
  await servicoComTurnos('Bioma', 'diaria', [['A', '08:00', '16:00'], ['C', '16:00', '00:00']]);
  const g = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: '2026-11',
    versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: 'D' }, { funcaoId: combatente, minimo: 1, maximo: 3, cnhExigida: null }] },
  });
  abt = (await g.json()).id;
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.Pronto!.id, servico.JES!.id, servico.Bioma!.id] })).status).toBe(200);
  for (const mes of ['2026-11', '2026-12', '2027-01']) {
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/${mes}`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }, { guarnicaoId: abt, inicio: '20:00', fim: '08:00' }] })).status).toBe(200);
  }
  sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  tipoAfastamento = (await api.banco.query<{ id: string }>('select id from tipo_afastamento limit 1')).rows[0]!.id;
});
afterEach(async () => {
  // as chaves voltam ao padrão (desligadas) para o próximo caso, em qualquer vigência
  await api.banco.query('delete from parametro where chave = any($1::text[])', [[...chaves]]);
  chaves.clear();
});
afterAll(async () => {
  await api.fechar();
});

type Caso = { chave: string; recusa: string; aviso: string; monta: () => Promise<[string, string]> };
const casos: Caso[] = [
  {
    chave: 'PERMUTA_DURACOES_DIFERENTES', recusa: 'Os dois serviços precisam ter a mesma duração.', aviso: 'Os serviços têm durações diferentes (12 h e 6 h).',
    monta: async () => {
      await criar('DUR1');
      await criar('DUR2');
      return [await alocar('DUR1', 'Pronto', 'a', dia(5)), await alocar('DUR2', 'Pronto', 'c', dia(6))];
    },
  },
  {
    chave: 'PERMUTA_COM_ACUMULO', recusa: 'Tire os acúmulos na escala antes de permutar.', aviso: 'O acúmulo de funções vai junto para quem assume.',
    monta: async () => {
      await criar('ACU1');
      await criar('ACU2', { cnh: ['D'] });
      const a1 = await alocar('ACU1', 'Pronto', 'a', dia(7), combatente);
      await api.banco.query('insert into alocacao_acumulo (alocacao_id, guarnicao_id, funcao_id) values ($1, $2, $3)', [a1, abt, motorista]);
      return [a1, await alocar('ACU2', 'Pronto', 'a', dia(8), combatente)];
    },
  },
  {
    chave: 'PERMUTA_MESES_DIFERENTES', recusa: 'Não há permuta entre meses diferentes.', aviso: 'Serviços de meses diferentes (dezembro e janeiro).',
    monta: async () => {
      await criar('MES1');
      await criar('MES2');
      return [await alocar('MES1', 'Pronto', 'a', dia(31)), await alocar('MES2', 'Pronto', 'a', '2027-01-02')];
    },
  },
  {
    chave: 'PERMUTA_RELEVAR_AFASTAMENTO', recusa: 'Não dá para registrar: SD AFA1 está afastado nesse dia.', aviso: 'SD AFA1 assume o serviço Pronto mesmo assim: afastado.',
    monta: async () => {
      await criar('AFA0');
      await criar('AFA1');
      await afastar('AFA1', dia(9));
      return [await alocar('AFA0', 'Pronto', 'a', dia(9)), await alocar('AFA1', 'Pronto', 'a', dia(10))];
    },
  },
  {
    chave: 'PERMUTA_RELEVAR_CNH', recusa: 'Não dá para registrar: SD CNH1 não pode assumir o serviço: sem a CNH exigida.', aviso: 'SD CNH1 assume o serviço Pronto mesmo assim: sem a CNH exigida.',
    monta: async () => {
      await criar('CNH0', { cnh: ['D'] });
      await criar('CNH1');
      return [await alocar('CNH0', 'Pronto', 'a', dia(11), motorista), await alocar('CNH1', 'Pronto', 'a', dia(12), motorista)];
    },
  },
  {
    chave: 'PERMUTA_RELEVAR_VOLUNTARIO_PJES', recusa: 'Não dá para registrar: SD VOL1 não tem o cadastro de voluntário PJES, que o serviço JES exige.', aviso: 'SD VOL1 assume o serviço JES mesmo assim: não é voluntário PJES.',
    monta: async () => {
      await criar('VOL0', { jes: true });
      await criar('VOL1');
      return [await alocar('VOL0', 'JES', 'a', dia(13)), await alocar('VOL1', 'JES', 'a', dia(14))];
    },
  },
  {
    chave: 'PERMUTA_RELEVAR_DIARIA_UNICA', recusa: 'Não dá para registrar: SD DIA1 não pode assumir o serviço: já tem uma diária neste dia.', aviso: 'SD DIA1 assume o serviço Bioma mesmo assim: já tem uma diária neste dia.',
    monta: async () => {
      await criar('DIA1');
      await criar('DIA2');
      const a1 = await alocar('DIA1', 'Bioma', 'a', dia(15));
      await alocar('DIA1', 'Bioma', 'c', dia(16));
      return [a1, await alocar('DIA2', 'Bioma', 'a', dia(16))];
    },
  },
  {
    chave: 'PERMUTA_RELEVAR_DESCANSO_PJES', recusa: 'Não dá para registrar: SD DES2 não pode assumir o serviço: menos de 12h de descanso depois do PJES.', aviso: 'SD DES2 assume o serviço Pronto mesmo assim: menos de 12h de descanso depois do PJES.',
    monta: async () => {
      await criar('DES1');
      await criar('DES2', { jes: true });
      // o DES2 tem o JES das 08h às 20h do dia 17 e leva o Pronto B das 20h do mesmo dia: fica sem o descanso depois do PJES
      await alocar('DES2', 'JES', 'a', dia(17));
      return [await alocar('DES1', 'Pronto', 'b', dia(17)), await alocar('DES2', 'Pronto', 'a', dia(19))];
    },
  },
  {
    chave: 'PERMUTA_RELEVAR_JORNADA', recusa: 'Não dá para registrar: SD JOR2 não pode assumir o serviço: este serviço é só para militar do Pronto.', aviso: 'SD JOR2 assume o serviço Pronto mesmo assim: este serviço é só para militar do Pronto.',
    monta: async () => {
      await criar('JOR1');
      await criar('JOR2', { jornada: 'adm' });
      return [await alocar('JOR1', 'Pronto', 'a', dia(21)), await alocar('JOR2', 'Pronto', 'a', dia(20))];
    },
  },
];

describe('com as chaves desligadas (o padrão), as recusas são as de hoje', () => {
  it.each(casos)('$chave desligada: recusa com a frase de hoje', async (c) => {
    const [a1, a2] = await c.monta();
    const r = await registrar(a1, a2);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe(c.recusa);
    // a conferência do painel diz o mesmo, sem gravar
    const conferida = (await (await api.pedir('gestorGb', 'POST', '/api/permutas/conferir', { alocacaoA: a1, alocacaoB: a2 })).json()) as ConferenciaDaPermuta;
    expect(conferida).toMatchObject({ pode: false, recusa: c.recusa });
  });
});

describe('cada chave ligada: a regra não barra e o gestor recebe o aviso', () => {
  it.each(casos)('$chave ligada: registra e autoriza, e o aviso fica na permuta', async (c) => {
    const [a1, a2] = await c.monta();
    const antes = [await donoDe(a1), await donoDe(a2)];
    await ligar(c.chave);
    const conferida = (await (await api.pedir('gestorGb', 'POST', '/api/permutas/conferir', { alocacaoA: a1, alocacaoB: a2 })).json()) as ConferenciaDaPermuta;
    expect(conferida).toMatchObject({ pode: true });
    expect(conferida.avisos).toContain(c.aviso);
    const r = await registrar(a1, a2, { comoGestor: 'autorizar' });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    const p = (await r.json()) as Permuta;
    expect(p.situacao).toBe('autorizada');
    expect(p.avisos).toContain(c.aviso);
    // o aviso fica guardado na permuta e é o que o gestor lê depois
    expect((await api.banco.query<{ aviso: string }>('select aviso from permuta where id = $1', [p.id])).rows[0]!.aviso.split('\n')).toContain(c.aviso);
    expect([await donoDe(a1), await donoDe(a2)]).toEqual([antes[1], antes[0]]);
  });

  it('a chave ligada sem a regra barrando não põe aviso nenhum', async () => {
    await criar('SEM1');
    await criar('SEM2');
    await ligar('PERMUTA_DURACOES_DIFERENTES');
    await ligar('PERMUTA_RELEVAR_AFASTAMENTO');
    const r = await registrar(await alocar('SEM1', 'Pronto', 'a', dia(2)), await alocar('SEM2', 'Pronto', 'a', dia(3)), { comoGestor: 'autorizar' });
    expect(r.status).toBe(201);
    expect(((await r.json()) as Permuta).avisos).toEqual([]);
  });

  it('com acúmulo: o acúmulo fica com quem assume', async () => {
    const [a1, a2] = await casos.find((c) => c.chave === 'PERMUTA_COM_ACUMULO')!.monta();
    await ligar('PERMUTA_COM_ACUMULO');
    expect((await registrar(a1, a2, { comoGestor: 'autorizar' })).status).toBe(201);
    expect((await donoDe(a1))).toBe(militar.ACU2);
    expect((await api.banco.query('select 1 from alocacao_acumulo where alocacao_id = $1 and funcao_id = $2', [a1, motorista])).rows).toHaveLength(1);
  });

  it('com acúmulo, quem assume precisa da CNH da função acumulada: sem ela é recusado, e com PERMUTA_RELEVAR_CNH passa com aviso (I3)', async () => {
    await criar('AC1');
    await criar('AC2');
    const a1 = await alocar('AC1', 'Pronto', 'a', dia(3), combatente);
    // o AC1 acumula a vaga de Motorista (CNH D); o AC2 não tem CNH
    await api.banco.query('insert into alocacao_acumulo (alocacao_id, guarnicao_id, funcao_id) values ($1, $2, $3)', [a1, abt, motorista]);
    const a2 = await alocar('AC2', 'Pronto', 'a', dia(4), combatente);
    await ligar('PERMUTA_COM_ACUMULO');
    const barrada = await registrar(a1, a2);
    expect(barrada.status).toBe(409);
    expect(await erro(barrada)).toBe('Não dá para registrar: SD AC2 não pode assumir o acúmulo de Motorista: sem a CNH exigida.');
    await ligar('PERMUTA_RELEVAR_CNH');
    const ok = await registrar(a1, a2, { comoGestor: 'autorizar' });
    expect(ok.status, JSON.stringify(await ok.clone().json())).toBe(201);
    expect(((await ok.json()) as Permuta).avisos).toContain('SD AC2 assume o acúmulo de Motorista mesmo assim: sem a CNH exigida.');
  });

  it('com acúmulo e funções diferentes, quem entraria sem função não fica com o acúmulo: recusado (I3)', async () => {
    await criar('SF1');
    await criar('SF2', { cnh: ['D'] });
    // o SF1 (sem CNH) assumiria a vaga de Motorista do SF2, ficaria sem função, e o serviço do SF2 tem acúmulo
    const a1 = await alocar('SF1', 'Pronto', 'a', dia(5), combatente);
    const a2 = await alocar('SF2', 'Pronto', 'a', dia(6), motorista);
    await api.banco.query('insert into alocacao_acumulo (alocacao_id, guarnicao_id, funcao_id) values ($1, $2, $3)', [a2, abt, combatente]);
    await ligar('PERMUTA_FUNCOES_DIFERENTES');
    await ligar('PERMUTA_COM_ACUMULO');
    const r = await registrar(a1, a2);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Não dá para registrar: SD SF1 entraria sem função e o serviço tem acúmulo. Tire o acúmulo antes.');
  });

  it('o PDF e o ESE mostram quem tinha o serviço antes da permuta, também com acúmulo; o acúmulo posto depois vale como está (I2)', async () => {
    const [a1, a2] = await casos.find((c) => c.chave === 'PERMUTA_COM_ACUMULO')!.monta();
    await ligar('PERMUTA_COM_ACUMULO');
    // o relógio do banco de teste segue o relógio falso: a autorização e o acúmulo de depois ficam em horas diferentes
    vi.setSystemTime(new Date('2026-11-17T15:05:00Z'));
    expect((await registrar(a1, a2, { comoGestor: 'autorizar' })).status).toBe(201);
    // o acúmulo já existia na autorização: a alocação volta ao dono de antes, como a outra
    expect([...(await antesDasPermutas(api.banco, [a1, a2])).keys()].sort()).toEqual([a1, a2].sort());
    // o acúmulo que o gestor põe depois da autorização é mudança dele: essa alocação vale como está (C3)
    vi.setSystemTime(new Date('2026-11-17T15:10:00Z'));
    await api.banco.query('insert into alocacao_acumulo (alocacao_id, guarnicao_id, funcao_id) values ($1, $2, $3)', [a2, abt, combatente]);
    expect([...(await antesDasPermutas(api.banco, [a1, a2])).keys()]).toEqual([a1]);
    vi.setSystemTime(new Date('2026-11-17T15:00:00Z'));
  });

  it('CNH relevada: quem assume fica na vaga mesmo com funções diferentes (G3)', async () => {
    await criar('G3A');
    await criar('G3M', { cnh: ['D'] });
    const a1 = await alocar('G3A', 'Pronto', 'a', dia(23), combatente);
    const a2 = await alocar('G3M', 'Pronto', 'a', dia(24), motorista);
    await ligar('PERMUTA_FUNCOES_DIFERENTES');
    // sem a chave da CNH, quem não a tem entra sem função (como hoje)
    const sem = (await (await api.pedir('gestorGb', 'POST', '/api/permutas/conferir', { alocacaoA: a1, alocacaoB: a2 })).json()) as ConferenciaDaPermuta;
    expect(sem).toMatchObject({ pode: true, avisos: ['SD G3A entra no turno sem função: Sem a CNH exigida.'] });
    await ligar('PERMUTA_RELEVAR_CNH');
    const r = await registrar(a1, a2, { comoGestor: 'autorizar' });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    expect(((await r.json()) as Permuta).avisos).toEqual(['SD G3A assume o serviço Pronto mesmo assim: sem a CNH exigida.']);
    expect(await posicao(a2)).toEqual({ militar_id: militar.G3A, guarnicao_id: abt, funcao_id: motorista });
    expect(await posicao(a1)).toEqual({ militar_id: militar.G3M, guarnicao_id: abt, funcao_id: combatente });
  });
});

describe('o que uma chave ligada não esconde', () => {
  it('o afastado com choque de horário continua recusado pelo choque (Review Focus 2)', async () => {
    await criar('CHO1');
    await criar('CHO2');
    await afastar('CHO2', dia(9));
    const a1 = await alocar('CHO1', 'Pronto', 'a', dia(9));
    const a2 = await alocar('CHO2', 'Pronto', 'a', dia(10));
    // o CHO2 já tem o Pronto das 08h às 14h do dia 9, que se sobrepõe ao das 08h às 20h
    await alocar('CHO2', 'Pronto', 'c', dia(9));
    await ligar('PERMUTA_RELEVAR_AFASTAMENTO');
    const r = await registrar(a1, a2);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Não dá para registrar: SD CHO2 não pode assumir o serviço: choque de horário.');
    expect(await donoDe(a1)).toBe(militar.CHO1);
  });

  it('o já escalado no mesmo horário não tem chave', async () => {
    await criar('FIX1');
    await criar('FIX2', { jes: true });
    const a1 = await alocar('FIX1', 'Pronto', 'a', dia(2));
    const a2 = await alocar('FIX2', 'Pronto', 'a', dia(3));
    // o FIX2 já tem o JES das 08h às 20h do dia 2, o mesmo horário do Pronto que ele assumiria
    await alocar('FIX2', 'JES', 'a', dia(2));
    for (const c of casos) await ligar(c.chave);
    const r = await registrar(a1, a2);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Não dá para registrar: SD FIX2 já está escalado nesse horário.');
  });
});

describe('a vigência e a herança das chaves', () => {
  it('a chave só vale a partir do mês da vigência', async () => {
    const [a1, a2] = await casos.find((c) => c.chave === 'PERMUTA_DURACOES_DIFERENTES')!.monta();
    await ligar('PERMUTA_DURACOES_DIFERENTES', '2027-01');
    const r = await registrar(a1, a2);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Os dois serviços precisam ter a mesma duração.');
  });

  it('entre meses, as chaves valem pelo mês do serviço mais cedo (G1)', async () => {
    const [a1, a2] = await casos.find((c) => c.chave === 'PERMUTA_MESES_DIFERENTES')!.monta();
    // ligada só em janeiro: o serviço mais cedo é de dezembro, e a chave ainda não vale
    await ligar('PERMUTA_MESES_DIFERENTES', '2027-01');
    expect((await registrar(a1, a2)).status).toBe(409);
    await ligar('PERMUTA_MESES_DIFERENTES', '2026-12');
    const ok = await registrar(a1, a2, { comoGestor: 'so-registrar' });
    expect(ok.status, JSON.stringify(await ok.clone().json())).toBe(201);
    // o número é o do ano do serviço mais cedo, e a permuta fica no mês dele
    expect(await ok.json()).toMatchObject({ numero: expect.stringMatching(/\/2026$/) });
    expect((await api.banco.query<{ mes: string }>("select to_char(mes, 'YYYY-MM') as mes from permuta order by registrada_em desc limit 1")).rows[0]!.mes).toBe('2026-12');
  });

  it('a chave ligada na unidade de cima vale na seção (herdada)', async () => {
    const [a1, a2] = await casos.find((c) => c.chave === 'PERMUTA_DURACOES_DIFERENTES')!.monta();
    await mudar('PERMUTA_DURACOES_DIFERENTES', 'true', '2026-12', `/api/unidades/${api.ids.gb}`);
    const r = await registrar(a1, a2, { comoGestor: 'autorizar' });
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
  });
});

describe('desfazer com a chave desligada depois da autorização', () => {
  it('o Desfazer lê a chave do dia do desfazer: desligada, recusa quem volta afastado; ligada, desfaz (Review Focus 3)', async () => {
    await criar('DEF0');
    await criar('DEF1');
    await afastar('DEF1', dia(9));
    const a1 = await alocar('DEF0', 'Pronto', 'a', dia(9));
    const a2 = await alocar('DEF1', 'Pronto', 'a', dia(10));
    await ligar('PERMUTA_RELEVAR_AFASTAMENTO');
    const p = (await (await registrar(a1, a2, { comoGestor: 'autorizar' })).json()) as Permuta;
    expect(p.situacao).toBe('autorizada');
    // o DEF1, que assumiu afastado o dia 9, passa a estar afastado também no dia 10, para onde o Desfazer o devolve
    await afastar('DEF1', dia(10));
    // com a chave ainda ligada, o Desfazer devolve o DEF1 ao serviço, mesmo afastado
    const conferidoLigada = (await (await api.pedir('gestorGb', 'POST', `/api/permutas/${p.id}/desfazer/conferir`, {})).json()) as { pode: boolean };
    expect(conferidoLigada.pode).toBe(true);
    await mudar('PERMUTA_RELEVAR_AFASTAMENTO', 'false');
    const conferidoDesligada = (await (await api.pedir('gestorGb', 'POST', `/api/permutas/${p.id}/desfazer/conferir`, {})).json()) as { pode: boolean; motivo: string };
    expect(conferidoDesligada).toEqual({ pode: false, motivo: 'SD DEF1 não pode voltar ao serviço: está afastado nesse dia.' });
    const recusado = await decidir(p.id, 'desfazer');
    expect(recusado.status).toBe(409);
    expect(await erro(recusado)).toBe('SD DEF1 não pode voltar ao serviço: está afastado nesse dia.');
    expect(await donoDe(a1)).toBe(militar.DEF1);
    await mudar('PERMUTA_RELEVAR_AFASTAMENTO', 'true');
    const feito = await decidir(p.id, 'desfazer');
    expect(feito.status, JSON.stringify(await feito.clone().json())).toBe(200);
    expect(await donoDe(a1)).toBe(militar.DEF0);
    expect(await donoDe(a2)).toBe(militar.DEF1);
  });
});

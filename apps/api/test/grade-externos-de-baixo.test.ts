import type { GradeDoMes, GrupoDaGrade, LinhaDaGrade } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Consulta } from '../src/banco/banco.ts';
import { montarGradeDoMes } from '../src/grade/grade.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.121 (item 136, decisão do usuário de 5/12): com o botão "Unidades subordinadas", a unidade de cima vê os externos das unidades de baixo (os trazidos com vínculo em algum dia do mês e os que
// elas escalaram no mês, mesmo com o vínculo já terminado), no grupo da unidade que os trouxe, com a marca "Externo". Árvore fictícia: DivOp > 8ª SB e 9ª SB; a DA (fora da DivOp) é de onde vêm.
const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const dias = (de: number, ate: number) => Array.from({ length: ate - de + 1 }, (_, i) => dia(de + i));
let api: ApiDeTeste;
const unidade: Record<string, string> = {};
const militar: Record<string, string> = {};
const servico: Record<string, { id: string; turno: string }> = {};
const escala: Record<string, string> = {};

const grade = async (u: string, consulta = '') => {
  const r = await api.pedir('admin', 'GET', `/api/unidades/${unidade[u]}/grade/${MES}${consulta}`);
  expect(r.status).toBe(200);
  return (await r.json()) as GradeDoMes;
};
const linhas = (g: GradeDoMes, nome: string): (LinhaDaGrade & { grupo: GrupoDaGrade })[] => g.grupos.flatMap((grupo) => grupo.linhas.filter((l) => l.nomeGuerra === nome).map((l) => ({ ...l, grupo })));
const aUnica = (g: GradeDoMes, nome: string) => {
  const l = linhas(g, nome);
  expect(l, nome).toHaveLength(1);
  return l[0]!;
};
const blocos = (l: LinhaDaGrade, n: number) => (l.dias[dia(n)] ?? []).map((b) => `${b.servico.nome} ${b.letra}${b.deOutraUnidade ? ` (outra: ${b.deOutraUnidade.unidadeSigla})` : ''}`);

const vinculo = (nome: string, u: string, desde: string, ate: string | null = null) => inserir(api.banco, 'vinculo_externo', { militar_id: militar[nome], unidade_id: unidade[u], desde, ate });
const alocar = (nome: string, u: string, n: number) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala[u], servico_id: servico[u]!.id, turno_id: servico[u]!.turno, data: dia(n), origem: 'manual' });
const novaSecao = async (sigla: string, mae: string) => {
  unidade[sigla] = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla, nome: `${sigla} de teste`, mae_id: mae, desde: '2026-11-01' });
  const s = await inserir(api.banco, 'servico', { unidade_id: unidade[sigla], nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  servico[sigla] = { id: s, turno: await inserir(api.banco, 'turno', { servico_id: s, letra: 'A', inicio: '08:00', fim: '20:00' }) };
  const r = await api.pedir('admin', 'POST', `/api/unidades/${unidade[sigla]}/escalas`, { nome: `Escala ${sigla}` });
  expect(r.status).toBe(201);
  escala[sigla] = (await r.json()).id as string;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala[sigla]}/servicos`, { servicoIds: [s] })).status).toBe(200);
};
let seq = 0;
const criar = async (nome: string, u: string, o: { jornada?: 'pronto' | 'adm'; equipe?: string | null } = {}) => {
  seq++;
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `1014${String(seq).padStart(2, '0')}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, antiguidade: seq });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: unidade[u], jornada: o.jornada ?? 'adm', equipe_id: o.equipe ?? null, desde: '2026-11-01' });
};

beforeAll(async () => {
  api = await montarApi();
  const { da, divOp } = await divisoesDoGb(api);
  Object.assign(unidade, { gb: api.ids.gb, DA: da, DivOp: divOp });
  unidade['5ª SB'] = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '5ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  for (const sigla of ['8ª SB', '9ª SB']) await novaSecao(sigla, divOp);
  const alfa = await equipePadrao(api.banco, 'Alfa');
  await criar('DIVA', 'DivOp');
  await criar('OTTO', '8ª SB', { jornada: 'pronto', equipe: alfa });
  await criar('PAULO', '9ª SB', { jornada: 'pronto', equipe: alfa });
  for (const nome of ['ZECA', 'YURI', 'XAVI', 'WALTER']) await criar(nome, 'DA');
  await criar('VITOR', '9ª SB', { jornada: 'pronto', equipe: alfa });
  await criar('UBALDO', '5ª SB');
  // a competência Escalas da DivOp alcança a 5ª SB, fora da árvore dela
  await inserir(api.banco, 'competencia', { unidade_id: divOp, assunto: 'escalas', alcance_unidade_id: unidade['5ª SB'], inclui_abaixo: false, desde: '2026-11-01' });
  await alocar('OTTO', '8ª SB', 2);
  await vinculo('ZECA', '8ª SB', dia(1));
  await alocar('ZECA', '8ª SB', 3);
  // YURI: o vínculo terminou no dia 10, e a 8ª SB o escalou nos dias 5 e 20
  await vinculo('YURI', '8ª SB', dia(1), dia(10));
  await alocar('YURI', '8ª SB', 5);
  await alocar('YURI', '8ª SB', 20);
  await vinculo('XAVI', 'DivOp', dia(1));
  // WALTER: trazido pelas duas, escalado em cada uma
  await vinculo('WALTER', '8ª SB', dia(1));
  await vinculo('WALTER', '9ª SB', dia(15));
  await alocar('WALTER', '8ª SB', 6);
  await alocar('WALTER', '9ª SB', 18);
  // VITOR é lotado na 9ª SB e foi trazido pela 8ª SB
  await vinculo('VITOR', '8ª SB', dia(1));
  await alocar('VITOR', '8ª SB', 7);
  // UBALDO está no alcance da DivOp e foi trazido pela 8ª SB
  await vinculo('UBALDO', '8ª SB', dia(1));
  await alocar('UBALDO', '8ª SB', 9);
});
afterAll(async () => {
  await api.fechar();
});

describe('os externos das unidades de baixo na Grade da unidade de cima (6.121)', () => {
  it('com o botão, "Por unidade": o externo trazido pela 8ª SB aparece no grupo da 8ª SB, com externo: true e o serviço dela como serviço daqui', async () => {
    const g = await grade('DivOp', '?abaixo=1');
    const zeca = aUnica(g, 'ZECA');
    expect(zeca.grupo.chave).toBe(`unidade:${unidade['8ª SB']}`);
    expect(zeca).toMatchObject({ externo: true, unidadeId: unidade['8ª SB'], unidadeSigla: '8ª SB' });
    expect(zeca.origem).toMatch(/^DA .*· ADM$/);
    expect(blocos(zeca, 3)).toEqual(['Pronto A']);
    expect(zeca.foraDoVinculo).toBeUndefined();
    expect(aUnica(g, 'OTTO').externo).toBeUndefined();
  });

  it('o externo que a 8ª SB escalou no mês, com o vínculo já terminado, também aparece, com os dias sem vínculo em foraDoVinculo', async () => {
    const yuri = aUnica(await grade('DivOp', '?abaixo=1'), 'YURI');
    expect(yuri).toMatchObject({ externo: true, unidadeSigla: '8ª SB' });
    expect(yuri.foraDoVinculo).toEqual(dias(11, 31));
    expect([blocos(yuri, 5), blocos(yuri, 20)]).toEqual([['Pronto A'], ['Pronto A']]);
  });

  it('quem foi escalado pela 9ª SB sem vínculo nenhum também aparece, com o mês todo fora do vínculo', async () => {
    await criar('TEO', 'DA');
    const a = await alocar('TEO', '9ª SB', 12);
    try {
      const teo = aUnica(await grade('DivOp', '?abaixo=1'), 'TEO');
      expect(teo).toMatchObject({ externo: true, unidadeSigla: '9ª SB' });
      expect(teo.foraDoVinculo).toEqual(dias(1, 31));
    } finally {
      await api.banco.query('delete from alocacao where id = $1', [a]);
    }
  });

  it('o externo da própria DivOp, em "Por unidade", fica no grupo da DivOp com a marca, e não há grupo "Externos"', async () => {
    const g = await grade('DivOp', '?abaixo=1');
    const xavi = aUnica(g, 'XAVI');
    expect(xavi.grupo.chave).toBe(`unidade:${unidade.DivOp}`);
    expect(xavi).toMatchObject({ externo: true, unidadeId: unidade.DivOp });
    expect(xavi.grupo.linhas.map((l) => l.nomeGuerra)).toEqual(['DIVA', 'XAVI']);
    expect(aUnica(g, 'DIVA').externo).toBeUndefined();
    expect(g.grupos.some((x) => x.chave === 'outras')).toBe(false);
    // a ordem dos grupos segue a árvore: a DivOp, as seções e o alcance
    expect(g.grupos.map((x) => x.chave)).toEqual([`unidade:${unidade.DivOp}`, `unidade:${unidade['8ª SB']}`, `unidade:${unidade['9ª SB']}`, `alcance:${unidade['5ª SB']}`]);
  });

  it('"Por equipe": os externos da DivOp e das de baixo ficam no grupo "Externos", cada linha com a unidadeSigla da unidade que trouxe', async () => {
    const g = await grade('DivOp', '?abaixo=1&agrupar=equipe');
    const externos = g.grupos.find((x) => x.chave === 'outras')!;
    expect(externos.nome).toBe('Externos');
    expect(externos.linhas.map((l) => `${l.nomeGuerra} ${l.unidadeSigla}`).sort()).toEqual(['WALTER 8ª SB', 'WALTER 9ª SB', 'XAVI DivOp', 'YURI 8ª SB', 'ZECA 8ª SB']);
    expect(externos.linhas.every((l) => l.externo === true)).toBe(true);
  });

  it('o mesmo militar trazido pela 8ª SB e pela 9ª SB: duas linhas, uma em cada grupo, cada uma com os serviços e o fora do vínculo daquela unidade', async () => {
    const duas = linhas(await grade('DivOp', '?abaixo=1'), 'WALTER');
    expect(duas.map((l) => l.grupo.chave)).toEqual([`unidade:${unidade['8ª SB']}`, `unidade:${unidade['9ª SB']}`]);
    const [na8, na9] = duas;
    expect([blocos(na8!, 6), blocos(na8!, 18)]).toEqual([['Pronto A'], ['Pronto A (outra: 9ª SB)']]);
    expect([blocos(na9!, 6), blocos(na9!, 18)]).toEqual([['Pronto A (outra: 8ª SB)'], ['Pronto A']]);
    expect(na8!.foraDoVinculo).toBeUndefined();
    expect(na9!.foraDoVinculo).toEqual(dias(1, 14));
  });

  it('externo na DivOp e na 8ª SB: cada linha tem como serviço daqui só o da sua unidade, e o da DivOp aparece na linha da 8ª SB como de outra unidade (foco 2)', async () => {
    const v = await vinculo('XAVI', '8ª SB', dia(1));
    const comando = await inserir(api.banco, 'servico', { unidade_id: unidade.DivOp, nome: 'Comando', tipo: 'ordinario', cor: '#C97A00', sem_escala: true });
    const turno = await inserir(api.banco, 'turno', { servico_id: comando, letra: 'A', inicio: '08:00', fim: '20:00' });
    const lancadas = [
      await inserir(api.banco, 'alocacao', { militar_id: militar.XAVI, unidade_id: unidade.DivOp, servico_id: comando, turno_id: turno, data: dia(21), origem: 'pre_escala' }),
      await alocar('XAVI', '8ª SB', 22),
    ];
    try {
      const [daDivOp, da8] = linhas(await grade('DivOp', '?abaixo=1'), 'XAVI');
      expect([daDivOp!.unidadeSigla, da8!.unidadeSigla]).toEqual(['DivOp', '8ª SB']);
      expect([blocos(daDivOp!, 21), blocos(daDivOp!, 22)]).toEqual([['Comando A'], ['Pronto A (outra: 8ª SB)']]);
      expect([blocos(da8!, 21), blocos(da8!, 22)]).toEqual([['Comando A (outra: DivOp)'], ['Pronto A']]);
    } finally {
      await api.banco.query('delete from alocacao where id = any($1::uuid[])', [lancadas]);
      await api.banco.query('delete from vinculo_externo where id = $1', [v]);
    }
  });

  it('trazido pela 8ª SB e lotado na 9ª SB: só a linha da 9ª SB, sem marca, e o serviço da 8ª SB com deOutraUnidade', async () => {
    const vitor = aUnica(await grade('DivOp', '?abaixo=1'), 'VITOR');
    expect(vitor.grupo.chave).toBe(`unidade:${unidade['9ª SB']}`);
    expect(vitor.externo).toBeUndefined();
    expect(blocos(vitor, 7)).toEqual(['Pronto A (outra: 8ª SB)']);
  });

  it('quem está no alcance da competência Escalas da DivOp não vira externo de baixo', async () => {
    const ubaldo = aUnica(await grade('DivOp', '?abaixo=1'), 'UBALDO');
    expect(ubaldo.grupo.chave).toBe(`alcance:${unidade['5ª SB']}`);
    expect(ubaldo.externo).toBeUndefined();
    expect(blocos(ubaldo, 9)).toEqual(['Pronto A (outra: 8ª SB)']);
  });

  it('sem o botão, a Grade da DivOp não traz externo de baixo; o da DivOp continua no grupo "Externos", agora com externo: true', async () => {
    const g = await grade('DivOp');
    for (const nome of ['ZECA', 'YURI', 'WALTER']) expect(linhas(g, nome), nome).toEqual([]);
    const xavi = aUnica(g, 'XAVI');
    expect(xavi.grupo.chave).toBe('outras');
    expect(xavi.externo).toBe(true);
  });

  it('com o botão, no máximo 2 consultas a mais que sem os externos de baixo, e nenhuma por unidade de baixo', async () => {
    const contar = async (agrupar: 'unidade' | 'equipe') => {
      let n = 0;
      const contador = { query: (sql: string, params?: unknown[]) => { n++; return api.banco.query(sql, params); }, exec: (sql: string) => api.banco.exec(sql) } as Consulta;
      await montarGradeDoMes(contador, unidade.DivOp!, MES, { abaixo: true, agrupar });
      return n;
    };
    const com = { unidade: await contar('unidade'), equipe: await contar('equipe') };
    // mais uma seção com externo: o número não muda
    await novaSecao('6ª SBt', unidade.DivOp!);
    await criar('SILAS', 'DA');
    await vinculo('SILAS', '6ª SBt', dia(1));
    await alocar('SILAS', '6ª SBt', 4);
    expect({ unidade: await contar('unidade'), equipe: await contar('equipe') }).toEqual(com);
    // sem externo nenhum nas de baixo
    const deBaixo = [unidade['8ª SB'], unidade['9ª SB'], unidade['6ª SBt']];
    const nomes = ['ZECA', 'YURI', 'WALTER', 'VITOR', 'UBALDO', 'SILAS', 'XAVI'].map((n) => militar[n]);
    await api.banco.query('delete from alocacao where militar_id = any($1::uuid[]) and unidade_id = any($2::uuid[])', [nomes, deBaixo]);
    await api.banco.query('delete from vinculo_externo where unidade_id = any($1::uuid[])', [deBaixo]);
    const sem = { unidade: await contar('unidade'), equipe: await contar('equipe') };
    expect(com.unidade).toBeLessThanOrEqual(sem.unidade + 2);
    expect(com.equipe).toBeLessThanOrEqual(sem.equipe + 2);
  });
});

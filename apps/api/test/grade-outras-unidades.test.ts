import type { GradeDoMes, LinhaDaGrade, PainelDoDia } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.96, Tarefa 1: a Grade mostra todos os militares trazidos de outra unidade e o serviço de cada um em qualquer unidade onde ele aparece.
// Cenário fictício (D7), dezembro de 2026. A 1ª SB (a unidade da Grade) traz TRAZ1 (sem serviço), TRAZ2 (vínculo até o dia 10) e DUPLO (que a 3ª SB também traz);
// todos são lotados na 2ª SB. O vínculo ENCERRADO acabou em novembro. Matrículas 100xxx-x.
let api: ApiDeTeste;
let sb2: string;
let sb3: string;
const militar: Record<string, string> = {};
const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;

const grade = async (unidade: string, quem: 'escalante' | 'admin' = 'admin'): Promise<GradeDoMes> => {
  const r = await api.pedir(quem, 'GET', `/api/unidades/${unidade}/grade/${MES}`);
  expect(r.status).toBe(200);
  return r.json();
};
const linhaDe = (g: GradeDoMes, nome: string): LinhaDaGrade | undefined => g.grupos.flatMap((x) => x.linhas).find((l) => l.nomeGuerra === nome);
const painel = async (unidade: string, nome: string, data: string): Promise<PainelDoDia> => {
  const r = await api.pedir('admin', 'GET', `/api/unidades/${unidade}/grade/${MES}/militares/${militar[nome]}/dias/${data}`);
  expect(r.status).toBe(200);
  return r.json();
};

/** Um serviço da unidade, com o turno A, numa escala dela; devolve o necessário para escalar. */
async function servicoEm(unidade: string, nome: string, inicio: string, fim: string, tipo = 'ordinario') {
  const escala = (await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/escalas`, { nome: `Ordinário de ${nome}` })).json()).id as string;
  const servico = await inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo, cor: '#2F8F5B' });
  const turno = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio, fim });
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [escala, servico]);
  return { escala, servico, turno };
}
const alocar = (nome: string, s: { escala: string; servico: string; turno: string }, data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: s.escala, servico_id: s.servico, turno_id: s.turno, data, origem: 'manual' });

beforeAll(async () => {
  api = await montarApi();
  const de = async (sigla: string) => (await api.banco.query<{ id: string }>('select id from unidade where sigla = $1 and mae_id = $2', [sigla, api.ids.gb])).rows[0]!.id;
  sb2 = await de('2ª SB');
  sb3 = await de('3ª SB');
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  let seq = 0;
  const criar = async (nome: string) => {
    seq++;
    militar[nome] = await inserir(api.banco, 'militar', { matricula: `10096${seq}-${seq}`, posto_grad_id: sd, nome_guerra: nome, antiguidade: seq });
    await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: sb2, equipe_id: null, jornada: 'pronto', desde: '2026-01-01', ate: null });
  };
  const trazer = (nome: string, unidade: string, desde: string, ate: string | null) => inserir(api.banco, 'vinculo_externo', { militar_id: militar[nome], unidade_id: unidade, desde, ate });
  for (const n of ['TRAZ1', 'TRAZ2', 'DUPLO', 'ENCERRADO']) await criar(n);
  // SAIU: lotado na 1ª SB até o dia 10 e na 2ª SB a partir do dia 11 (saiu da unidade no meio do mês)
  seq++;
  militar.SAIU = await inserir(api.banco, 'militar', { matricula: `10096${seq}-${seq}`, posto_grad_id: sd, nome_guerra: 'SAIU', antiguidade: seq });
  await inserir(api.banco, 'rastreio', { militar_id: militar.SAIU, unidade_id: api.ids.secao, equipe_id: null, jornada: 'pronto', desde: '2026-01-01', ate: dia(10) });
  await inserir(api.banco, 'rastreio', { militar_id: militar.SAIU, unidade_id: sb2, equipe_id: null, jornada: 'pronto', desde: dia(11), ate: null });
  await trazer('TRAZ1', api.ids.secao, '2026-11-15', null);
  await trazer('TRAZ2', api.ids.secao, '2026-11-15', dia(10));
  await trazer('DUPLO', api.ids.secao, '2026-11-15', null);
  await trazer('DUPLO', sb3, '2026-11-15', null);
  await trazer('ENCERRADO', api.ids.secao, '2026-10-01', '2026-11-20');

  const prontoDaSecao = await servicoEm(api.ids.secao, 'Pronto', '08:00', '20:00');
  const prontoDa3 = await servicoEm(sb3, 'Pronto', '08:00', '20:00');
  // um serviço PJES da 3ª SB: ele não conta na coluna PJES da Grade da 1ª SB
  const jesDa3 = await servicoEm(sb3, 'JES', '08:00', '20:00', 'pjes');
  await alocar('DUPLO', jesDa3, dia(8));
  await alocar('DUPLO', prontoDa3, dia(5));
  await alocar('DUPLO', prontoDaSecao, dia(6));
  // o mesmo dia nas duas: o de fora e o daqui dividem a célula, e o choque continua marcado
  await alocar('DUPLO', prontoDa3, dia(12));
  await alocar('DUPLO', prontoDaSecao, dia(12));
});
afterAll(async () => {
  await api.fechar();
});

describe('os trazidos na Grade', () => {
  it('os trazidos vigentes aparecem em "Externos", mesmo sem serviço, e o vínculo encerrado antes do mês não', async () => {
    const g = await grade(api.ids.secao);
    const outras = g.grupos.find((x) => x.chave === 'outras')!;
    expect(outras.nome).toBe('Externos');
    expect(outras.linhas.map((l) => l.nomeGuerra).sort()).toEqual(['DUPLO', 'TRAZ1', 'TRAZ2']);
    expect(linhaDe(g, 'TRAZ1')!.dias).toEqual({});
    expect(linhaDe(g, 'ENCERRADO')).toBeUndefined();
  });

  it('o vínculo que termina no meio do mês trava os dias de depois; o que cobre o mês todo não trava nenhum', async () => {
    const g = await grade(api.ids.secao);
    const traz2 = linhaDe(g, 'TRAZ2')!;
    expect(traz2.foraDoVinculo).toEqual(Array.from({ length: 21 }, (_, i) => dia(11 + i)));
    expect(linhaDe(g, 'TRAZ1')!.foraDoVinculo ?? []).toEqual([]);
  });

  it('o painel do trazido sem serviço abre, com a unidade de origem', async () => {
    const p = await painel(api.ids.secao, 'TRAZ1', dia(3));
    expect(p.militar.nomeGuerra).toBe('TRAZ1');
    expect(p.unidadeDeOrigem).toMatch(/^2ª SB/);
    expect(p.servicos).toEqual([]);
  });

  it('o painel do dia mostra a unidade de origem num dia depois da saída da unidade, e não num dia antes', async () => {
    const depois = await painel(api.ids.secao, 'SAIU', dia(20));
    expect(depois.unidadeDeOrigem).toMatch(/^2ª SB/);
    expect((await painel(api.ids.secao, 'SAIU', dia(5))).unidadeDeOrigem).toBeNull();
  });

  // 6.121 (sobra da 6.99): a unidade de origem é a lotação que cobre o dia, fora da unidade do painel e da árvore dela; sem nenhuma, ela não aparece
  it('sem lotação antes do dia 15 e lotado aqui desde o dia 15: o painel do dia 5 não diz a própria unidade como origem', async () => {
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const novato = await inserir(api.banco, 'militar', { matricula: '100967-7', posto_grad_id: sd, nome_guerra: 'NOVATO', antiguidade: 7 });
    await inserir(api.banco, 'rastreio', { militar_id: novato, unidade_id: api.ids.secao, equipe_id: null, jornada: 'pronto', desde: dia(15), ate: null });
    const r = await api.pedir('admin', 'GET', `/api/unidades/${api.ids.secao}/grade/${MES}/militares/${novato}/dias/${dia(5)}`);
    expect(r.status).toBe(200);
    expect(((await r.json()) as PainelDoDia).unidadeDeOrigem).toBeNull();
  });

  it('o militar da unidade não leva "unidade de origem"', async () => {
    const lotado = await inserir(api.banco, 'militar', { matricula: '100969-9', posto_grad_id: (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id, nome_guerra: 'DAQUI', antiguidade: 9 });
    await inserir(api.banco, 'rastreio', { militar_id: lotado, unidade_id: api.ids.secao, equipe_id: null, jornada: 'pronto', desde: '2026-01-01', ate: null });
    const r = await api.pedir('admin', 'GET', `/api/unidades/${api.ids.secao}/grade/${MES}/militares/${lotado}/dias/${dia(3)}`);
    expect(((await r.json()) as PainelDoDia).unidadeDeOrigem).toBeNull();
  });
});

describe('o serviço de outra unidade na Grade', () => {
  it('na Grade que traz o militar, o serviço da outra unidade aparece com a marca, e o daqui não leva marca', async () => {
    const g = await grade(api.ids.secao);
    const duplo = linhaDe(g, 'DUPLO')!;
    expect(duplo.dias[dia(5)]).toEqual([expect.objectContaining({ letra: 'A', inicio: '08:00', fim: '20:00', servico: expect.objectContaining({ nome: 'Pronto', tipo: 'ordinario' }), deOutraUnidade: { unidadeSigla: '3ª SB', emRascunho: true } })]);
    expect(duplo.dias[dia(6)]![0]!.deOutraUnidade).toBeUndefined();
  });

  it('o serviço de fora e o daqui no mesmo dia aparecem os dois, e o choque continua marcado', async () => {
    const duplo = linhaDe(await grade(api.ids.secao), 'DUPLO')!;
    expect(duplo.dias[dia(12)]!.map((b) => b.deOutraUnidade?.unidadeSigla ?? '').sort()).toEqual(['', '3ª SB']);
    expect(duplo.choques).toContain(dia(12));
  });

  it('na unidade de origem, os dois serviços (da 1ª SB e da 3ª SB) aparecem com a marca', async () => {
    const duplo = linhaDe(await grade(sb2), 'DUPLO')!;
    expect(duplo.dias[dia(5)]![0]!.deOutraUnidade).toEqual({ unidadeSigla: '3ª SB', emRascunho: true });
    expect(duplo.dias[dia(6)]![0]!.deOutraUnidade).toEqual({ unidadeSigla: '1ª SB', emRascunho: true });
  });

  // 6.95 (item 130): as colunas somam os serviços do militar no mês em todas as unidades
  it('o serviço PJES de outra unidade conta na coluna PJES e nas horas', async () => {
    const duplo = linhaDe(await grade(api.ids.secao), 'DUPLO')!;
    expect(duplo.dias[dia(8)]![0]!).toMatchObject({ servico: { nome: 'JES', tipo: 'pjes' }, deOutraUnidade: { unidadeSigla: '3ª SB' } });
    expect(duplo).toMatchObject({ pjes: 1, diarias: 0, horasTiradas: 12 * 60 });
  });

  it('o painel do dia mostra o serviço de outra unidade com a marca', async () => {
    const p = await painel(api.ids.secao, 'DUPLO', dia(5));
    expect(p.servicos).toHaveLength(1);
    expect(p.servicos[0]).toMatchObject({ servico: { nome: 'Pronto' }, inicio: '08:00', fim: '20:00', deOutraUnidade: { unidadeSigla: '3ª SB' } });
    // a escala, a guarnição e a função são da outra unidade (a escala dela pode estar em rascunho): o painel daqui não as mostra
    expect(p.servicos[0]).toMatchObject({ escalaId: null, escala: '', guarnicao: null, funcao: null, acumulaCom: [] });
    expect(p.unidadeDeOrigem).toMatch(/^2ª SB/);
  });
});

// 6.103: quem foi escalado aqui sem vínculo nenhum no mês fica com todos os dias fora (o lote os trava com o motivo, como o painel)
describe('o externo sem vínculo na Grade (6.103)', () => {
  it('o externo escalado aqui sem vínculo no mês tem todos os dias em foraDoVinculo', async () => {
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    militar.SOLTO = await inserir(api.banco, 'militar', { matricula: '100968-8', posto_grad_id: sd, nome_guerra: 'SOLTO', antiguidade: 8 });
    await inserir(api.banco, 'rastreio', { militar_id: militar.SOLTO, unidade_id: sb2, equipe_id: null, jornada: 'pronto', desde: '2026-01-01', ate: null });
    await alocar('SOLTO', await servicoEm(api.ids.secao, 'Diária', '08:00', '20:00', 'diaria'), dia(9));
    const outras = (await grade(api.ids.secao)).grupos.find((x) => x.chave === 'outras')!;
    expect(outras.linhas.find((l) => l.nomeGuerra === 'SOLTO')!.foraDoVinculo).toEqual(Array.from({ length: 31 }, (_, i) => dia(i + 1)));
  });
});

// 6.111 (item 118): o serviço de outra unidade diz "em rascunho" enquanto a escala de lá não está publicada. Fica por último: publica a escala da 3ª SB.
describe('a escala de lá em rascunho (6.111)', () => {
  const doDia5 = async () => {
    const bloco = linhaDe(await grade(api.ids.secao), 'DUPLO')!.dias[dia(5)]![0]!;
    const noPainel = (await painel(api.ids.secao, 'DUPLO', dia(5))).servicos[0]!;
    return [bloco.deOutraUnidade?.emRascunho, noPainel.deOutraUnidade?.emRascunho];
  };
  const passar = async (passagem: 'previa' | 'publicar') => {
    const a = (await api.banco.query<{ escala_id: string; unidade_id: string }>('select escala_id, unidade_id from alocacao where militar_id = $1 and data = $2::date', [militar.DUPLO, dia(5)])).rows[0]!;
    expect((await api.pedir('admin', 'POST', `/api/escalas/${a.escala_id}/mes/${MES}/${passagem}?unidade=${a.unidade_id}`)).status).toBe(200);
  };

  it('sem nada lançado e na prévia, em rascunho; publicada, não (Review Focus 5)', async () => {
    expect(await doDia5()).toEqual([true, true]);
    await passar('previa');
    expect(await doDia5()).toEqual([true, true]);
    await passar('publicar');
    expect(await doDia5()).toEqual([false, false]);
  });
});

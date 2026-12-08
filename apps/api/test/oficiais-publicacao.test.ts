// 6.142: a publicação da escala dos oficiais faz o que "Fechar" e "Encerrar" faziam: congela as cotas e calcula o saldo do mês; a retificação recalcula. Cenário fictício (D7); o relógio fica em 8/12/2026.
import type { EscalaDosOficiais, OficialNoSaldo } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { escalaDaRodada, remessarOficiais, type RodadaDeTeste } from './apoio-oficiais.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje('2026-12-08');

let api: ApiDeTeste;
let rodada: RodadaDeTeste;
const ids: Record<string, string> = {};
const quadro: Record<string, string> = {};
let cap: string;
const secao = () => `/api/unidades/${api.ids.secao}`;
const rota = (mes: string, resto = '') => `${secao()}/oficiais/${mes}${resto}`;
const doGestor = (metodo: string, caminho: string, corpo?: unknown) => api.pedir('gestorGb', metodo, caminho, corpo);
const ler = async (mes: string): Promise<EscalaDosOficiais> => (await doGestor('GET', rota(mes))).json();
const abrir = async (mes: string, nomes: string[]) => {
  expect((await doGestor('PUT', rota(mes, '/participantes'), { militarIds: nomes.map((n) => ids[n]) })).status).toBe(200);
  expect((await doGestor('POST', rota(mes, '/abrir'))).status).toBe(200);
};
const lancar = async (mes: string, dia: number, letra: 'A' | 'B', nome: string) =>
  expect((await doGestor('POST', rota(mes, '/lancamentos'), { dia: `${mes}-${String(dia).padStart(2, '0')}`, letra, servico: 'saldo', militarId: ids[nome] })).status).toBe(200);
const estado = (mes: string, qual: 'previa' | 'publicar' | 'republicar') => doGestor('POST', `/api/escalas/${rodada.escalaId}/mes/${mes}/${qual}`);
const publicar = async (mes: string) => expect((await estado(mes, 'publicar')).status).toBe(200);
const saldos = async (tipo: 'mes' | 'entrada') =>
  (await api.banco.query<{ militar: string; valor: string; mes: string }>(
    `select m.nome_guerra as militar, s.valor::text as valor, to_char(o.mes, 'YYYY-MM') as mes from oficiais_saldo s join militar m on m.id = s.militar_id join oficiais_mes o on o.id = s.mes_id where s.tipo = $1 order by o.mes, m.nome_guerra`,
    [tipo],
  )).rows.map((r) => [r.mes, r.militar, Number(r.valor)]);
const motivos = async (mes: string) => (await api.banco.query<{ motivo: string }>("select mm.motivo from oficiais_memorial mm join oficiais_mes o on o.id = mm.mes_id where o.mes = ($1 || '-01')::date order by mm.criado_em", [mes])).rows.map((r) => r.motivo);
const cotas = async (mes: string) => (await ler(mes)).oficiais.filter((o) => o.cota !== null).map((o) => [o.nomeGuerra, o.cota]);

beforeAll(async () => {
  api = await montarApi();
  rodada = await escalaDaRodada(api.banco, api.ids.secao);
  for (const q of (await api.banco.query<{ id: string; sigla: string }>('select id, sigla from quadro')).rows) quadro[q.sigla] = q.id;
  cap = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'CAP'")).rows[0]!.id;
  for (const [i, nome] of ['ALVES', 'BRITO', 'CASTRO'].entries()) {
    ids[nome] = await inserir(api.banco, 'militar', { matricula: `10195${i}-${i}`, posto_grad_id: cap, nome_guerra: nome, antiguidade: i + 1 });
    await inserir(api.banco, 'rastreio', { militar_id: ids[nome], unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-12-01', quadro_id: quadro.QOC });
  }
});
beforeEach(async () => {
  await api.banco.exec(
    'delete from registro_de_alteracao; delete from escala_estado; delete from oficiais_cobertura; delete from oficiais_saldo; delete from oficiais_memorial; delete from oficiais_cota; delete from oficiais_participante; delete from dia_vermelho; delete from alocacao; delete from oficiais_mes; delete from afastamento',
  );
});
afterAll(async () => {
  await api.fechar();
});

describe('a primeira publicação (Review Focus 1)', () => {
  it('congela as cotas e grava o saldo do mês; um afastamento depois não muda as cotas, e trocar o nome vira cobertura', async () => {
    await abrir('2027-01', ['ALVES', 'BRITO']);
    await lancar('2027-01', 5, 'A', 'ALVES');
    await lancar('2027-01', 6, 'A', 'ALVES');
    await lancar('2027-01', 7, 'A', 'BRITO');
    expect((await estado('2027-01', 'previa')).status).toBe(200);
    expect((await ler('2027-01')).etapa).toBe('escolhas');
    expect(await saldos('mes')).toEqual([]);
    const antes = await cotas('2027-01');
    await publicar('2027-01');
    expect((await ler('2027-01')).etapa).toBe('fechada');
    expect((await saldos('mes')).map(([m, n]) => [m, n])).toEqual([['2027-01', 'ALVES'], ['2027-01', 'BRITO']]);
    expect(await motivos('2027-01')).toContain('Publicou a escala');
    const tipo = await inserir(api.banco, 'tipo_afastamento', { nome: 'Licença da 6.142' });
    await inserir(api.banco, 'afastamento', { militar_id: ids.ALVES, tipo_afastamento_id: tipo, inicio: '2027-01-20', fim: '2027-01-31' });
    expect(await cotas('2027-01')).toEqual(antes);
    await lancar('2027-01', 6, 'A', 'BRITO');
    expect((await ler('2027-01')).turnos.find((t) => t.dia === '2027-01-06' && t.letra === 'A')).toMatchObject({ militarId: ids.BRITO, saiuMilitarId: ids.ALVES });
    const mudaQuem = await doGestor('PUT', rota('2027-01', '/participantes'), { militarIds: [ids.ALVES] });
    expect(mudaQuem.status).toBe(409);
    expect((await mudaQuem.json()).erro).toBe('Com a escala publicada, os participantes não mudam mais.');
  });

  it('os dias vermelhos do mês publicado entram no acumulado do painel', async () => {
    await abrir('2027-01', ['ALVES', 'BRITO']);
    await lancar('2027-01', 5, 'A', 'ALVES');
    expect((await doGestor('POST', rota('2027-01', '/dias-vermelhos/marcar'), { dia: '2027-01-05', vermelho: true })).status).toBe(200);
    const painel = async () => (await (await doGestor('GET', `${secao()}/oficiais-saldo`)).json()) as OficialNoSaldo[];
    expect((await painel()).find((o) => o.militarId === ids.ALVES)?.vermelhos ?? 0).toBe(0);
    await publicar('2027-01');
    expect((await painel()).find((o) => o.militarId === ids.ALVES)?.vermelhos).toBe(1);
  });
});

describe('a retificação (Review Focus 2 e 3)', () => {
  it('republicar recalcula o saldo do mês, mantém o de entrada e o memorial ganha "Republicou a escala"', async () => {
    await abrir('2027-01', ['ALVES', 'BRITO']);
    await lancar('2027-01', 5, 'A', 'ALVES');
    await publicar('2027-01');
    // no mês seguinte o CASTRO chega, e entra com a média de quem já tem saldo
    await abrir('2027-02', ['ALVES', 'BRITO', 'CASTRO']);
    await lancar('2027-02', 3, 'A', 'ALVES');
    await publicar('2027-02');
    const entrada = await saldos('entrada');
    expect(entrada.map(([m, n]) => [m, n])).toEqual([['2027-02', 'CASTRO']]);
    const antes = await saldos('mes');
    await lancar('2027-02', 4, 'A', 'CASTRO');
    // em retificação o saldo é o da última publicação
    expect(await saldos('mes')).toEqual(antes);
    expect((await estado('2027-02', 'republicar')).status).toBe(200);
    const depois = await saldos('mes');
    expect(depois).toHaveLength(antes.length);
    expect(depois.find((x) => x[0] === '2027-02' && x[1] === 'CASTRO')![2]).not.toBe(antes.find((x) => x[0] === '2027-02' && x[1] === 'CASTRO')![2]);
    expect(await saldos('entrada')).toEqual(entrada);
    expect((await motivos('2027-02')).at(-1)).toBe('Republicou a escala');
  });

  it('lançar a prévia de novo, publicar de novo ou republicar sem mudança não grava o saldo duas vezes', async () => {
    await abrir('2027-01', ['ALVES', 'BRITO']);
    await lancar('2027-01', 5, 'A', 'ALVES');
    expect((await estado('2027-01', 'previa')).status).toBe(200);
    expect((await estado('2027-01', 'previa')).status).toBe(200);
    await publicar('2027-01');
    const gravado = await saldos('mes');
    await publicar('2027-01');
    expect((await estado('2027-01', 'republicar')).status).toBe(409);
    expect(await saldos('mes')).toEqual(gravado);
    expect((await motivos('2027-01')).filter((m) => m === 'Publicou a escala')).toHaveLength(1);
  });
});

describe('a escala publicada pela 6.141, quando publicar ainda não congelava (revisão final)', () => {
  // como a 6.141 deixava: o estado gravado como publicada, sem nada no mês dos oficiais
  const publicarComoNa6141 = (mes: string) =>
    api.banco.query("insert into escala_estado (escala_id, unidade_id, mes, estado, mudou_por, mudou_em) values ($1, $2, ($3 || '-01')::date, 'publicada', $4, now() + interval '1 hour')", [rodada.escalaId, api.ids.secao, mes, api.usuarios.admin]);
  const montar = async () => {
    await abrir('2027-01', ['ALVES', 'BRITO']);
    await lancar('2027-01', 5, 'A', 'ALVES');
    await publicarComoNa6141('2027-01');
  };
  const lugar = async (dia: number) => (await ler('2027-01')).turnos.find((t) => t.dia === `2027-01-0${dia}` && t.letra === 'A');

  it('na leitura, as cotas congelam e o saldo é gravado; um afastamento depois não muda as cotas, e trocar o nome vira cobertura', async () => {
    await montar();
    const antes = await cotas('2027-01');
    const tipo = await inserir(api.banco, 'tipo_afastamento', { nome: 'Licença da revisão' });
    await inserir(api.banco, 'afastamento', { militar_id: ids.ALVES, tipo_afastamento_id: tipo, inicio: '2027-01-20', fim: '2027-01-31' });
    expect((await ler('2027-01')).etapa).toBe('fechada');
    expect(await ler('2027-01')).not.toHaveProperty('fechadaSemSaldo');
    expect(await cotas('2027-01')).toEqual(antes);
    expect((await saldos('mes')).map(([m, n]) => [m, n])).toEqual([['2027-01', 'ALVES'], ['2027-01', 'BRITO']]);
    expect((await motivos('2027-01')).filter((m) => m === 'Publicou a escala')).toHaveLength(1);
    await lancar('2027-01', 5, 'A', 'BRITO');
    expect(await lugar(5)).toMatchObject({ militarId: ids.BRITO, saiuMilitarId: ids.ALVES });
  });

  it('uma troca feita antes de qualquer leitura já vira cobertura', async () => {
    await montar();
    await lancar('2027-01', 5, 'A', 'BRITO');
    expect(await lugar(5)).toMatchObject({ militarId: ids.BRITO, saiuMilitarId: ids.ALVES });
    expect((await saldos('mes')).length).toBe(2);
  });
});

describe('o mês que não foi aberto', () => {
  it('publicar não calcula nada; aberto depois, a republicação é a primeira conta (com a entrada)', async () => {
    await publicar('2027-01');
    expect(await saldos('mes')).toEqual([]);
    await abrir('2027-01', ['ALVES', 'BRITO']);
    await lancar('2027-01', 5, 'A', 'ALVES');
    // aberto depois da publicação, o mês segue aberto até a republicação
    expect((await ler('2027-01')).etapa).toBe('escolhas');
    expect(await saldos('mes')).toEqual([]);
    expect((await estado('2027-01', 'republicar')).status).toBe(200);
    expect((await saldos('mes')).map(([m, n]) => [m, n])).toEqual([['2027-01', 'ALVES'], ['2027-01', 'BRITO']]);
    expect((await ler('2027-01')).etapa).toBe('fechada');
  });
});

describe('remessada e o caminho antigo (Review Focus 4)', () => {
  it('remessada, republicar é recusado, o saldo não muda, e o ajuste no painel continua', async () => {
    await abrir('2027-01', ['ALVES', 'BRITO']);
    await lancar('2027-01', 5, 'A', 'ALVES');
    await publicar('2027-01');
    const gravado = await saldos('mes');
    await remessarOficiais(api, rodada.escalaId, '2027-01');
    expect((await ler('2027-01')).etapa).toBe('encerrada');
    const r = await estado('2027-01', 'republicar');
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Esta escala já foi remessada.');
    expect(await saldos('mes')).toEqual(gravado);
    const lancamento = await doGestor('POST', rota('2027-01', '/lancamentos'), { dia: '2027-01-06', letra: 'A', servico: 'saldo', militarId: ids.BRITO });
    expect(lancamento.status).toBe(409);
    expect((await lancamento.json()).erro).toBe('O mês já foi encerrado. Correções agora só por ajuste no painel de saldo.');
    expect((await doGestor('POST', `${secao()}/oficiais-saldo/ajustes`, { militarId: ids.ALVES, valor: 1, motivo: 'Correção' })).status).toBe(201);
  });

  it('o mês encerrado pelo caminho antigo é publicado sem recalcular nada', async () => {
    await abrir('2027-01', ['ALVES', 'BRITO']);
    await lancar('2027-01', 5, 'A', 'ALVES');
    await api.banco.query("update oficiais_mes set fechada_em = now(), encerrada_em = now() where escala_id = $1", [rodada.escalaId]);
    await publicar('2027-01');
    expect(await saldos('mes')).toEqual([]);
    expect((await ler('2027-01')).etapa).toBe('encerrada');
  });

  it('o mês só fechado pelo botão antigo continua como está: publicar e republicar não calculam o saldo, e a leitura avisa a tela', async () => {
    await abrir('2027-01', ['ALVES', 'BRITO']);
    await lancar('2027-01', 5, 'A', 'ALVES');
    expect((await ler('2027-01')).fechadaSemSaldo).toBeUndefined();
    await api.banco.query('update oficiais_mes set fechada_em = now() where escala_id = $1', [rodada.escalaId]);
    const antes = await motivos('2027-01');
    await publicar('2027-01');
    await lancar('2027-01', 6, 'A', 'BRITO');
    expect((await estado('2027-01', 'republicar')).status).toBe(200);
    expect(await saldos('mes')).toEqual([]);
    expect(await motivos('2027-01')).toEqual(antes);
    expect(await ler('2027-01')).toMatchObject({ etapa: 'fechada', fechadaSemSaldo: true });
  });

  it('o mês fechado pela publicação não leva o aviso de fechado sem saldo', async () => {
    await abrir('2027-01', ['ALVES', 'BRITO']);
    await publicar('2027-01');
    expect(await ler('2027-01')).not.toHaveProperty('fechadaSemSaldo');
  });

  it('as rotas "fechar" e "encerrar" não existem mais', async () => {
    await abrir('2027-01', ['ALVES', 'BRITO']);
    expect((await doGestor('POST', rota('2027-01', '/fechar'))).status).toBe(404);
    expect((await doGestor('POST', rota('2027-01', '/encerrar'))).status).toBe(404);
  });
});

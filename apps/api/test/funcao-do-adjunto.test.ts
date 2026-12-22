import type { ConfigDoAdjunto } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adjuntoNoDia, funcaoDoAdjunto } from '../src/escala/funcao-do-adjunto.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.284: a função do adjunto de dia mora nas Configurações da escala (`funcao_do_adjunto`), não nas Instruções. Dados fictícios (D7): o 2º GB (gestorGb), a 1ª SB abaixo dele (escalante), uma 8ª SB irmã.
let api: ApiDeTeste;
let outra: string;
const rota = (unidade: string) => `/api/unidades/${unidade}/funcao-do-adjunto`;
const ler = async (quem: 'gestorGb' | 'escalante' | 'admin', unidade: string) => api.pedir(quem, 'GET', rota(unidade));
const lerConfig = async (unidade: string) => (await (await ler('gestorGb', unidade)).json()) as ConfigDoAdjunto;
const escolher = (quem: 'gestorGb' | 'escalante' | 'admin', unidade: string, funcaoAdjuntoId: string | null) => api.pedir(quem, 'PUT', rota(unidade), { funcaoAdjuntoId });
const limpar = () => api.banco.exec('delete from funcao_do_adjunto');

beforeAll(async () => {
  api = await montarApi();
  outra = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: '8ª Seção de Bombeiros', mae_id: api.ids.gb, desde: '2026-11-01' });
});
afterAll(async () => {
  await api.fechar();
});

describe('a função do adjunto de dia, por unidade (6.284)', () => {
  it('é herdada da unidade de cima; a própria vale sobre a de cima; tirar a própria volta à de cima', async () => {
    await limpar();
    const a = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Adjunto de dia (herança)' });
    const b = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Adjunto da seção' });
    expect(await lerConfig(api.ids.secao)).toEqual({ funcaoAdjuntoId: null, propria: null, daUnidade: null });
    expect((await escolher('gestorGb', api.ids.gb, a)).status).toBe(200);
    // a seção nunca escolheu: vale a do 2º GB, e a tela sabe de onde ela vem
    expect(await lerConfig(api.ids.secao)).toEqual({ funcaoAdjuntoId: a, propria: null, daUnidade: { id: api.ids.gb, sigla: '2º GB' } });
    expect(await lerConfig(api.ids.gb)).toEqual({ funcaoAdjuntoId: a, propria: a, daUnidade: { id: api.ids.gb, sigla: '2º GB' } });
    // a 1ª SB escolhe a dela: vale a própria
    expect((await escolher('gestorGb', api.ids.secao, b)).status).toBe(200);
    expect(await lerConfig(api.ids.secao)).toEqual({ funcaoAdjuntoId: b, propria: b, daUnidade: { id: api.ids.secao, sigla: '1ª SB' } });
    // a irmã segue com a de cima
    expect(await lerConfig(outra)).toEqual({ funcaoAdjuntoId: a, propria: null, daUnidade: { id: api.ids.gb, sigla: '2º GB' } });
    // tirar a própria (null) apaga a linha e volta à de cima
    expect((await escolher('gestorGb', api.ids.secao, null)).status).toBe(200);
    expect((await api.banco.query('select 1 from funcao_do_adjunto where unidade_id = $1', [api.ids.secao])).rows).toHaveLength(0);
    expect(await lerConfig(api.ids.secao)).toEqual({ funcaoAdjuntoId: a, propria: null, daUnidade: { id: api.ids.gb, sigla: '2º GB' } });
    // escolher de novo troca a linha, sem duplicar
    expect((await escolher('gestorGb', api.ids.secao, b)).status).toBe(200);
    expect((await escolher('gestorGb', api.ids.secao, a)).status).toBe(200);
    expect((await api.banco.query('select 1 from funcao_do_adjunto where unidade_id = $1', [api.ids.secao])).rows).toHaveLength(1);
  });

  it('só o gestor lê e muda; função de outra árvore ou que não existe é recusada com a frase', async () => {
    await limpar();
    const a = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Adjunto de dia (recusas)' });
    expect((await ler('escalante', api.ids.secao)).status).toBe(403);
    expect((await escolher('escalante', api.ids.secao, a)).status).toBe(403);
    // a função da 8ª SB não serve à 1ª SB (são irmãs): só desta unidade ou de cima
    const deOutra = await inserir(api.banco, 'funcao', { unidade_id: outra, nome: 'Adjunto da 8ª' });
    const r = await escolher('gestorGb', api.ids.secao, deOutra);
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ erro: 'Escolha uma função desta unidade ou de uma unidade de cima.', campos: { funcaoAdjuntoId: 'Escolha uma função desta unidade ou de uma unidade de cima.' } });
    expect((await escolher('gestorGb', api.ids.secao, '00000000-0000-4000-8000-000000000000')).status).toBe(400);
    expect((await api.banco.query('select 1 from funcao_do_adjunto')).rows).toHaveLength(0);
  });

  it('a trava "regras" de cima recusa a escolha na unidade de baixo; a de "cronograma" não a alcança', async () => {
    await limpar();
    const a = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Adjunto de dia (trava)' });
    expect((await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/travas`, { assunto: 'cronograma' })).status).toBe(201);
    try {
      expect((await escolher('gestorGb', api.ids.secao, a)).status).toBe(200);
    } finally {
      expect((await api.pedir('admin', 'DELETE', `/api/unidades/${api.ids.gb}/travas/cronograma`)).status).toBe(200);
    }
    await limpar();
    expect((await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/travas`, { assunto: 'regras' })).status).toBe(201);
    try {
      const r = await escolher('gestorGb', api.ids.secao, a);
      expect([r.status, ((await r.json()) as { erro: string }).erro]).toEqual([409, 'Travado por 2º GB.']);
      // a unidade que travou segue escolhendo
      expect((await escolher('gestorGb', api.ids.gb, a)).status).toBe(200);
    } finally {
      expect((await api.pedir('admin', 'DELETE', `/api/unidades/${api.ids.gb}/travas/regras`)).status).toBe(200);
    }
  });

  it('as rotas antigas das Instruções não existem mais', async () => {
    expect((await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.secao}/instrucoes/config`)).status).toBe(404);
    expect((await api.pedir('gestorGb', 'PUT', `/api/unidades/${api.ids.secao}/instrucoes/config`, { funcaoAdjuntoId: null })).status).toBe(404);
  });
});

describe('o adjunto escalado no dia (6.284: movido das Instruções para a escala)', () => {
  it('o titular da vaga vem antes de quem cobre a função por acúmulo; em cada grupo, o primeiro por antiguidade', async () => {
    await limpar();
    const funcao = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Adjunto de dia' });
    const abt = await inserir(api.banco, 'guarnicao', { unidade_id: api.ids.secao, nome: 'ABT' });
    const servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
    const turno = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '07:00', fim: '19:00' });
    const escala = (await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Ordinário' })).json()).id as string;
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico] })).status).toBe(200);
    const militar: Record<string, string> = {};
    for (const [k, n] of ['CORREIA', 'VIEIRA', 'DUARTE'].entries()) {
      militar[n] = (await entrarComo(api, { matricula: `10097${k}-${k + 1}`, nome: n })).militarId;
      await inserir(api.banco, 'rastreio', { militar_id: militar[n], unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-10-01' });
    }
    const DATA = '2026-12-05';
    const alocar = (quem: string, funcaoId: string | null) =>
      inserir(api.banco, 'alocacao', { militar_id: militar[quem], escala_id: escala, servico_id: servico, turno_id: turno, data: DATA, funcao_id: funcaoId, origem: 'manual' });
    expect(await adjuntoNoDia(api.banco, api.ids.secao, DATA, funcao)).toBeNull();
    for (const quem of ['VIEIRA', 'CORREIA']) {
      const id = await alocar(quem, null);
      await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: id, guarnicao_id: abt, funcao_id: funcao });
    }
    // entre os do acúmulo vale a antiguidade (sem número, o nome)
    expect(await adjuntoNoDia(api.banco, api.ids.secao, DATA, funcao)).toEqual({ militarId: militar.CORREIA, nome: 'SD CORREIA', funcao: 'Adjunto de dia' });
    // o titular da vaga vem antes do acúmulo, ainda que o do acúmulo seja o primeiro na ordem
    await alocar('DUARTE', funcao);
    expect(await adjuntoNoDia(api.banco, api.ids.secao, DATA, funcao)).toEqual({ militarId: militar.DUARTE, nome: 'SD DUARTE', funcao: 'Adjunto de dia' });
    // sem a função passada, lê a da unidade (a herdada incluída)
    expect(await adjuntoNoDia(api.banco, api.ids.secao, DATA)).toBeNull();
    expect((await escolher('gestorGb', api.ids.gb, funcao)).status).toBe(400); // a função é da 1ª SB: o 2º GB (de cima) não a pode escolher
    expect((await escolher('gestorGb', api.ids.secao, funcao)).status).toBe(200);
    expect(await adjuntoNoDia(api.banco, api.ids.secao, DATA)).toEqual({ militarId: militar.DUARTE, nome: 'SD DUARTE', funcao: 'Adjunto de dia' });
    expect(await funcaoDoAdjunto(api.banco, api.ids.secao)).toEqual({ funcaoAdjuntoId: funcao, propria: funcao, daUnidade: { id: api.ids.secao, sigla: '1ª SB' } });
    // quem manteve o serviço num afastamento no dia sai da função (6.181): o titular afastado passa a vez a quem cobre por acúmulo
    const tipo = (await api.banco.query<{ id: string }>('select id from tipo_afastamento limit 1')).rows[0]!.id;
    await inserir(api.banco, 'afastamento', { militar_id: militar.DUARTE, tipo_afastamento_id: tipo, inicio: DATA, fim: DATA });
    expect(await adjuntoNoDia(api.banco, api.ids.secao, DATA)).toEqual({ militarId: militar.CORREIA, nome: 'SD CORREIA', funcao: 'Adjunto de dia' });
  });
});

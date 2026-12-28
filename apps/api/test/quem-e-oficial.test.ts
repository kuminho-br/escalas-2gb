import type { GradeDoMes } from 'contratos';
import { ehOficialPeloQuadro } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { candidatos, votantes, type LinhaDaEnquete } from '../src/enquete/quem.ts';
import { motivoDeFora } from '../src/escala/elegibilidade.ts';
import { elegiveisDoMes } from '../src/oficiais/participantes.ts';
import { equipePadrao, inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.313.2, regra 6 (spec 2.5): oficial é quem está no QOC ou no QOA; praça, quem está no QBMG; sem quadro continua nas escalas das praças.
// Cenário fictício: a seção do Pronto com um SD (QBMG), um MAJ sem quadro, dois CAP (QOC e QOA) e um CAP num quadro de outro nome (QOX).
let api: ApiDeTeste;
let escalaId: string;
let servico: string;
let turnoA: string;
const militar: Record<string, string> = {};
const mes = hojeRecife().slice(0, 7);
const secao = () => `/api/unidades/${api.ids.secao}`;
const FAIXA = { inicio: '08:00', fim: '20:00' };
let seq = 0;

async function criar(nome: string, postoSigla: string, quadroSigla: string | null, equipe: string) {
  seq++;
  const posto = (await api.banco.query<{ id: string }>('select id from posto_grad where sigla = $1', [postoSigla])).rows[0]!.id;
  const quadro = quadroSigla ? (await api.banco.query<{ id: string }>('select id from quadro where sigla = $1', [quadroSigla])).rows[0]!.id : null;
  const id = await inserir(api.banco, 'militar', { matricula: `1031${String(seq).padStart(2, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, equipe_id: equipe, jornada: 'pronto', desde: `${mes}-01`, quadro_id: quadro });
  militar[nome] = id;
  return id;
}

beforeAll(async () => {
  api = await montarApi();
  const alfa = await equipePadrao(api.banco, 'Alfa');
  servico = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  turnoA = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: FAIXA.inicio, fim: FAIXA.fim });
  escalaId = await inserir(api.banco, 'escala', { unidade_id: api.ids.secao, nome: 'Ordinário', titulo: 'Escala', militares_doc: 'todos', dias_doc: 'todos' });
  await inserir(api.banco, 'escala_servico', { escala_id: escalaId, servico_id: servico, ordem: 1 }, 'escala_id');
  // um quadro de outro nome (os quadros são fixos; este só existe no teste), com o posto CAP
  const qox = (await api.banco.query<{ id: string }>("insert into quadro (sigla, nome, ordem) values ('QOX', 'Quadro fictício', 99) returning id")).rows[0]!.id;
  const cap = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'CAP'")).rows[0]!.id;
  await api.banco.query('insert into quadro_posto_grad (quadro_id, posto_grad_id) values ($1, $2)', [qox, cap]);
  await criar('SOLDADO', 'SD', 'QBMG', alfa);
  await criar('MAJOR', 'MAJ', null, alfa);
  await criar('CAPQOC', 'CAP', 'QOC', alfa);
  await criar('CAPQOA', 'CAP', 'QOA', alfa);
  await criar('CAPQOX', 'CAP', 'QOX', alfa);
});
afterAll(async () => {
  await api.fechar();
});

const nomesDaGrade = (g: GradeDoMes) => g.grupos.flatMap((x) => x.linhas.map((l) => l.nomeGuerra)).sort();
const motivo = (nome: string) => motivoDeFora(api.banco, { escalaId, unidadeId: api.ids.secao, data: `${mes}-12`, ...FAIXA, guarnicaoId: null, funcaoId: null, militarId: militar[nome]!, turnoId: turnoA });

describe('quem é oficial: as escalas das praças', () => {
  it('QOC e QOA são oficiais: ficam fora da Grade e têm o motivo na vaga de praça', async () => {
    const g: GradeDoMes = await (await api.pedir('escalante', 'GET', `${secao()}/grade/${mes}`)).json();
    expect(nomesDaGrade(g)).not.toContain('CAPQOC');
    expect(nomesDaGrade(g)).not.toContain('CAPQOA');
    expect(await motivo('CAPQOC')).toBe('Oficial: fica na escala dos oficiais.');
    expect(await motivo('CAPQOA')).toBe('Oficial: fica na escala dos oficiais.');
  });

  it('QBMG é praça: está na Grade e a vaga o aceita', async () => {
    const g: GradeDoMes = await (await api.pedir('escalante', 'GET', `${secao()}/grade/${mes}`)).json();
    expect(nomesDaGrade(g)).toContain('SOLDADO');
    expect(await motivo('SOLDADO')).not.toBe('Oficial: fica na escala dos oficiais.');
  });

  it('sem quadro fica nas escalas das praças', async () => {
    const g: GradeDoMes = await (await api.pedir('escalante', 'GET', `${secao()}/grade/${mes}`)).json();
    expect(nomesDaGrade(g)).toContain('MAJOR');
    expect(await motivo('MAJOR')).not.toBe('Oficial: fica na escala dos oficiais.');
  });

  it('um quadro de outro nome não é oficial: fica nas escalas das praças e fora da dos oficiais', async () => {
    const g: GradeDoMes = await (await api.pedir('escalante', 'GET', `${secao()}/grade/${mes}`)).json();
    expect(nomesDaGrade(g)).toContain('CAPQOX');
    expect(await motivo('CAPQOX')).not.toBe('Oficial: fica na escala dos oficiais.');
    expect((await elegiveisDoMes(api.banco, api.ids.secao, mes, null)).map((p) => p.nomeGuerra).sort()).toEqual(['CAPQOA', 'CAPQOC']);
  });
});

describe('quem é oficial: a enquete usa as mesmas siglas, e a marca da visão começa igual', () => {
  const enquete = (oficiaisVotam: boolean): LinhaDaEnquete => ({ id: 'x', titulo: 'x', unidadeId: api.ids.secao, abreEm: new Date(), fechaEm: new Date(), deTeste: false, oficiaisVotam });
  const nomesDe = async (ids: { militarId: string }[]) => (await api.banco.query<{ nome_guerra: string }>('select nome_guerra from militar where id = any($1::uuid[])', [ids.map((i) => i.militarId)])).rows.map((r) => r.nome_guerra).sort();

  it('a enquete: vota o QBMG; com a opção ligada, também QOC e QOA; um quadro de outro nome nunca', async () => {
    expect(await nomesDe(await votantes(api.banco, enquete(false), hojeRecife()))).toEqual(['SOLDADO']);
    expect(await nomesDe(await votantes(api.banco, enquete(true), hojeRecife()))).toEqual(['CAPQOA', 'CAPQOC', 'SOLDADO']);
    expect(await nomesDe(await candidatos(api.banco, enquete(true), { jornada: 'pronto' }, hojeRecife()))).toEqual(['SOLDADO']);
  });

  it('a visão não usa a regra: a marca "de oficiais" de cada quadro só NASCE igual a ela (a caixa das Configurações pode mudá-la depois)', async () => {
    const { rows } = await api.banco.query<{ sigla: string; oficial: boolean }>("select sigla, oficial from quadro where sigla in ('QOC', 'QOA', 'QBMG', 'QOX')");
    expect(rows.length).toBe(4);
    for (const q of rows) expect([q.sigla, q.oficial]).toEqual([q.sigla, ehOficialPeloQuadro(q.sigla)]);
  });
});

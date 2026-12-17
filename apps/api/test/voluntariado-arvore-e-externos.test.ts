import type { VoluntariadoDoMes } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { voluntariadoDoMes } from '../src/voluntariado/leitura.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.247: a lista do Voluntariado traz a árvore inteira de baixo, o alcance da competência Escalas e os externos (só para ver), cada militar com a seção da lotação.
// Cenário fictício (D7): o 2º GB com a 1ª SB e a 2ª SB; a 8ª SB fica em outro ramo (um grupamento sob a raiz). Em dezembro de 2026 a 1ª SB tem a competência Escalas alcançando a 8ª SB; em novembro não há competência.
// Matrículas 107xxx-x.
let api: ApiDeTeste;
let gb: string;
let sb1: string;
let sb2: string;
let sb8: string;
let outroRamo: string;
let posto: string;
const militar: Record<string, string> = {};
const SEM_COMPETENCIA = '2026-11';
const COM_COMPETENCIA = '2026-12';
let seq = 0;

type Periodo = { unidade: string; desde?: string; ate?: string | null; ativo?: boolean };
async function criar(nome: string, ...periodos: Periodo[]) {
  seq++;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `107${String(seq).padStart(3, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome });
  for (const p of periodos) {
    await inserir(api.banco, 'rastreio', {
      militar_id: militar[nome], unidade_id: p.unidade, jornada: 'adm', desde: p.desde ?? '2026-01-01', ate: p.ate ?? null, ...(p.ativo === false ? { situacao_id: await situacaoDoMilitar(api.banco, 'Desativado') } : {}),
    });
  }
}
const lista = (unidade: string, mes: string): Promise<VoluntariadoDoMes> => voluntariadoDoMes(api.banco, unidade, mes);
const nomes = (r: VoluntariadoDoMes) => r.militares.map((m) => m.nomeGuerra);
const daLista = (r: VoluntariadoDoMes, nome: string) => r.militares.find((m) => m.nomeGuerra === nome);

beforeAll(async () => {
  api = await montarApi();
  gb = api.ids.gb;
  sb1 = api.ids.secao;
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [gb])).rows[0]!.id;
  outroRamo = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: 'GRUPAMENTO FICTÍCIO', nome: 'Grupamento fictício', mae_id: api.ids.raiz, desde: '2020-01-01' });
  sb8 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: '8ª Seção de Bombeiros', mae_id: outroRamo, desde: '2020-01-01' });
  posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  await inserir(api.banco, 'competencia', { unidade_id: sb1, assunto: 'escalas', alcance_unidade_id: sb8, desde: `${COM_COMPETENCIA}-01` });

  await criar('CHEFEGB', { unidade: gb });
  await criar('ALFA1', { unidade: sb1 });
  await criar('BRAVO1', { unidade: sb1 });
  await criar('CHARLIE2', { unidade: sb2 });
  await criar('DELTA8', { unidade: sb8 });
  await criar('DESATIVADO1', { unidade: sb1, ativo: false });
  // transferido no meio do mês entre duas seções da árvore: 10 dias na 1ª SB e o resto (20) na 2ª SB, em novembro
  await criar('MUDOU', { unidade: sb1, ate: '2026-11-10' }, { unidade: sb2, desde: '2026-11-11' });
  // externo: lotado na 8ª SB (fora da árvore do 2º GB e da 1ª SB em novembro), com vínculo externo na 1ª SB
  await criar('EXTERNO8', { unidade: sb8 });
  await inserir(api.banco, 'vinculo_externo', { militar_id: militar.EXTERNO8, unidade_id: sb1, desde: '2026-11-01' });
  // externo que, em dezembro, está também no alcance da competência (lotado na 8ª SB): aparece como lotado
  // o vínculo externo do DELTA8 com a 1ª SB tem o mesmo efeito
  await inserir(api.banco, 'vinculo_externo', { militar_id: militar.DELTA8, unidade_id: sb1, desde: '2026-11-01' });
  // marcações do ALFA1: o dia 5 com duas faixas que se tocam (conta 1 dia) e o dia 6
  for (const [d, i, f] of [[5, 480, 720], [5, 600, 900], [6, 480, 720]] as const) {
    await inserir(api.banco, 'disponibilidade', { militar_id: militar.ALFA1, data: `${SEM_COMPETENCIA}-${String(d).padStart(2, '0')}`, inicio_min: i, fim_min: f, origem: 'manual' });
  }
});
afterAll(async () => {
  await api.fechar();
});

describe('a lista do Voluntariado pela árvore', () => {
  it('o 2º GB vê os seus e os das SBs, agrupados: cada militar leva a seção da lotação', async () => {
    const r = await lista(gb, SEM_COMPETENCIA);
    expect(r.secoes.map((s) => s.sigla)).toEqual(['2º GB', '1ª SB', '2ª SB']);
    expect(r.secoes[0]).toEqual({ unidadeId: gb, sigla: '2º GB' });
    // os dois de fora (vínculo externo na 1ª SB) vêm à parte, sem seção na lista
    expect(r.militares.filter((m) => !m.externo).map((m) => m.nomeGuerra)).toEqual(['ALFA1', 'BRAVO1', 'CHARLIE2', 'CHEFEGB', 'MUDOU']);
    expect(daLista(r, 'CHEFEGB')!.secao.sigla).toBe('2º GB');
    expect(daLista(r, 'ALFA1')!.secao).toEqual({ unidadeId: sb1, sigla: '1ª SB' });
    expect(daLista(r, 'CHARLIE2')!.secao.sigla).toBe('2ª SB');
    expect(daLista(r, 'ALFA1')!.externo).toBeUndefined();
  });

  it('a 1ª SB vê os seus e os do alcance da competência Escalas: os da 8ª SB entram com a seção 8ª SB', async () => {
    const r = await lista(sb1, COM_COMPETENCIA);
    expect(nomes(r)).toEqual(['ALFA1', 'BRAVO1', 'DELTA8', 'EXTERNO8']);
    expect(r.secoes.map((s) => s.sigla)).toEqual(['1ª SB', '8ª SB']);
    expect(daLista(r, 'DELTA8')!.secao).toEqual({ unidadeId: sb8, sigla: '8ª SB' });
    expect(daLista(r, 'EXTERNO8')!.secao.sigla).toBe('8ª SB');
  });

  it('o externo trazido para a 1ª SB aparece com a origem e fica fora das seções', async () => {
    const r = await lista(sb1, SEM_COMPETENCIA);
    expect(daLista(r, 'EXTERNO8')).toMatchObject({ externo: { origem: '8ª SB' }, secao: { sigla: '8ª SB' } });
    expect(r.secoes.map((s) => s.sigla)).toEqual(['1ª SB']);
    expect(nomes(r)).toEqual(['ALFA1', 'BRAVO1', 'DELTA8', 'EXTERNO8', 'MUDOU']);
  });

  it('o externo que também está no alcance aparece como lotado, e não em "De fora"', async () => {
    const r = await lista(sb1, COM_COMPETENCIA);
    expect(daLista(r, 'EXTERNO8')!.externo).toBeUndefined();
    expect(daLista(r, 'DELTA8')!.externo).toBeUndefined();
    expect(r.militares.filter((m) => m.nomeGuerra === 'EXTERNO8')).toHaveLength(1);
  });

  it('o transferido no mês aparece uma vez, na seção do maior trecho', async () => {
    const r = await lista(gb, SEM_COMPETENCIA);
    expect(r.militares.filter((m) => m.nomeGuerra === 'MUDOU')).toHaveLength(1);
    expect(daLista(r, 'MUDOU')!.secao.sigla).toBe('2ª SB');
  });

  it('o seletor na 2ª SB, sem nada abaixo, mostra só os dela, num grupo', async () => {
    const r = await lista(sb2, SEM_COMPETENCIA);
    expect(nomes(r)).toEqual(['CHARLIE2', 'MUDOU']);
    expect(r.secoes.map((s) => s.sigla)).toEqual(['2ª SB']);
    expect(r.militares.every((m) => m.externo === undefined)).toBe(true);
    expect(Object.keys(r.militares[0]!).sort()).toEqual(['correcoes', 'dias', 'equipe', 'jornada', 'lancado', 'matricula', 'militarId', 'nomeGuerra', 'peloMilitar', 'posto', 'secao', 'voluntarioPjes']);
  });

  it('quem não pode ser escalado não entra, em nenhuma das origens', async () => {
    expect(nomes(await lista(gb, SEM_COMPETENCIA))).not.toContain('DESATIVADO1');
    expect(nomes(await lista(sb1, COM_COMPETENCIA))).not.toContain('DESATIVADO1');
  });

  it('os dias continuam iguais: faixas sobrepostas no mesmo dia contam 1 dia', async () => {
    const r = await lista(gb, SEM_COMPETENCIA);
    expect(daLista(r, 'ALFA1')!.dias).toBe(2);
    expect(daLista(r, 'BRAVO1')!.dias).toBe(0);
  });

  it('pela rota: quem tem poder no 2º GB lê a lista com a árvore', async () => {
    const r = await api.pedir('gestorGb', 'GET', `/api/unidades/${gb}/voluntariado/${SEM_COMPETENCIA}`);
    expect(r.status).toBe(200);
    const corpo = (await r.json()) as VoluntariadoDoMes;
    expect(corpo.secoes.map((s) => s.sigla)).toEqual(['2º GB', '1ª SB', '2ª SB']);
  });

  it('sem ninguém: lista e seções vazias', async () => {
    expect(await lista(sb1, '2024-01')).toEqual({ mes: '2024-01', militares: [], secoes: [] });
  });
});

describe('o tráfego da lista', () => {
  it('o número de consultas não cresce com o número de militares', async () => {
    const medir = async () => (await noPedido(() => voluntariadoDoMes(api.banco, gb, SEM_COMPETENCIA))).medida;
    const antes = await medir();
    for (let i = 0; i < 200; i++) await criar(`MASSA${i}`, { unidade: i % 2 ? sb1 : sb2 });
    const depois = await medir();
    expect((await lista(gb, SEM_COMPETENCIA)).militares.length).toBeGreaterThan(200);
    expect(depois.consultas).toBe(antes.consultas);
    expect(depois.consultas).toBeLessThanOrEqual(6);
  }, 60_000);
});

import { somarMeses } from 'contratos';
import { diasDoMes } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { equipeDoDia1, planejarPreEscala, tamanhoDoCiclo } from '../src/escala/pre-escala.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir } from './banco-teste.ts';

// 6.98.1: o tamanho do ciclo do Pronto é a regra CICLO_DO_PRONTO_EQUIPES da unidade (vigência por mês). Cenário fictício (D7): a 1ª SB com as quatro equipes padrão e a Echo (posição 5, criada nela),
// um militar por equipe, o Pronto A e B e uma escala. A regra vale 5 a partir de `mes` (o mês seguinte) e volta a 4 em `mesDe4`.
let api: ApiDeTeste;
let escala: string;
let pronto: string;
let turnoA: string;
let outraSecao: string;
const equipe: Record<string, string> = {};
const militar: Record<string, string> = {};
const atual = hojeRecife().slice(0, 7);
const mes = somarMeses(atual, 1);
const mesDe4 = somarMeses(atual, 3);
const dia = (m: string, n: number) => `${m}-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const regra = (unidadeId: string, valor: number, vigencia: string) => api.pedir('gestorGb', 'POST', `/api/unidades/${unidadeId}/parametros`, { chave: 'CICLO_DO_PRONTO_EQUIPES', valor: String(valor), vigencia });
const dosDias = (novas: { militarId: string; data: string; turnoId: string }[], nome: string) => novas.filter((n) => n.militarId === militar[nome] && n.turnoId === turnoA).map((n) => n.data);

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  const posto = await inserir(api.banco, 'posto_grad', { sigla: 'SD-CI', nome: 'Soldado CI', ordem: 941 });
  for (const nome of ['Alfa', 'Bravo', 'Charlie', 'Delta']) equipe[nome] = await equipePadrao(api.banco, nome);
  equipe.Echo = await inserir(api.banco, 'equipe', { unidade_id: api.ids.secao, nome: 'Echo', tipo: 'pronto', posicao_ciclo: 5 });
  for (const [i, nome] of ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Echo'].entries()) {
    militar[nome] = await inserir(api.banco, 'militar', { matricula: `1070${i}1-${i}`, posto_grad_id: posto, nome_guerra: nome.toUpperCase(), antiguidade: 300 + i });
    await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, equipe_id: equipe[nome], jornada: 'pronto', desde: `${atual}-01` });
  }
  const s = (await (await api.pedir('escalante', 'POST', `${secao()}/servicos`, { nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()) as { id: string };
  pronto = s.id;
  turnoA = (await (await api.pedir('escalante', 'POST', `/api/servicos/${pronto}/turnos`, { letra: 'A', inicio: '08:00', fim: '20:00' })).json()).turnos[0].id;
  await api.pedir('escalante', 'POST', `/api/servicos/${pronto}/turnos`, { letra: 'B', inicio: '20:00', fim: '08:00' });
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [pronto] })).status).toBe(200);
  expect((await regra(api.ids.secao, 5, mes)).status).toBeLessThan(300);
  expect((await regra(api.ids.secao, 4, mesDe4)).status).toBeLessThan(300);
});
afterAll(async () => {
  await api.fechar();
});

describe('o tamanho do ciclo', () => {
  it('vale o da regra em vigor no mês; a unidade sem regra própria herda o da de cima; sem nenhuma, 4 (Review Focus 5)', async () => {
    expect(await tamanhoDoCiclo(api.banco, api.ids.secao, atual)).toBe(4);
    expect(await tamanhoDoCiclo(api.banco, api.ids.secao, mes)).toBe(5);
    expect(await tamanhoDoCiclo(api.banco, api.ids.secao, mesDe4)).toBe(4);
    // a 2ª SB não tem regra: sem nenhuma acima, 4; com a do 2º GB, a dele
    expect(await tamanhoDoCiclo(api.banco, outraSecao, mes)).toBe(4);
    expect((await regra(api.ids.gb, 3, mes)).status).toBeLessThan(300);
    expect(await tamanhoDoCiclo(api.banco, outraSecao, mes)).toBe(3);
    expect(await tamanhoDoCiclo(api.banco, api.ids.secao, mes)).toBe(5);
  });
});

describe('o ciclo de 5 equipes', () => {
  it('a prévia escala a equipe da posição 5 a cada 5 dias, e a da posição 1 nos outros dias dela', async () => {
    const { novas, previa } = await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao);
    const dias = diasDoMes(mes);
    expect(previa.equipes.map((e) => e.nome)).toEqual(['Alfa', 'Bravo', 'Charlie', 'Delta', 'Echo']);
    expect(dosDias(novas, 'Echo')).toEqual(dias.filter((_, i) => i % 5 === 4));
    expect(dosDias(novas, 'Alfa')).toEqual(dias.filter((_, i) => i % 5 === 0));
    expect(dosDias(novas, 'Delta')).toEqual(dias.filter((_, i) => i % 5 === 3));
    expect(previa.avisos.filter((a) => /ciclo|equipe/i.test(a))).toEqual([]);
  });

  it('o ciclo que mudou de tamanho pede a equipe do dia 1: a detecção pelo mês anterior não vale (Review Focus 1)', async () => {
    // o Pronto A do mês anterior (ciclo de 4) apontaria uma equipe, mas a conta não vale para um ciclo de outro tamanho
    for (const d of diasDoMes(atual).slice(-6)) {
      const doDia = ['Alfa', 'Bravo', 'Charlie', 'Delta'][(diasDoMes(atual).indexOf(d)) % 4]!;
      await inserir(api.banco, 'alocacao', { militar_id: militar[doDia], escala_id: escala, servico_id: pronto, turno_id: turnoA, data: d, origem: 'manual' });
    }
    expect(await equipeDoDia1(api.banco, api.ids.secao, mes)).toEqual({ equipeId: null, motivo: 'O ciclo do Pronto mudou de tamanho neste mês: escolha a equipe do dia 1.' });
    const { previa, novas } = await planejarPreEscala(api.banco, escala, mes, null, api.ids.secao);
    expect(previa.equipeUsada).toBeNull();
    expect(previa.equipeDetectada).toEqual({ equipeId: null, motivo: 'O ciclo do Pronto mudou de tamanho neste mês: escolha a equipe do dia 1.' });
    expect(novas).toEqual([]);
    expect(previa.avisos).toContain('Escolha a equipe do dia 1.');
    // no mês seguinte, o tamanho é o mesmo do anterior: a detecção volta a valer
    expect((await equipeDoDia1(api.banco, api.ids.secao, somarMeses(mes, 1))).motivo).not.toMatch(/mudou de tamanho/);
  });

  it('gerar de novo no mesmo mês vale a equipe do dia 1 que o Pronto já gravado implica, na conta do tamanho do mês (Review Focus 4)', async () => {
    // a Echo (posição 5) trabalha no dia 5 do mês: com 5 equipes, a ALFA é a do dia 1; na conta de 4 daria a DELTA
    await inserir(api.banco, 'alocacao', { militar_id: militar.Echo, escala_id: escala, servico_id: pronto, turno_id: turnoA, data: dia(mes, 5), origem: 'manual' });
    const { previa } = await planejarPreEscala(api.banco, escala, mes, null, api.ids.secao);
    expect(previa.equipeNoMes).toEqual({ id: equipe.Alfa, nome: 'Alfa' });
    expect(previa.equipeUsada).toEqual({ id: equipe.Alfa, nome: 'Alfa' });
  });
});

describe('o ciclo e as equipes que não batem', () => {
  it('a equipe desligada pela seção sai da pré-escala a partir do mês dela e a prévia avisa do desencontro e de quem ficou sem equipe', async () => {
    const mesSeguinte = somarMeses(mes, 1);
    await inserir(api.banco, 'equipe_desligada', { equipe_id: equipe.Delta, unidade_id: api.ids.secao, desde: `${mesSeguinte}-01` });
    // antes do mês do desligamento, a Delta segue no ciclo
    expect((await planejarPreEscala(api.banco, escala, mes, equipe.Alfa!, api.ids.secao)).previa.equipes.map((e) => e.nome)).toContain('Delta');
    const { previa, novas } = await planejarPreEscala(api.banco, escala, mesSeguinte, equipe.Alfa!, api.ids.secao);
    expect(previa.equipes.map((e) => e.nome)).toEqual(['Alfa', 'Bravo', 'Charlie', 'Echo']);
    expect(novas.filter((n) => n.militarId === militar.Delta)).toEqual([]);
    expect(previa.avisos).toContain('O ciclo do Pronto tem 5 equipes, mas a unidade tem 4 equipes do Pronto ativas.');
    expect(previa.avisos).toContain('1 militar do Pronto está sem equipe e não entra na pré-escala: SD-CI DELTA.');
  });

  it('a equipe da posição 5 com o ciclo de 4 fica fora da pré-escala e a prévia avisa (Review Focus 2)', async () => {
    const { previa, novas } = await planejarPreEscala(api.banco, escala, mesDe4, equipe.Alfa!, api.ids.secao);
    expect(previa.equipes.map((e) => e.nome)).toEqual(['Alfa', 'Bravo', 'Charlie']);
    expect(novas.filter((n) => n.militarId === militar.Echo)).toEqual([]);
    expect(previa.avisos).toContain('A equipe Echo está na posição 5, fora do ciclo de 4: a pré-escala não a escala.');
    // Alfa, Bravo, Charlie e a Echo são as do Pronto ativas (a Delta está desligada): 4 e 4, sem desencontro
    expect(previa.avisos.some((a) => a.startsWith('O ciclo do Pronto tem'))).toBe(false);
  });

  it('com o ciclo e as equipes iguais mas uma posição vazia, a prévia avisa que os dias dela ficam sem Pronto (revisão final)', async () => {
    // mesDe4: o ciclo é 4, a Delta está desligada (mês anterior) e a Echo é a 5ª: 4 ativas = 4 do ciclo, mas a posição 4 está vazia
    const { previa } = await planejarPreEscala(api.banco, escala, mesDe4, equipe.Alfa!, api.ids.secao);
    expect(previa.avisos).toContain('Ninguém na posição 4 do ciclo: os dias dela ficam sem Pronto.');
  });
});

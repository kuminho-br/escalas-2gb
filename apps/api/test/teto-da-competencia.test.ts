import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { alcancesDe, podeNoAssunto } from '../src/acesso.ts';
import { competenciasDaUnidade } from '../src/cadastros/competencias.ts';
import { hojeRecife } from '../src/datas.ts';
import { competenciasDeEscalas, noAlcanceNoDia } from '../src/escala/alcance-de-escalas.ts';
import { inserir } from './banco-teste.ts';
import { criarMilitar, divisoesDoGb, entrarComo, montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.121 (item 137, decisão do usuário de 5/12): o poder da competência sobe a partir da unidade que a recebeu (a dona) e para na unidade do alcance, se ela é a dona ou está acima dela; na própria
// dona, se o alcance está abaixo; senão, no ancestral comum mais próximo das duas. Acima do teto, a posição já dá o poder. Árvore fictícia: CBMPE > DGO > DInter/1 > 2º GB > (DivOp > 8ª SB) e DA.
let api: ApiDeTeste;
const hoje = hojeRecife();
const unidade: Record<string, string> = {};
const NIVEIS = ['8ª SB', 'DivOp', '2º GB', 'DInter/1', 'DGO', 'CBMPE', 'DA'];

beforeAll(async () => {
  api = await montarApi();
  const { da, divOp } = await divisoesDoGb(api);
  Object.assign(unidade, { CBMPE: api.ids.raiz, '2º GB': api.ids.gb, DA: da, DivOp: divOp });
  for (const sigla of ['DGO', 'DInter/1']) unidade[sigla] = (await api.banco.query<{ id: string }>('select id from unidade where sigla = $1', [sigla])).rows[0]!.id;
  unidade['8ª SB'] = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: '8ª SB de teste', mae_id: divOp, desde: '2026-01-01' });
});
afterAll(async () => {
  await api.fechar();
});
afterEach(async () => {
  await api.banco.query("delete from competencia where assunto = 'escalas'");
});

const competencia = (dona: string, alcance: string) =>
  inserir(api.banco, 'competencia', { unidade_id: unidade[dona], assunto: 'escalas', alcance_unidade_id: unidade[alcance], inclui_abaixo: true, desde: '2026-01-01' });

/** Em quais unidades a competência Escalas alcança a unidade `alcance`: a lista das competências e o trecho SQL do dia têm de concordar. */
async function valeEm(alcance: string) {
  const pelaLista: string[] = [];
  const peloTrecho: string[] = [];
  for (const n of NIVEIS) {
    if ((await competenciasDeEscalas(api.banco, unidade[n]!, hoje, hoje)).some((k) => k.unidadeId === unidade[alcance])) pelaLista.push(n);
    if ((await api.banco.query<{ ok: boolean }>(`select ${noAlcanceNoDia('$1::uuid', 2, 3)} as ok`, [unidade[alcance], unidade[n], hoje])).rows[0]!.ok) peloTrecho.push(n);
  }
  expect(peloTrecho).toEqual(pelaLista);
  return pelaLista;
}
const listadaEm = async (n: string) => (await competenciasDaUnidade(api.banco, unidade[n]!, hoje)).filter((k) => k.assunto === 'escalas');

describe('o teto do poder da competência (item 137)', () => {
  it('dona 8ª SB e alcance DA: vale na 8ª SB, na DivOp e no 2º GB (o ancestral comum), e não acima', async () => {
    await competencia('8ª SB', 'DA');
    expect(await valeEm('DA')).toEqual(['8ª SB', 'DivOp', '2º GB']);
    expect(await listadaEm('CBMPE')).toEqual([]);
    expect(await listadaEm('DInter/1')).toEqual([]);
    expect(await listadaEm('2º GB')).toMatchObject([{ alcanceSigla: 'DA', daUnidadeSigla: '8ª SB', propria: false }]);
    expect(await listadaEm('8ª SB')).toMatchObject([{ propria: true }]);
  });

  it('o alcance acima da dona (dona 8ª SB, alcance DivOp): vale na 8ª SB e na DivOp, e não no 2º GB', async () => {
    await competencia('8ª SB', 'DivOp');
    expect(await valeEm('DivOp')).toEqual(['8ª SB', 'DivOp']);
    expect(await listadaEm('2º GB')).toEqual([]);
  });

  it('o alcance abaixo da dona (dona DivOp, alcance 8ª SB): vale só na DivOp', async () => {
    await competencia('DivOp', '8ª SB');
    expect(await valeEm('8ª SB')).toEqual(['DivOp']);
    expect(await listadaEm('2º GB')).toEqual([]);
  });

  it('o alcance igual à dona: vale só na dona', async () => {
    await competencia('DivOp', 'DivOp');
    expect(await valeEm('DivOp')).toEqual(['DivOp']);
    expect(await listadaEm('2º GB')).toEqual([]);
    expect(await listadaEm('DivOp')).toMatchObject([{ propria: true }]);
  });

  it('quem tem nível só na DInter/1 não recebe a DA pela competência; quem tem no 2º GB recebe', async () => {
    await competencia('8ª SB', 'DA');
    const deCima = await entrarComo(api, { matricula: '100970-1', nome: 'TETODINTER', nivel: { papel: 'gestor', unidadeId: unidade['DInter/1']! } });
    const doGb = await entrarComo(api, { matricula: '100971-1', nome: 'TETOGB', nivel: { papel: 'gestor', unidadeId: unidade['2º GB']! } });
    const pelaCompetencia = async (usuarioId: string) => (await alcancesDe(api.banco, usuarioId, 'escalas', hoje)).filter((a) => a.origem === 'competencia').map((a) => a.unidadeId);
    expect(await pelaCompetencia(deCima.usuarioId)).toEqual([]);
    expect(await pelaCompetencia(doGb.usuarioId)).toEqual([unidade.DA]);
  });

  it('podeNoAssunto não muda: acima do teto a posição já dá o poder (nível no CBMPE continua podendo no militar da DA)', async () => {
    await competencia('8ª SB', 'DA');
    const daDa = await criarMilitar(api, { matricula: '100972-1', email: null, unidadeId: unidade.DA! });
    const raiz = await entrarComo(api, { matricula: '100973-1', nome: 'TETORAIZ', nivel: { papel: 'gestor', unidadeId: unidade.CBMPE! } });
    const daSb = await entrarComo(api, { matricula: '100974-1', nome: 'TETOSB', nivel: { papel: 'escalante', unidadeId: unidade['8ª SB']! } });
    expect(await podeNoAssunto(api.banco, raiz.usuarioId, 'escalas', { militarId: daDa }, hoje)).toBe(true);
    expect(await podeNoAssunto(api.banco, daSb.usuarioId, 'escalas', { militarId: daDa }, hoje)).toBe(true);
  });
});

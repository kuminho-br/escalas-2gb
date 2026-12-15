import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Banco } from '../src/banco/banco.ts';
import { alcancesDeEscalas, competenciasDeEscalas, noAlcance, nomeDoGrupoDoAlcance } from '../src/escala/alcance-de-escalas.ts';
import { bancoDeTeste, inserir } from './banco-teste.ts';

// 6.95, Task 1 (6.104: o poder sobe): quais unidades a competência Escalas da unidade alcança. Árvore: a Divisão (DivOp) com a 1ª SB embaixo (e uma unidade debaixo dela); a DA ao lado, com uma seção dentro.
let banco: Banco;
let divisao: string;
let sb1: string;
let da: string;
let secaoDaDa: string;
let abaixoDaSb1: string;
let outra: string;

const idDe = async (sigla: string) => (await banco.query<{ id: string }>('select id from unidade where sigla = $1', [sigla])).rows[0]!.id;

beforeAll(async () => {
  banco = await bancoDeTeste();
  [divisao, sb1, da, outra] = [await idDe('DivOp'), await idDe('1ª SB'), await idDe('DA'), await idDe('2ª SB')];
  await banco.query('update unidade set mae_id = $2 where id = $1', [sb1, divisao]);
  secaoDaDa = await inserir(banco, 'unidade', { mae_id: da, sigla: 'SPT', nome: 'Seção de Teste', tipo: 'secao', desde: '2026-01-01' });
  abaixoDaSb1 = await inserir(banco, 'unidade', { mae_id: sb1, sigla: 'SPA', nome: 'Unidade abaixo da 1ª SB de teste', tipo: 'secao', desde: '2026-01-01' });
});
afterAll(async () => {
  await banco.fechar();
});

const competencia = (d: { unidade: string; alcance: string; assunto?: string; abaixo?: boolean; desde?: string; ate?: string | null }) =>
  inserir(banco, 'competencia', { unidade_id: d.unidade, assunto: d.assunto ?? 'escalas', alcance_unidade_id: d.alcance, inclui_abaixo: d.abaixo ?? true, desde: d.desde ?? '2026-01-01', ate: d.ate ?? null });
const apagar = () => banco.query('delete from competencia');
const dezembro = () => alcancesDeEscalas(banco, divisao, '2026-12-01', '2026-12-31');

describe('o alcance de Escalas', () => {
  it('a competência da unidade de baixo vale para a de cima, e a de cima não desce', async () => {
    await apagar();
    await competencia({ unidade: sb1, alcance: da });
    expect(await dezembro()).toEqual([{ unidadeId: da, sigla: 'DA', incluiAbaixo: true, desde: '2026-01-01', ate: null }]);
    // não desce para a unidade de baixo da dona nem passa para o lado
    for (const unidade of [abaixoDaSb1, outra]) expect(await alcancesDeEscalas(banco, unidade, '2026-12-01', '2026-12-31')).toEqual([]);
    await apagar();
    await competencia({ unidade: divisao, alcance: da });
    expect(await alcancesDeEscalas(banco, sb1, '2026-12-01', '2026-12-31')).toEqual([]);
  });

  it('a Grade da DivOp usa a competência Escalas da 1ª SB; a da unidade abaixo da 1ª SB não usa', async () => {
    await apagar();
    await competencia({ unidade: sb1, alcance: da });
    expect((await competenciasDeEscalas(banco, divisao, '2026-12-01', '2026-12-31')).map((k) => k.unidadeId)).toEqual([da]);
    expect(await competenciasDeEscalas(banco, abaixoDaSb1, '2026-12-01', '2026-12-31')).toEqual([]);
  });

  it('competência de Pecúlio não conta', async () => {
    await apagar();
    await competencia({ unidade: sb1, alcance: da, assunto: 'peculio' });
    expect(await dezembro()).toEqual([]);
  });

  it('competência fora do período não conta', async () => {
    await apagar();
    await competencia({ unidade: divisao, alcance: da, ate: '2026-11-30' });
    await competencia({ unidade: sb1, alcance: outra, desde: '2027-01-01' });
    expect(await dezembro()).toEqual([]);
  });

  it('duas competências com o mesmo alcance viram um item, com as de baixo somadas e o período que cobre as duas; a ordem é pela sigla', async () => {
    await apagar();
    await competencia({ unidade: sb1, alcance: da, abaixo: false, desde: '2026-02-01', ate: '2026-12-10' });
    await competencia({ unidade: divisao, alcance: da, abaixo: true, desde: '2026-01-01', ate: '2026-12-31' });
    await competencia({ unidade: sb1, alcance: outra, abaixo: false });
    expect(await dezembro()).toEqual([
      { unidadeId: outra, sigla: '2ª SB', incluiAbaixo: false, desde: '2026-01-01', ate: null },
      { unidadeId: da, sigla: 'DA', incluiAbaixo: true, desde: '2026-01-01', ate: '2026-12-31' },
    ]);
  });

  it('a ordem pela sigla segue os números: a 2ª SB antes da 10ª SB (6.206)', async () => {
    await apagar();
    const gb = await idDe('2º GB');
    const decima = await inserir(banco, 'unidade', { mae_id: gb, sigla: '10ª SB', nome: '10ª Seção de Bombeiros', tipo: 'secao', desde: '2026-01-01' });
    await competencia({ unidade: sb1, alcance: decima });
    await competencia({ unidade: sb1, alcance: outra });
    expect((await dezembro()).map((x) => x.sigla)).toEqual(['2ª SB', '10ª SB']);
    expect((await competenciasDeEscalas(banco, divisao, '2026-12-01', '2026-12-31')).map((x) => x.sigla)).toEqual(['2ª SB', '10ª SB']);
    await apagar();
    await banco.query('delete from unidade where id = $1', [decima]);
  });

  it('noAlcance diz se a unidade está num alcance: a própria sempre, as de baixo só quando inclui', async () => {
    const dentro = async (unidade: string, abaixo: boolean) =>
      (await banco.query<{ ok: boolean }>(`select ${noAlcance('$1::uuid', 2, 3)} as ok`, [unidade, [da], [abaixo]])).rows[0]!.ok;
    expect(await dentro(da, false)).toBe(true);
    expect(await dentro(secaoDaDa, false)).toBe(false);
    expect(await dentro(secaoDaDa, true)).toBe(true);
    expect(await dentro(sb1, true)).toBe(false);
  });

  it('nome do grupo', () => {
    expect(nomeDoGrupoDoAlcance('DA')).toBe('Efetivo da DA');
    expect(nomeDoGrupoDoAlcance('2º GB')).toBe('Efetivo do 2º GB');
  });
});

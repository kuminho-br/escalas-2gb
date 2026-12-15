import { mesPorExtenso, type Cota } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { formulario, planilha } from './planilha-teste.ts';

// 6.218: a importação da planilha de cotas aceita o serviço fixo da cadeia (o JES de cima), como a tela Cotas (6.211). Dados fictícios; a "9ª SB" e a "8ª SB" estão no lugar da 2ª SB do piloto.
let api: ApiDeTeste;
let dinter: string;
let semProprio: string; // a unidade do piloto: o JES é o da DInter/1
let comProprio: string; // a unidade que tem o JES dela e o de cima
const jes = {} as Record<'dinter' | 'proprio' | 'irma', string>;
const CAB = ['MÊS', 'SB', 'OPERAÇÃO', 'SERVIÇO', 'QUANTIDADE', 'PRIORIDADE'];
const MES = '2027-02';
type Celula = string | number | null;

async function importar(unidade: string, linhas: Celula[][], confirmar = false) {
  const r = await api.pedir('admin', 'POST', `/api/unidades/${unidade}/importacao/cotas${confirmar ? '?confirmar=1' : ''}`, formulario(await planilha({ COTAS: [CAB, ...linhas] })));
  expect(r.status).toBe(200);
  return r.json();
}
const cotas = async (unidade: string, mes = MES): Promise<Cota[]> => (await api.pedir('admin', 'GET', `/api/unidades/${unidade}/cotas?mes=${mes}`)).json();
const doBanco = async (unidade: string, mes = MES) => (await api.banco.query<{ servico_id: string; quantidade: number }>('select servico_id, quantidade from cota where unidade_id = $1 and mes = $2::date order by prioridade', [unidade, `${mes}-01`])).rows;
const servico = (unidade: string, nome: string, tipo = 'pjes') => inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo, cor: '#6E56A8' });

beforeAll(async () => {
  api = await montarApi();
  dinter = (await api.banco.query<{ id: string }>("select id from unidade where sigla = 'DInter/1'")).rows[0]!.id;
  semProprio = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: '9ª Seção fictícia', mae_id: api.ids.gb, desde: '2026-01-01' });
  comProprio = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: '8ª Seção fictícia', mae_id: api.ids.gb, desde: '2026-01-01' });
  jes.dinter = await servico(dinter, 'JES');
  jes.proprio = await servico(comProprio, 'JES');
  jes.irma = await servico(api.ids.secao, 'JES'); // o JES da 1ª SB: de fora da cadeia da 9ª SB e da 8ª SB
  await servico(api.ids.secao, 'Saldo', 'ordinario'); // o fixo da 1ª SB, que a 9ª SB e a 8ª SB não enxergam
});
afterAll(async () => {
  await api.fechar();
});

describe('a importação de cotas e o fixo da cadeia', () => {
  it('na unidade sem JES próprio, a planilha com o JES da DInter/1 entra, e a cota fica no serviço que a tela mostra', async () => {
    const linhas: Celula[][] = [[MES, '', '', 'JES', 8, 1]];
    const previa = await importar(semProprio, linhas);
    expect(previa.problemas).toEqual([]);
    expect(previa.novos).toEqual([{ chave: `${MES}|JES`, descricao: `JES em ${mesPorExtenso(MES)}: 8` }]);
    expect((await importar(semProprio, linhas, true)).gravados).toBe(1);
    expect(await doBanco(semProprio)).toEqual([{ servico_id: jes.dinter, quantidade: 8 }]);
    expect((await cotas(semProprio)).map((c) => [c.servico, c.servicoId, c.quantidade])).toEqual([['JES', jes.dinter, 8]]);
  });

  it('importar de novo o mesmo arquivo não grava nada', async () => {
    const linhas: Celula[][] = [[MES, '', '', 'JES', 8, 1]];
    const previa = await importar(semProprio, linhas);
    expect(previa).toMatchObject({ novos: [], alterados: [], iguais: 1, problemas: [] });
    expect((await importar(semProprio, linhas, true)).gravados).toBe(0);
    expect(await doBanco(semProprio)).toHaveLength(1);
  });

  it('com o JES próprio e o de cima, vale o mais próximo (o próprio): uma cota só, nunca duas', async () => {
    const linhas: Celula[][] = [[MES, '', '', 'JES', 6, 1]];
    expect((await importar(comProprio, linhas, true)).gravados).toBe(1);
    expect(await doBanco(comProprio)).toEqual([{ servico_id: jes.proprio, quantidade: 6 }]);
  });

  it('com a cota do mês já lançada no JES de cima, o JES da planilha a ALTERA (não cria a segunda, nem recusa)', async () => {
    const mes = '2027-03';
    expect((await api.pedir('admin', 'POST', `/api/unidades/${comProprio}/cotas`, { mes, servicoId: jes.dinter, quantidade: 4, prioridade: 1 })).status).toBe(201);
    const linhas: Celula[][] = [[mes, '', '', 'JES', 9, 1]];
    const previa = await importar(comProprio, linhas);
    expect(previa.problemas).toEqual([]);
    expect(previa.novos).toEqual([]);
    expect(previa.alterados).toHaveLength(1);
    expect((await importar(comProprio, linhas, true)).gravados).toBe(1);
    expect(await doBanco(comProprio, mes)).toEqual([{ servico_id: jes.dinter, quantidade: 9 }]);
  });

  it('o JES de uma unidade fora da cadeia é recusado com a frase de hoje, e o resto da planilha entra', async () => {
    const previa = await importar(semProprio, [['2027-04', '', '', 'Saldo', 3, 1], ['2027-04', '', '', 'JES', 5, 2]]);
    expect(previa.problemas).toEqual([{ aba: 'COTAS', linha: 2, mensagem: 'Serviço Saldo não cadastrado', solucao: 'Cadastre o serviço na tela de Turnos (ou importe as abas TURNOS e ESCALAS) e importe de novo.' }]);
    expect(previa.novos).toEqual([{ chave: '2027-04|JES', descricao: `JES em ${mesPorExtenso('2027-04')}: 5` }]);
    // o JES da 1ª SB nunca é o que a 9ª SB usa
    expect((await importar(semProprio, [['2027-04', '', '', 'JES', 5, 2]], true)).gravados).toBe(1);
    expect(await doBanco(semProprio, '2027-04')).toEqual([{ servico_id: jes.dinter, quantidade: 5 }]);
  });

  it('a lista da tela vira planilha e volta sem diferença, na unidade sem JES próprio e na que tem os dois', async () => {
    for (const [unidade, mes] of [[semProprio, MES], [comProprio, '2027-03']] as const) {
      // a linha só da sobra (sem cota no mês) não é cota: a planilha só leva as cotas de verdade
      const doMes = (await cotas(unidade, mes)).filter((c) => c.id !== null);
      const linhas: Celula[][] = doMes.map((c) => [mes, '', '', c.servico, c.quantidade, c.prioridade]);
      expect(linhas.length, unidade).toBeGreaterThan(0);
      const previa = await importar(unidade, linhas);
      expect(previa, unidade).toMatchObject({ novos: [], alterados: [], problemas: [] });
      expect(previa.iguais, unidade).toBe(linhas.length);
    }
  });

  it('a seção que só tem o JES próprio segue como sempre: a cota vai para o dele', async () => {
    const sb1 = (await api.banco.query<{ id: string }>("select id from servico where unidade_id = $1 and nome = 'JES'", [api.ids.secao])).rows[0]!.id;
    expect((await importar(api.ids.secao, [['2027-05', '', '', 'JES', 7, 1]], true)).gravados).toBe(1);
    expect(await doBanco(api.ids.secao, '2027-05')).toEqual([{ servico_id: sb1, quantidade: 7 }]);
  });
});

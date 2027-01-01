import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { lerPlanilha, type Aba } from '../src/importacao/planilha.ts';
import { inserir } from './banco-teste.ts';
import { divisoesDoGb, montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';

// 6.124, Task 3: a planilha da Estrutura: a exportação (uma linha por unidade em vigor, com o caminho mínimo) e o modelo. Dados fictícios (D7).
let api: ApiDeTeste;
let da: string;
let divOp: string;
const COLUNAS = ['SIGLA', 'NOME', 'TIPO', 'CAMINHO MÍNIMO', 'DESDE', 'ATÉ', 'CEP', 'LOGRADOURO', 'NÚMERO', 'COMPLEMENTO', 'BAIRRO', 'CIDADE', 'UF'];

const baixar = (quem: Quem = 'gestorGb', consulta = '') => api.pedir(quem, 'GET', `/api/estrutura/planilha${consulta}`);
const modelo = (quem: Quem = 'gestorGb') => api.pedir(quem, 'GET', '/api/estrutura/planilha/modelo');
const aba = async (r: Response): Promise<Aba> => {
  expect(r.status, await r.clone().text()).toBe(200);
  expect(r.headers.get('content-type')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  return (await lerPlanilha(await r.arrayBuffer())).ESTRUTURA!;
};
/** A linha da unidade pela sigla (e, se a sigla se repete, pelo caminho mínimo), como objeto coluna → texto. */
const linha = (a: Aba, sigla: string, caminho?: string) => {
  const l = a.linhas.find((x) => x.celulas[0] === sigla && (!caminho || x.celulas[3] === caminho));
  return l ? Object.fromEntries(COLUNAS.map((c, i) => [c, l.celulas[i]])) : undefined;
};

beforeAll(async () => {
  api = await montarApi();
  ({ da, divOp } = await divisoesDoGb(api));
  // uma seção administrativa dentro da DA, uma extinta, e a 1ª SB (a do cadastro de teste) com endereço próprio
  await inserir(api.banco, 'unidade', { tipo: 'secao_administrativa', sigla: 'SPZ', nome: 'Seção de Pessoal Z', mae_id: da, desde: '2026-02-01' });
  await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'XT-EXT', nome: 'Seção extinta de teste', mae_id: divOp, desde: '2020-01-01', ate: '2021-12-31' });
  await api.banco.query("update unidade set cep = '50030230', logradouro = 'Rua Fictícia', numero = '10', complemento = 'bloco 2', bairro = 'Centro', cidade = 'Recife', uf = 'PE' where id = $1", [api.ids.secao]);
}, 120000);
afterAll(async () => {
  await api.fechar();
});

describe('a exportação da planilha da Estrutura (6.124)', () => {
  it('tem o cabeçalho na ordem do contrato e uma linha por unidade em vigor da árvore, sem a extinta', async () => {
    const a = await aba(await baixar('admin'));
    expect(a.cab.slice(0, COLUNAS.length)).toEqual(COLUNAS);
    const siglas = a.linhas.map((l) => l.celulas[0]);
    expect(siglas).toEqual(expect.arrayContaining(['CBMPE', '2º GB', 'DA', 'DivOp', '1ª SB', 'SPZ']));
    expect(siglas).not.toContain('XT-EXT');
    const todas = (await api.banco.query<{ n: string }>('select count(*) as n from unidade where ate is null or ate >= current_date')).rows[0]!.n;
    expect(a.linhas.length).toBe(Number(todas));
  });

  it('cada linha leva o caminho mínimo da unidade (o exemplo do envio: a 1ª SB, com a divisão fora), o tipo pelo nome e a vigência', async () => {
    const a = await aba(await baixar('admin'));
    expect(linha(a, '1ª SB')).toMatchObject({ SIGLA: '1ª SB', NOME: '1ª Seção de Bombeiros', TIPO: 'Seção de Bombeiros', 'CAMINHO MÍNIMO': '1ª SB / 2º GB', ATÉ: '' });
    // a seção administrativa só mostra a sigla; a raiz também
    expect(linha(a, 'SPZ')).toMatchObject({ TIPO: 'Seção administrativa', 'CAMINHO MÍNIMO': 'SPZ', DESDE: '02/2026' });
    expect(linha(a, 'CBMPE')!['CAMINHO MÍNIMO']).toBe('CBMPE');
    // o texto do tipo é o nome, e não o código interno
    for (const l of a.linhas) expect(l.celulas[2]).not.toMatch(/_/);
  });

  it('o endereço próprio sai nas colunas do endereço, e o vazio quer dizer que vale o da unidade de cima', async () => {
    const a = await aba(await baixar('admin'));
    expect(linha(a, '1ª SB')).toMatchObject({ CEP: '50030-230', LOGRADOURO: 'Rua Fictícia', NÚMERO: '10', COMPLEMENTO: 'bloco 2', BAIRRO: 'Centro', CIDADE: 'Recife', UF: 'PE' });
    expect(linha(a, 'SPZ')).toMatchObject({ CEP: '', LOGRADOURO: '', NÚMERO: '', COMPLEMENTO: '', BAIRRO: '', CIDADE: '', UF: '' });
  });

  it('o gestor baixa a árvore dele, do 2º GB para baixo, e não a da raiz; as linhas vêm com a de cima antes das de baixo', async () => {
    const a = await aba(await baixar('gestorGb'));
    const siglas = a.linhas.map((l) => l.celulas[0]);
    expect(siglas[0]).toBe('2º GB');
    expect(siglas).not.toContain('CBMPE');
    expect(siglas.indexOf('DA')).toBeLessThan(siglas.indexOf('SPZ'));
  });

  // 9.4.5: a ordem é a da árvore da tela (a de cima antes das de baixo, as irmãs pela sigla contando os números), e não a dos ids: os ids abaixo põem a "10ª SB" no menor e a "2ª SB" no maior
  describe('as irmãs saem pela sigla, contando os números, qualquer que seja o id', () => {
    let mae: string;
    const unidadeComId = (id: string, tipo: string, sigla: string, maeId: string) => inserir(api.banco, 'unidade', { id, tipo, sigla, nome: `${sigla} (fictícia)`, mae_id: maeId, desde: '2026-02-01' });
    beforeAll(async () => {
      mae = await unidadeComId('00000000-0000-4000-8000-0000000000f0', 'divisao', 'ZZ-MAE', divOp);
      const dez = await unidadeComId('00000000-0000-4000-8000-0000000000a1', 'secao_administrativa', '10ª SB', mae);
      const tres = await unidadeComId('00000000-0000-4000-8000-0000000000b2', 'secao_administrativa', '3ª SB', mae);
      const dois = await unidadeComId('00000000-0000-4000-8000-0000000000c3', 'secao_administrativa', '2ª SB', mae);
      await unidadeComId('00000000-0000-4000-8000-0000000000d4', 'secao', 'AA-FILHA-DA-10', dez);
      await unidadeComId('00000000-0000-4000-8000-0000000000d5', 'secao', 'AA-FILHA-DA-3', tres);
      await unidadeComId('00000000-0000-4000-8000-0000000000d6', 'secao', 'AA-FILHA-DA-2', dois);
    });
    const ESPERADAS = ['ZZ-MAE', '2ª SB', 'AA-FILHA-DA-2', '3ª SB', 'AA-FILHA-DA-3', '10ª SB', 'AA-FILHA-DA-10'];

    it('a mãe, a 2ª SB e a filha dela, a 3ª SB e a filha dela, a 10ª SB e a filha dela; e a mãe fica antes das filhas mesmo com a sigla das filhas "menor"', async () => {
      const siglas = (await aba(await baixar('admin'))).linhas.map((l) => l.celulas[0]);
      const i = siglas.indexOf('ZZ-MAE');
      expect(siglas.slice(i, i + ESPERADAS.length)).toEqual(ESPERADAS);
    });

    it('com ?raiz= a ordem é a mesma debaixo da raiz escolhida', async () => {
      const siglas = (await aba(await baixar('admin', `?raiz=${mae}`))).linhas.map((l) => l.celulas[0]);
      expect(siglas).toEqual(ESPERADAS);
    });
  });

  it('com ?raiz= baixa só a árvore dela; quem não tem nível nela recebe 403, e quem não tem nível nenhum também', async () => {
    // a árvore da unidade de cima da 1ª SB: ela e as de baixo em vigor (as de cima e as irmãs ficam de fora)
    const mae = (await api.banco.query<{ id: string; sigla: string }>('select m.id, m.sigla from unidade u join unidade m on m.id = u.mae_id where u.id = $1', [api.ids.secao])).rows[0]!;
    const dela = (await api.banco.query<{ sigla: string }>('select u.sigla from unidade u join unidade r on u.caminho <@ r.caminho where r.id = $1 and (u.ate is null or u.ate >= current_date)', [mae.id])).rows.map((x) => x.sigla);
    const a = await aba(await baixar('admin', `?raiz=${mae.id}`));
    expect(a.linhas.map((l) => l.celulas[0]).sort()).toEqual(dela.sort());
    expect(a.linhas.map((l) => l.celulas[0])).toContain('1ª SB');
    expect(a.linhas[0]!.celulas[0]).toBe(mae.sigla);
    expect((await baixar('escalante', `?raiz=${da}`)).status).toBe(403);
    expect((await baixar('semPapel')).status).toBe(403);
    expect((await baixar('admin', '?raiz=nao-e-id')).status).toBe(400);
  });
});

describe('o modelo da planilha da Estrutura (6.124)', () => {
  it('tem só o cabeçalho e uma linha de exemplo fictícia, com o caminho mínimo escrito como na exportação', async () => {
    const a = await aba(await modelo('gestorGb'));
    expect(a.cab.slice(0, COLUNAS.length)).toEqual(COLUNAS);
    expect(a.linhas).toHaveLength(1);
    expect(a.linhas[0]!.celulas[0]).toBe('9ª SB');
    expect(a.linhas[0]!.celulas[3]).toBe('9ª SB / 2º GB');
  });

  it('quem não tem nível em nenhuma unidade não baixa o modelo', async () => {
    expect((await modelo('semPapel')).status).toBe(403);
  });
});

import type { FichaDeConsulta, MinhaFicha, ResultadoDaBusca } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { rotuloDaLotacao } from '../src/cadastros/rotulo-da-lotacao.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.92, Tarefa 2: um rótulo só para a lotação, pelas marcas do tipo. Dados fictícios (D7).
let api: ApiDeTeste;
const hoje = hojeRecife();
const dia1 = `${hoje.slice(0, 7)}-01`;
const u: Record<string, string> = {};
const rotulo = async (id: string, quando = hoje) => (await rotuloDaLotacao(api.banco, [id], quando)).get(id);

beforeAll(async () => {
  api = await montarApi();
  const nova = async (chave: string, tipo: string, sigla: string, mae: string, extra: Record<string, unknown> = {}) => {
    u[chave] = await inserir(api.banco, 'unidade', { tipo, sigla, nome: `${sigla} de teste`, mae_id: mae, desde: '2020-01-01', ...extra });
  };
  // 2º GB > Divisão DX > "8ª SB" (Seção de Bombeiros) e "SPX" (Seção administrativa); 2º GB > Divisão DY > "SPX" (a mesma sigla em outra divisão)
  await nova('dx', 'divisao', 'DX', api.ids.gb);
  await nova('dy', 'divisao', 'DY', api.ids.gb);
  await nova('sb8', 'secao', '8ª SB', u.dx!);
  await nova('spx', 'secao_administrativa', 'SPX', u.dx!);
  await nova('spy', 'secao_administrativa', 'SPX', u.dy!);
  await nova('spz', 'secao_administrativa', 'SPZ', u.dx!);
  // um 3º GB, irmão do 2º GB, com uma "8ª SB" direto debaixo dele (sem divisão no meio)
  const mae = (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [api.ids.gb])).rows[0]!.mae_id;
  await nova('gb3', 'grupamento', '3º GB', mae);
  await nova('sb8gb3', 'secao', '8ª SB', u.gb3!);
  // a mesma seção administrativa "SPQ" em divisões de dois grupamentos
  await nova('spq', 'secao_administrativa', 'SPQ', u.dx!);
  await nova('dz', 'divisao', 'DZ', u.gb3!);
  await nova('spq3', 'secao_administrativa', 'SPQ', u.dz!);
});
afterAll(async () => {
  await api.fechar();
});

describe('o rótulo da lotação pelas marcas do tipo', () => {
  it('Seção de Bombeiros: "1ª SB / 2º GB", pulando a Divisão de Operações', async () => {
    expect(await rotulo(u.sb8!)).toBe('8ª SB / 2º GB');
    // a de baixo do 3º GB, sem divisão no meio, mostra o 3º GB
    expect(await rotulo(u.sb8gb3!)).toBe('8ª SB / 3º GB');
    // e a "1ª SB" do cadastro de teste (debaixo de qualquer divisão) também sai com o grupamento
    expect(await rotulo(api.ids.secao)).toBe('1ª SB / 2º GB');
  });

  it('seção administrativa: só a própria sigla', async () => {
    expect(await rotulo(u.spz!)).toBe('SPZ');
  });

  it('lotado na própria divisão: a sigla dela', async () => {
    expect(await rotulo(u.dx!)).toBe('DX');
    expect(await rotulo(api.ids.gb)).toBe('2º GB');
  });

  it('o rótulo de uma unidade em vigor não depende de quais unidades vieram no pedido', async () => {
    const junto = await rotuloDaLotacao(api.banco, [u.sb8!, u.spx!, u.dx!, api.ids.raiz], hoje);
    expect(junto.get(u.sb8!)).toBe('8ª SB / 2º GB');
    expect(junto.get(u.dx!)).toBe('DX');
    expect(junto.get(api.ids.raiz)).toBe('CBMPE');
  });

  it('sem lotação: vazio, sem erro', async () => {
    expect((await rotuloDaLotacao(api.banco, [], hoje)).size).toBe(0);
    expect((await rotuloDaLotacao(api.banco, [null, null], hoje)).size).toBe(0);
    // um id que não existe não derruba nem inventa rótulo
    expect((await rotuloDaLotacao(api.banco, ['00000000-0000-0000-0000-000000000000'], hoje)).size).toBe(0);
  });

  it('duas unidades com o mesmo rótulo se distinguem pelo caminho: a sigla da unidade de cima que as separa', async () => {
    // "SPX" nas duas divisões, e nenhuma delas mostra a de cima: o rótulo curto se repete, então sai o caminho que as separa
    const rotulos = await rotuloDaLotacao(api.banco, [u.spx!, u.spy!], hoje);
    expect(rotulos.get(u.spx!)).toBe('DX / SPX');
    expect(rotulos.get(u.spy!)).toBe('DY / SPX');
  });

  it('a mesma sigla em grupamentos diferentes: o rótulo cresce para cima, sem a Divisão, e não inverte a ordem', async () => {
    const rotulos = await rotuloDaLotacao(api.banco, [u.spq!, u.spq3!], hoje);
    expect(rotulos.get(u.spq!)).toBe('SPQ / 2º GB');
    expect(rotulos.get(u.spq3!)).toBe('SPQ / 3º GB');
  });

  it('a unidade extinta com o mesmo rótulo de uma em vigor sai diferente dela', async () => {
    const extinta = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: 'Antiga oitava seção', mae_id: u.dx!, desde: '2018-01-01', ate: '2019-12-31' });
    const dela = await rotulo(extinta);
    expect(dela).toBeTruthy();
    expect(dela).not.toBe(await rotulo(u.sb8!));
    expect(await rotulo(u.sb8!)).toBe('8ª SB / 2º GB');
  });

  it('mudar as marcas do tipo muda o rótulo, sem mexer em nenhuma unidade', async () => {
    const marcas = async (codigo: string, aparece: boolean, mostra: boolean) => {
      await api.banco.query('update tipo_unidade set aparece_na_lotacao = $2, mostra_unidade_de_cima = $3 where codigo = $1', [codigo, aparece, mostra]);
    };
    try {
      await marcas('divisao', true, false);
      expect(await rotulo(u.sb8!)).toBe('8ª SB / DX');
      await marcas('secao', true, false);
      // sem a marca, as duas "8ª SB" (debaixo de DX e do 3º GB) saem iguais, e o rótulo cresce para cima até separá-las
      expect(await rotulo(u.sb8!)).toBe('8ª SB / DX');
      await marcas('divisao', false, false);
      await marcas('secao', true, true);
      expect(await rotulo(u.sb8!)).toBe('8ª SB / 2º GB');
    } finally {
      await marcas('divisao', false, false);
      await marcas('secao', true, true);
    }
  });

  it('a unidade extinta também tem rótulo, e o grupamento extinto de cima aparece nele', async () => {
    const gb4 = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: '4º GB', nome: 'Quarto Grupamento', mae_id: (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [api.ids.gb])).rows[0]!.mae_id, desde: '2019-01-01', ate: '2019-12-31' });
    const sb = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: 'Oitava Seção do 4º GB', mae_id: gb4, desde: '2019-01-01', ate: '2019-12-31' });
    expect(await rotulo(sb)).toBe('8ª SB / 4º GB');
    // as unidades em vigor não mudam por causa da extinta
    expect(await rotulo(u.sb8!)).toBe('8ª SB / 2º GB');
  });
});

describe('o rótulo único em todas as telas', () => {
  it('a ficha de consulta, a Minha ficha e a busca usam o mesmo rótulo', async () => {
    // o militar comum (COMUM) é lotado na 8ª SB, debaixo da Divisão DX
    const militar = (await api.banco.query<{ id: string }>("select id from militar where nome_guerra = 'COMUM'")).rows[0]!.id;
    await inserir(api.banco, 'rastreio', { militar_id: militar, unidade_id: u.sb8!, jornada: 'adm', desde: dia1 });
    const busca = (await (await api.pedir('admin', 'POST', '/api/consulta/militares/buscar', { texto: 'COMUM' })).json()) as ResultadoDaBusca;
    const ficha = (await (await api.pedir('admin', 'GET', `/api/consulta/militares/${militar}`)).json()) as FichaDeConsulta;
    const minha = (await (await api.pedir('semPapel', 'GET', '/api/eu/ficha')).json()) as MinhaFicha;
    expect(busca.militares[0]!.lotacaoCaminho).toBe('8ª SB / 2º GB');
    expect(ficha.lotacaoCaminho).toBe('8ª SB / 2º GB');
    expect(minha.situacao!.lotacao).toBe('8ª SB / 2º GB');
    // o histórico da ficha de consulta escreve a lotação do mesmo jeito
    expect(ficha.situacao?.historico[0]?.lotacao).toBe('8ª SB / 2º GB');
    // a sigla pura continua em `lotacao` (a coluna curta das listas)
    expect(busca.militares[0]!.lotacao).toBe('8ª SB');
  });

  it('o acesso ao sistema mostra, para cada unidade em que se pode dar nível, o mesmo rótulo', async () => {
    const militar = (await api.banco.query<{ id: string }>("select id from militar where nome_guerra = 'COMUM'")).rows[0]!.id;
    const r = await api.pedir('admin', 'GET', `/api/militares/${militar}/acesso`);
    expect(r.status).toBe(200);
    const acesso = (await r.json()) as { unidadesParaPapel: { id: string; rotulo: string }[] };
    expect(acesso.unidadesParaPapel.find((x) => x.id === u.sb8)!.rotulo).toBe('8ª SB / 2º GB');
    expect(acesso.unidadesParaPapel.find((x) => x.id === u.dx)!.rotulo).toBe('DX');
  });
});

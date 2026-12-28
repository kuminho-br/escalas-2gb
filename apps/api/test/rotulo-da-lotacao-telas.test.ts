import ExcelJS from 'exceljs';
import type { EscalaDosOficiais, FichaDeConsulta, FichaMilitar, ListaDoPeculio, MeuVoluntariado, PessoaDoAlcance, ResultadoDaBusca, ResultadoDaConsulta } from 'contratos';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { rotulosDoBanco } from '../src/importacao/caminho-da-unidade.ts';
import { elegiveisDoMes } from '../src/oficiais/participantes.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { divisoesDoGb, entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.114: todo lugar que mostra a lotação de um militar usa o rótulo da 6.92 (a API manda `lotacao` pronto; as telas só escrevem). Nunca a DivOp nem outra unidade cujo tipo não aparece na lotação.
// Cenário fictício (D7): a "8ª SB" debaixo da DivOp do 2º GB e outra "8ª SB" direto debaixo do 3º GB; a "SPQ" (seção administrativa) com a mesma sigla nos dois grupamentos; uma "9ª SB" extinta.
let api: ApiDeTeste;
let sd: string;
let ativa: string;
const hoje = hojeRecife();
const mes = hoje.slice(0, 7);
const dia1 = `${mes}-01`;
const u: Record<string, string> = {};
const m: Record<string, string> = {};
let meuVol: Pessoa;

const consulta = async (texto: string): Promise<ResultadoDaConsulta> => (await api.pedir('admin', 'GET', `/api/consulta/militares?texto=${encodeURIComponent(texto)}`)).json();
const buscar = async (texto: string): Promise<ResultadoDaBusca> => (await api.pedir('admin', 'POST', '/api/consulta/militares/buscar', { texto })).json();
const peculio = async (): Promise<ListaDoPeculio> => (await api.pedir('admin', 'GET', `/api/unidades/${api.ids.raiz}/peculio?mes=${mes}`)).json();

async function militar(chave: string, matricula: string, periodos: { unidade: string; desde: string; ate: string | null }[], extra: Record<string, unknown> = {}, posto = sd) {
  m[chave] = await inserir(api.banco, 'militar', { matricula, posto_grad_id: posto, nome_guerra: `ROTULO${chave}`, nome_completo: `Fulano Rotulo ${chave}`, antiguidade: Object.keys(m).length + 1, ...extra });
  for (const p of periodos) await inserir(api.banco, 'rastreio', { militar_id: m[chave], unidade_id: p.unidade, jornada: 'adm', desde: p.desde, ate: p.ate, situacao_id: ativa });
}

beforeAll(async () => {
  api = await montarApi();
  sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const cap = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'CAP'")).rows[0]!.id;
  const qoc = (await api.banco.query<{ id: string }>("select id from quadro where sigla = 'QOC'")).rows[0]!.id;
  ativa = await situacaoDoMilitar(api.banco, 'Ativa');
  const { divOp } = await divisoesDoGb(api);
  const nova = async (chave: string, tipo: string, sigla: string, mae: string, extra: Record<string, unknown> = {}) => {
    u[chave] = await inserir(api.banco, 'unidade', { tipo, sigla, nome: `${sigla} de teste`, mae_id: mae, desde: '2018-01-01', ...extra });
  };
  // 2º GB > DivOp > "8ª SB" (Seção de Bombeiros), "9ª SB" (extinta em 2020) e "SPQ" (seção administrativa); 3º GB > "8ª SB" direto e Divisão DZ > "SPQ"
  await nova('sb8', 'secao', '8ª SB', divOp);
  await nova('sb9', 'secao', '9ª SB', divOp, { ate: '2020-12-31' });
  await nova('spq', 'secao_administrativa', 'SPQ', divOp);
  const raizDoGb = (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [api.ids.gb])).rows[0]!.mae_id;
  await nova('gb3', 'grupamento', '3º GB', raizDoGb);
  await nova('sb8gb3', 'secao', '8ª SB', u.gb3!);
  await nova('dz', 'divisao', 'DZ', u.gb3!);
  await nova('spq3', 'secao_administrativa', 'SPQ', u.dz!);
  // A: a "9ª SB" extinta (2020), a "8ª SB" do 3º GB (2021) e a "8ª SB" debaixo da DivOp (de 2022 em diante); faz aniversário neste mês
  await militar('A', '200801-1', [
    { unidade: u.sb9!, desde: '2020-01-01', ate: '2020-12-31' },
    { unidade: u.sb8gb3!, desde: '2021-01-01', ate: '2021-12-31' },
    { unidade: u.sb8!, desde: '2022-01-01', ate: null },
  ], { nascimento_dia: 10, nascimento_mes: Number(mes.slice(5, 7)), nascimento_ano: 1990 });
  // B: a "1ª SB" do cadastro de teste (debaixo da DivOp); C e D: a "SPQ" dos dois grupamentos
  await militar('B', '200802-2', [{ unidade: api.ids.secao, desde: '2022-01-01', ate: null }]);
  await militar('C', '200803-3', [{ unidade: u.spq!, desde: '2022-01-01', ate: null }]);
  await militar('D', '200804-4', [{ unidade: u.spq3!, desde: '2022-01-01', ate: null }]);
  // E: oficial (QOC) na "8ª SB" debaixo da DivOp, para a escala dos oficiais
  await militar('E', '200805-5', [{ unidade: u.sb8!, desde: '2022-01-01', ate: null }], {}, cap);
  await api.banco.query("update rastreio set quadro_id = $2 where militar_id = $1", [m.E, qoc]);
  meuVol = await entrarComo(api, { matricula: '200806-6', nome: 'MEUVOL' });
  await inserir(api.banco, 'rastreio', { militar_id: meuVol.militarId, unidade_id: u.sb8!, jornada: 'pronto', desde: dia1, situacao_id: ativa });
});
afterAll(async () => {
  await api.fechar();
});

describe('o rótulo da 6.92 na ficha completa e na consulta', () => {
  it('Review Focus 1: o militar da "1ª SB" (debaixo da DivOp) é "1ª SB / 2º GB" na ficha, na consulta e na busca, nunca "DivOp"', async () => {
    const ficha: FichaMilitar = await (await api.pedir('admin', 'GET', `/api/militares/${m.B}`)).json();
    expect(ficha.rastreio.map((p) => p.lotacao)).toEqual(['1ª SB / 2º GB']);
    expect(ficha.rastreio[0]).not.toHaveProperty('unidadeSigla');
    const linha = (await consulta('ROTULOB')).militares[0]!;
    expect(linha.lotacao).toBe('1ª SB / 2º GB');
    expect(linha).not.toHaveProperty('lotacaoCaminho');
    const achada = (await buscar('ROTULOB')).militares[0]!;
    expect(achada.lotacao).toBe('1ª SB / 2º GB');
    expect(achada).not.toHaveProperty('lotacaoCaminho');
    const fichaDeConsulta: FichaDeConsulta = await (await api.pedir('admin', 'GET', `/api/consulta/militares/${m.B}`)).json();
    expect(fichaDeConsulta.lotacao).toBe('1ª SB / 2º GB');
    expect(JSON.stringify([ficha.rastreio, linha, achada, fichaDeConsulta])).not.toContain('DivOp');
  });

  it('Review Focus 2: a mesma sigla em grupamentos diferentes cresce até ficar única ("SPQ / 2º GB", "SPQ / 3º GB"), também no histórico da ficha', async () => {
    const c = (await consulta('ROTULOC')).militares[0]!;
    const d = (await consulta('ROTULOD')).militares[0]!;
    expect([c.lotacao, d.lotacao]).toEqual(['SPQ / 2º GB', 'SPQ / 3º GB']);
    // a "8ª SB" do 3º GB e a debaixo da DivOp saem distintas no histórico do militar A
    const ficha: FichaMilitar = await (await api.pedir('admin', 'GET', `/api/militares/${m.A}`)).json();
    expect(ficha.rastreio.map((p) => p.lotacao)).toEqual(['8ª SB / 2º GB', '8ª SB / 3º GB', '9ª SB / 2º GB']);
    const historico = ((await (await api.pedir('admin', 'GET', `/api/consulta/militares/${m.A}`)).json()) as FichaDeConsulta).situacao?.historico.map((p) => p.lotacao);
    expect(historico).toEqual(['8ª SB / 2º GB', '8ª SB / 3º GB', '9ª SB / 2º GB']);
  });

  it('Review Focus 3: a lotação numa unidade extinta (o histórico) sai com o grupamento de cima', async () => {
    const ficha: FichaMilitar = await (await api.pedir('admin', 'GET', `/api/militares/${m.A}`)).json();
    expect(ficha.rastreio.at(-1)).toMatchObject({ unidadeId: u.sb9, lotacao: '9ª SB / 2º GB' });
  });
});

describe('o rótulo da 6.92 nas listas', () => {
  it('Pecúlio da unidade: cada linha e cada aniversariante levam o rótulo (e o id da unidade continua para o filtro)', async () => {
    const lista = await peculio();
    const de = (n: string) => lista.militares.find((x) => x.nomeGuerra === `ROTULO${n}`)!;
    expect([de('A').lotacao, de('B').lotacao, de('C').lotacao, de('D').lotacao]).toEqual(['8ª SB / 2º GB', '1ª SB / 2º GB', 'SPQ / 2º GB', 'SPQ / 3º GB']);
    expect(de('A').lotacaoId).toBe(u.sb8);
    expect(lista.aniversariantes?.find((x) => x.nomeGuerra === 'ROTULOA')?.lotacao).toBe('8ª SB / 2º GB');
  });

  it('Review Focus 5: a lista do Pecúlio com 600 militares lê o rótulo uma vez e não faz mais consultas que com poucos', async () => {
    const contar = async () => {
      const espiao = vi.spyOn(api.banco, 'query');
      const r = await peculio();
      const consultas = espiao.mock.calls.length;
      const rotulos = espiao.mock.calls.filter(([sql]) => String(sql).includes('nlevel(a.caminho)')).length;
      espiao.mockRestore();
      return { consultas, rotulos, linhas: r.militares.length };
    };
    const poucos = await contar();
    await api.banco.query(
      `insert into militar (matricula, posto_grad_id, nome_guerra, nome_completo, antiguidade)
         select '3' || lpad(g::text, 5, '0') || '-0', $1, 'MASSA' || g, 'Fulano Massa ' || g, 1000 + g from generate_series(1, 600) g`,
      [sd],
    );
    await api.banco.query(
      `insert into rastreio (militar_id, unidade_id, jornada, desde, situacao_id)
         select id, $1, 'adm', '2022-01-01', $2 from militar where nome_guerra like 'MASSA%'`,
      [u.sb8, ativa],
    );
    const muitos = await contar();
    expect(muitos.linhas).toBe(poucos.linhas + 600);
    expect(poucos.rotulos).toBe(1);
    expect(muitos.rotulos).toBe(1);
    expect(muitos.consultas).toBe(poucos.consultas);
  });

  it('a escala dos oficiais (o saldo também): a lotação do oficial é o rótulo', async () => {
    const elegiveis = await elegiveisDoMes(api.banco, api.ids.gb, mes, null);
    expect(elegiveis.find((p) => p.militarId === m.E)?.lotacao).toBe('8ª SB / 2º GB');
    const r = await api.pedir('admin', 'GET', `/api/unidades/${api.ids.gb}/oficiais/${mes}`);
    expect(r.status, await r.clone().text()).toBe(200);
    expect(((await r.json()) as EscalaDosOficiais).oficiais.find((o) => o.militarId === m.E)?.lotacao).toBe('8ª SB / 2º GB');
  });

  it('missões, "Escolher pessoas": a lotação da pessoa do alcance é o rótulo', async () => {
    const pessoas: PessoaDoAlcance[] = await (await api.pedir('admin', 'GET', '/api/missoes/alcance/militares?busca=ROTULOA')).json();
    expect(pessoas).toHaveLength(1);
    expect(pessoas[0]).toMatchObject({ nomeGuerra: 'ROTULOA', lotacao: '8ª SB / 2º GB' });
    expect(pessoas[0]).not.toHaveProperty('unidadeSigla');
  });

  it('Meu voluntariado: a seção do militar no mês sai pelo rótulo', async () => {
    const r: MeuVoluntariado = await (await meuVol.pedir('GET', `/api/eu/voluntariado/${mes}`)).json();
    expect(r.lotacao).toBe('8ª SB / 2º GB');
    expect(r).not.toHaveProperty('unidadeSigla');
  });
});

describe('a planilha continua como estava', () => {
  it('Review Focus 4: a coluna LOTAÇÃO exportada segue o caminho da planilha (com a DivOp), não o rótulo das telas', async () => {
    const r = await api.pedir('admin', 'POST', '/api/consulta/militares/exportar', { ids: [m.A], colunas: ['NOME DE GUERRA', 'LOTAÇÃO'] });
    expect(r.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await r.arrayBuffer()).slice(0));
    const lotacao = wb.getWorksheet('PECÚLIO')!.getRow(2).getCell(3).text;
    const daPlanilha = (await rotulosDoBanco(api.banco, hoje, [u.sb8!])).get(u.sb8!);
    expect(lotacao).toBe(daPlanilha);
    expect(lotacao).not.toBe('8ª SB / 2º GB');
  });
});

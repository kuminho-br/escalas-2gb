import type { Cota, ItemDaCopiaDeCotas, ResultadoDaCopiaDeCotas } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';

// 6.296 (itens 260 e 264): a cópia das cotas do mês anterior, com a leitura prévia e a lista escolhida. Cenário fictício: serviços de cota da seção, um deles desativado, e meses longe do presente.
let api: ApiDeTeste;
let jes: string;
let bioma: string;
let peSeguro: string;
let antigo: string; // diária desativada
let alheio: string; // serviço de outra seção
const DE = '2041-01';
const PARA = '2041-02';
const secao = () => `/api/unidades/${api.ids.secao}`;
const servico = (unidade: string, nome: string, tipo: string, cor: string, extra: Record<string, unknown> = {}) => inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo, cor, ...extra });
const cotaNoBanco = (mes: string, servicoId: string, quantidade: number, prioridade: number, extra: Record<string, unknown> = {}) =>
  inserir(api.banco, 'cota', { mes: `${mes}-01`, unidade_id: api.ids.secao, servico_id: servicoId, quantidade, prioridade, ...extra });
const previa = (de = DE, para = PARA, quem: Quem = 'escalante') => api.pedir(quem, 'GET', `${secao()}/cotas/copiar?de=${de}&para=${para}`);
const copiar = (corpo: object, quem: Quem = 'escalante') => api.pedir(quem, 'POST', `${secao()}/cotas/copiar`, corpo);
// as cotas cadastradas no mês (a linha só da sobra do mês anterior, sem id, não é cota)
const doDestino = async (mes = PARA) => ((await (await api.pedir('escalante', 'GET', `${secao()}/cotas?mes=${mes}`)).json()) as Cota[]).filter((c) => c.id).map((c) => [c.servico, c.quantidade, c.prioridade, c.acumula]);
const MSG_NAO_COPIA = 'Esta cota não pode ser copiada: confira a lista de novo.';

beforeAll(async () => {
  api = await montarApi();
  const outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  jes = await servico(api.ids.secao, 'JES', 'pjes', '#6E56A8');
  bioma = await servico(api.ids.secao, 'Bioma', 'diaria', '#C08A1E');
  peSeguro = await servico(api.ids.secao, 'PE Seguro', 'diaria', '#3C5F9C');
  antigo = await servico(api.ids.secao, 'Antigo', 'diaria', '#555555');
  alheio = await servico(outraSecao, 'Alheio', 'diaria', '#000000');
});
beforeEach(async () => {
  await api.banco.query('update servico set ativo = true where id = $1', [antigo]);
  await api.banco.query('delete from cota where unidade_id = $1', [api.ids.secao]);
});
afterAll(async () => {
  await api.fechar();
});

describe('a leitura prévia da cópia (GET /unidades/:u/cotas/copiar)', () => {
  it('uma linha por cota do mês de origem, na ordem de prioridade, dizendo se entra, se já existe no destino ou se o serviço está desativado', async () => {
    await cotaNoBanco(DE, jes, 7, 1);
    await cotaNoBanco(DE, bioma, 5, 2, { acumula: false });
    await cotaNoBanco(DE, peSeguro, 4, 3);
    await cotaNoBanco(DE, antigo, 3, 4);
    await cotaNoBanco(PARA, bioma, 99, 1); // o destino já tem a do Bioma
    await api.banco.query('update servico set ativo = false where id = $1', [antigo]);
    const r = await previa();
    expect(r.status).toBe(200);
    expect((await r.json()) as ItemDaCopiaDeCotas[]).toEqual([
      { servicoId: jes, servico: 'JES', cor: '#6E56A8', quantidade: 7, prioridade: 1, acumula: true, situacao: 'entra' },
      { servicoId: bioma, servico: 'Bioma', cor: '#C08A1E', quantidade: 5, prioridade: 2, acumula: false, situacao: 'ja_existe' },
      { servicoId: peSeguro, servico: 'PE Seguro', cor: '#3C5F9C', quantidade: 4, prioridade: 3, acumula: true, situacao: 'entra' },
      { servicoId: antigo, servico: 'Antigo', cor: '#555555', quantidade: 3, prioridade: 4, acumula: true, situacao: 'desativado' },
    ]);
  });

  it('o "Acumula" que vai para o destino é o da cópia: as cotas de antes de dezembro de 2026 nascem ligadas, como a gravação faz', async () => {
    await cotaNoBanco('2026-05', jes, 7, 1, { acumula: false });
    const itens = (await (await previa('2026-05', '2026-06')).json()) as ItemDaCopiaDeCotas[];
    expect(itens).toMatchObject([{ servico: 'JES', acumula: true, situacao: 'entra' }]);
    expect((await copiar({ de: '2026-05', para: '2026-06' })).status).toBe(200);
    expect(await doDestino('2026-06')).toEqual([['JES', 7, 1, true]]);
  });

  it('a cota de quantidade 0 aparece e entra', async () => {
    await cotaNoBanco(DE, jes, 0, 1);
    expect((await (await previa()).json()) as ItemDaCopiaDeCotas[]).toMatchObject([{ servico: 'JES', quantidade: 0, situacao: 'entra' }]);
  });

  it('o mês sem cotas devolve a lista vazia; mês mal escrito e mês que falta são 400; sem nível de acesso é 403', async () => {
    expect(await (await previa()).json()).toEqual([]);
    expect((await previa('2041-13', PARA)).status).toBe(400);
    expect((await previa('0000-01', PARA)).status).toBe(400);
    expect((await api.pedir('escalante', 'GET', `${secao()}/cotas/copiar?de=${DE}`)).status).toBe(400);
    expect((await previa(DE, PARA, 'semPapel')).status).toBe(403);
  });
});

describe('a cópia com a lista escolhida (POST /unidades/:u/cotas/copiar com itens)', () => {
  beforeEach(async () => {
    await cotaNoBanco(DE, jes, 7, 1);
    await cotaNoBanco(DE, peSeguro, 4, 2, { acumula: false });
    await cotaNoBanco(DE, bioma, 5, 3);
  });

  it('copia só os serviços da lista, com a quantidade dada (0 inclusive); a prioridade e o "Acumula" vêm da origem; "puladas" é 0', async () => {
    const r = await copiar({ de: DE, para: PARA, itens: [{ servicoId: jes, quantidade: 0 }, { servicoId: peSeguro, quantidade: 9 }] });
    expect(r.status).toBe(200);
    expect((await r.json()) as ResultadoDaCopiaDeCotas).toEqual({ copiados: 2, puladas: 0 });
    expect(await doDestino()).toEqual([['JES', 0, 1, true], ['PE Seguro', 9, 2, false]]);
  });

  it('a lista vazia não copia nada', async () => {
    const r = await copiar({ de: DE, para: PARA, itens: [] });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ copiados: 0, puladas: 0 });
    expect(await doDestino()).toEqual([]);
  });

  it('sem "itens" a cópia é a de sempre: leva tudo o que entra e diz quantas ficaram de fora por serviço desativado', async () => {
    await cotaNoBanco(DE, antigo, 3, 4);
    await api.banco.query('update servico set ativo = false where id = $1', [antigo]);
    const r = await copiar({ de: DE, para: PARA });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ copiados: 3, puladas: 1 });
    expect(await doDestino()).toEqual([['JES', 7, 1, true], ['PE Seguro', 4, 2, false], ['Bioma', 5, 3, true]]);
  });

  it('o item que não é "entra" recusa a cópia toda com 400 e nada é gravado: serviço desativado, cota que o destino já tem, serviço de outra seção e o mesmo serviço duas vezes', async () => {
    await cotaNoBanco(DE, antigo, 3, 4);
    await api.banco.query('update servico set ativo = false where id = $1', [antigo]);
    await cotaNoBanco(PARA, bioma, 50, 1);
    const ok = { servicoId: jes, quantidade: 7 };
    for (const ruim of [{ servicoId: antigo, quantidade: 3 }, { servicoId: bioma, quantidade: 5 }, { servicoId: alheio, quantidade: 1 }, ok]) {
      const r = await copiar({ de: DE, para: PARA, itens: ruim === ok ? [ok, ok] : [ok, ruim] });
      expect(r.status).toBe(400);
      expect(((await r.json()) as { erro: string }).erro).toBe(MSG_NAO_COPIA);
    }
    expect(await doDestino()).toEqual([['Bioma', 50, 1, true]]);
  });

  it('a quantidade fora do limite e o item sem serviço são 400 pelo contrato; sem nível de acesso é 403', async () => {
    expect((await copiar({ de: DE, para: PARA, itens: [{ servicoId: jes, quantidade: -1 }] })).status).toBe(400);
    expect((await copiar({ de: DE, para: PARA, itens: [{ servicoId: jes, quantidade: 10001 }] })).status).toBe(400);
    expect((await copiar({ de: DE, para: PARA, itens: [{ quantidade: 1 }] })).status).toBe(400);
    expect((await copiar({ de: DE, para: PARA, itens: [] }, 'semPapel')).status).toBe(403);
    expect(await doDestino()).toEqual([]);
  });
});

// 6.178.1: o serviço do GB e a adaptação dele pela seção dão no mesmo serviço em vigor a partir de abril de 2041; a leitura prévia e a gravação usam a mesma condição
describe('a leitura prévia e a gravação concordam (uma cota por serviço em vigor)', () => {
  let deCima: string;
  let adaptada: string;
  beforeAll(async () => {
    deCima = await servico(api.ids.gb, 'Diária do GB', 'diaria', '#C08A1E');
    adaptada = await servico(api.ids.secao, 'Diária adaptada', 'diaria', '#C08A1E', { adapta_id: deCima, adaptacao_desde: '2041-04-01' });
  });

  it('a origem com duas cotas que dão no mesmo serviço do destino (dado antigo): só a do serviço mais adaptado "entra"; a outra é "ja_existe"; a gravação leva só a que entra', async () => {
    await cotaNoBanco('2041-05', deCima, 5, 1);
    await cotaNoBanco('2041-05', adaptada, 6, 2);
    const itens = (await (await previa('2041-05', '2041-06')).json()) as ItemDaCopiaDeCotas[];
    expect(itens.map((i) => [i.servico, i.situacao])).toEqual([['Diária do GB', 'ja_existe'], ['Diária adaptada', 'entra']]);
    const r = await copiar({ de: '2041-05', para: '2041-06', itens: [{ servicoId: adaptada, quantidade: 6 }] });
    expect(r.status).toBe(200);
    expect(await doDestino('2041-06')).toEqual([['Diária adaptada', 6, 2, true]]);
    // o item que a leitura marcou como "ja_existe" é recusado
    await api.banco.query('delete from cota where mes = $1::date', ['2041-06-01']);
    expect((await copiar({ de: '2041-05', para: '2041-06', itens: [{ servicoId: deCima, quantidade: 5 }] })).status).toBe(400);
    expect(await doDestino('2041-06')).toEqual([]);
  });

  it('a cota que dá no mesmo serviço em vigor de uma que o destino já tem é "ja_existe"', async () => {
    await cotaNoBanco('2041-07', deCima, 5, 1);
    await cotaNoBanco('2041-08', adaptada, 7, 1);
    const itens = (await (await previa('2041-07', '2041-08')).json()) as ItemDaCopiaDeCotas[];
    expect(itens.map((i) => [i.servico, i.situacao])).toEqual([['Diária do GB', 'ja_existe']]);
  });
});

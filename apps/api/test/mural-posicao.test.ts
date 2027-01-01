import type { Eu } from '../src/rotas/eu.ts';
import type { LinkDaUnidade, ListaDePublicacoes, QuadroDeAvisos } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, URL_BASE, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15');

// 6.228: avisos, publicações e links pela posição na árvore (a lotação e as unidades dos níveis de acesso), com as caixas acima / minha / abaixo.
// Cenário fictício (D7): a raiz tem o 2º GB, que tem a 1ª SB (com a SUB embaixo) e a SEC-OUTRA, irmã dela. O relógio é injetado, em 2027.
let api: ApiDeTeste;
const relogio = new Date('2027-03-10T15:00:00Z');
const ids: Record<string, string> = {};
const gente: Record<string, Pessoa> = {};
let seq = 0;

/** Uma conta fictícia: lotada em zero, uma ou mais unidades, com ou sem nível de acesso. */
async function pessoa(nome: string, lotada: string[], nivel?: { papel: string; unidade: string; desde?: string; ate?: string }) {
  seq++;
  const p = await entrarComo(api, { matricula: `1015${String(10 + seq)}-${seq % 10}`, nome, nivel: nivel ? { papel: nivel.papel, unidadeId: ids[nivel.unidade]! } : undefined });
  await api.banco.query('delete from rastreio where militar_id = $1', [p.militarId]);
  if (nivel?.desde || nivel?.ate) await api.banco.query('update papel_usuario set desde = coalesce($2::date, desde), ate = $3::date where usuario_id = $1', [p.usuarioId, nivel.desde ?? null, nivel.ate ?? null]);
  for (const u of lotada) await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: ids[u], jornada: 'adm', desde: '2020-01-01' });
  gente[nome] = p;
  return p;
}
const aviso = async (quem: string, unidade: string, titulo: string) => {
  const r = await gente[quem]!.pedir('POST', '/api/avisos', { unidadeId: ids[unidade], titulo, texto: 'Texto do aviso.', fixado: false });
  expect(r.status, await r.clone().text()).toBe(201);
};
const publicacao = async (quem: string, unidade: string, titulo: string) => {
  const r = await gente[quem]!.pedir('POST', '/api/publicacoes', { unidadeId: ids[unidade], titulo, resumo: 'Resumo.', texto: 'Texto.', anexoLink: null });
  expect(r.status, await r.clone().text()).toBe(201);
  return ((await r.json()) as { endereco: string }).endereco;
};
const link = async (quem: string, unidade: string, nome: string) => {
  const r = await gente[quem]!.pedir('POST', '/api/links-da-unidade', { unidadeId: ids[unidade], nome, endereco: 'https://portal.exemplo.test/', icone: { tipo: 'galeria', galeria: 'portal' } });
  expect(r.status, await r.clone().text()).toBe(201);
};
const dosAvisos = async (quem: string, origem?: string) => ((await (await gente[quem]!.pedir('GET', `/api/avisos${origem ? `?origem=${origem}` : ''}`)).json()) as QuadroDeAvisos).avisos.map((a) => a.titulo).sort();
const dasPublicacoes = async (quem: string, origem?: string) => ((await (await gente[quem]!.pedir('GET', `/api/publicacoes${origem ? `?origem=${origem}` : ''}`)).json()) as ListaDePublicacoes).publicacoes.map((p) => p.titulo).sort();
const dosLinks = async (quem: string) => ((await (await gente[quem]!.pedir('GET', '/api/links-da-unidade')).json()) as LinkDaUnidade[]).map((l) => l.nome).sort();

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  ids.RAIZ = api.ids.raiz;
  ids.GB = api.ids.gb;
  ids.SB = api.ids.secao;
  ids.SUB = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SUB', nome: 'Subseção', mae_id: ids.SB, desde: '2020-01-01' });
  ids.OUTRA = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SEC-OUTRA', nome: 'Seção ao lado', mae_id: ids.GB, desde: '2020-01-01' });
  await pessoa('ADMSEMLOT', [], { papel: 'administrador', unidade: 'RAIZ' }); // sem lotação, na raiz
  await pessoa('CHEFEGB', ['GB'], { papel: 'gestor', unidade: 'GB' }); // lotado no 2º GB, publica nas de baixo
  await pessoa('CHEFEGB2', ['GB'], { papel: 'gestor', unidade: 'GB' }); // outro gestor do 2º GB
  await pessoa('NASB', ['SB']);
  await pessoa('NASUB', ['SUB']);
  await pessoa('NAOUTRA', ['OUTRA']);
  await pessoa('DUASLOTACOES', ['SB'], { papel: 'escalante', unidade: 'OUTRA' }); // lotado numa unidade e com nível noutra: a posição são as duas (não há duas lotações ao mesmo tempo: o banco não deixa)
  await pessoa('ESCSB', ['SB'], { papel: 'escalante', unidade: 'SB' });
  await pessoa('PAPELVENCIDO', ['SUB'], { papel: 'escalante', unidade: 'SB', desde: '2020-01-01', ate: '2021-01-01' });
  await pessoa('PAPELFUTURO', ['SUB'], { papel: 'escalante', unidade: 'SB', desde: '2030-01-01' });
}, 120000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  await api.banco.exec('delete from aviso; delete from publicacao; delete from link_da_unidade');
});

describe('a posição e as caixas dos avisos', () => {
  it('o gestor lotado no 2º GB que publica na 1ª SB vê o próprio aviso (pelo autor), e o outro gestor só o vê com "abaixo"', async () => {
    await aviso('CHEFEGB', 'SB', 'Da 1ª SB');
    expect(await dosAvisos('CHEFEGB')).toEqual(['Da 1ª SB']);
    expect(await dosAvisos('CHEFEGB2')).toEqual([]);
    expect(await dosAvisos('CHEFEGB2', 'acima,minha,abaixo')).toEqual(['Da 1ª SB']);
    // "só abaixo" também acha; "só minha" e "só acima" não
    expect(await dosAvisos('CHEFEGB2', 'abaixo')).toEqual(['Da 1ª SB']);
    expect(await dosAvisos('CHEFEGB2', 'minha')).toEqual([]);
    expect(await dosAvisos('CHEFEGB2', 'acima')).toEqual([]);
  });

  it('o administrador sem lotação vê os avisos da raiz e, com "abaixo", os de toda a árvore', async () => {
    await aviso('ADMSEMLOT', 'RAIZ', 'Da raiz');
    await aviso('CHEFEGB', 'SB', 'Da 1ª SB');
    await aviso('CHEFEGB', 'OUTRA', 'Da seção ao lado');
    expect(await dosAvisos('ADMSEMLOT')).toEqual(['Da raiz']);
    expect(await dosAvisos('ADMSEMLOT', 'acima,minha,abaixo')).toEqual(['Da 1ª SB', 'Da raiz', 'Da seção ao lado']);
  });

  it('a unidade irmã não aparece em nenhuma classe: quem está só na 1ª SB não vê a SEC-OUTRA, nem com todas as caixas', async () => {
    await aviso('CHEFEGB', 'OUTRA', 'Da seção ao lado');
    await aviso('CHEFEGB', 'GB', 'Do 2º GB');
    expect(await dosAvisos('NASB', 'acima,minha,abaixo')).toEqual(['Do 2º GB']);
    expect(await dosAvisos('ESCSB', 'acima,minha,abaixo')).toEqual(['Do 2º GB']);
  });

  it('quem está lotado numa unidade e tem nível noutra recebe a união, e a mesma linha nunca vem duas vezes', async () => {
    await aviso('CHEFEGB', 'SB', 'Da 1ª SB');
    await aviso('CHEFEGB', 'OUTRA', 'Da seção ao lado');
    await aviso('CHEFEGB', 'GB', 'Do 2º GB');
    expect(await dosAvisos('DUASLOTACOES')).toEqual(['Da 1ª SB', 'Da seção ao lado', 'Do 2º GB']);
  });

  it('lotação mais nível: o nível entra na posição (a unidade do papel é "minha") e o que está abaixo dele vem com "abaixo"', async () => {
    await aviso('CHEFEGB', 'SB', 'Da 1ª SB');
    await aviso('CHEFEGB', 'SUB', 'Da SUB');
    // o escalante da 1ª SB está lotado nela: o da SUB (abaixo do nível) só vem com "abaixo"
    expect(await dosAvisos('ESCSB')).toEqual(['Da 1ª SB']);
    expect(await dosAvisos('ESCSB', 'acima,minha,abaixo')).toEqual(['Da 1ª SB', 'Da SUB']);
  });

  it('o nível vencido e o futuro não contam: nem a posição nem o "abaixo"', async () => {
    await aviso('CHEFEGB', 'SB', 'Da 1ª SB');
    await aviso('CHEFEGB', 'SUB', 'Da SUB');
    for (const quem of ['PAPELVENCIDO', 'PAPELFUTURO']) {
      // lotados na SUB: a 1ª SB está acima dela, e o papel não a põe na posição
      expect(await dosAvisos(quem), quem).toEqual(['Da 1ª SB', 'Da SUB']);
      expect(await dosAvisos(quem, 'minha'), quem).toEqual(['Da SUB']);
      expect(await dosAvisos(quem, 'abaixo'), quem).toEqual([]);
    }
  });

  it('a lotação numa unidade extinta vale só para o "acima": o militar sem nível continua vendo o que chega até ele desde a raiz (a raiz e o 2º GB), e nada da própria unidade extinta nem de baixo', async () => {
    const extinta = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'EXT', nome: 'Seção extinta', mae_id: ids.GB, desde: '2019-01-01', ate: '2020-12-31' });
    await pessoa('NAEXTINTA', []);
    await inserir(api.banco, 'rastreio', { militar_id: gente.NAEXTINTA!.militarId, unidade_id: extinta, jornada: 'adm', desde: '2019-06-01' });
    await aviso('ADMSEMLOT', 'RAIZ', 'Da raiz');
    await aviso('CHEFEGB', 'GB', 'Do 2º GB');
    await aviso('CHEFEGB', 'SB', 'Da 1ª SB');
    await aviso('CHEFEGB', 'OUTRA', 'Da seção ao lado');
    // o padrão: a raiz e o 2º GB (acima); a irmã e a 1ª SB não
    expect(await dosAvisos('NAEXTINTA')).toEqual(['Da raiz', 'Do 2º GB']);
    // com todas as caixas nada muda: a unidade extinta não é "minha", e sem nível não há "abaixo"
    expect(await dosAvisos('NAEXTINTA', 'acima,minha,abaixo')).toEqual(['Da raiz', 'Do 2º GB']);
    expect(await dosAvisos('NAEXTINTA', 'minha')).toEqual([]);
    expect(await dasPublicacoes('NAEXTINTA')).toEqual([]);
    await publicacao('CHEFEGB', 'GB', 'Do 2º GB');
    expect(await dasPublicacoes('NAEXTINTA')).toEqual(['Do 2º GB']);
    await link('CHEFEGB', 'GB', 'Link do 2º GB');
    expect(await dosLinks('NAEXTINTA')).toContain('Link do 2º GB');
  });

  it('sem nenhuma caixa marcada só sobram os próprios avisos; o militar comum sem nível nunca ganha o "abaixo"', async () => {
    await aviso('CHEFEGB', 'SB', 'Da 1ª SB');
    await aviso('CHEFEGB', 'GB', 'Do 2º GB');
    expect(await dosAvisos('CHEFEGB', 'x')).toEqual(['Da 1ª SB', 'Do 2º GB']);
    expect(await dosAvisos('NASB', 'abaixo')).toEqual([]);
    expect(await dosAvisos('NASB', 'acima,minha,abaixo')).toEqual(['Do 2º GB', 'Da 1ª SB'].sort());
  });
});

describe('as caixas guardadas na conta', () => {
  it('sem escolha vale o padrão; a escolha de cada painel fica na conta, vale sem a query e volta no /api/eu', async () => {
    await aviso('CHEFEGB', 'SB', 'Da 1ª SB');
    const eu = async (quem: string) => ((await (await gente[quem]!.pedir('GET', '/api/eu')).json()) as Eu & { filtrosDoMural: { avisos: string[]; publicacoes: string[] } }).filtrosDoMural;
    expect(await eu('CHEFEGB2')).toEqual({ avisos: ['acima', 'minha'], publicacoes: ['acima', 'minha'] });
    expect((await gente.CHEFEGB2!.pedir('PUT', '/api/eu/filtros-do-mural', { avisos: ['abaixo'] })).status).toBe(204);
    expect(await eu('CHEFEGB2')).toEqual({ avisos: ['abaixo'], publicacoes: ['acima', 'minha'] });
    // sem a query, vale o guardado
    expect(await dosAvisos('CHEFEGB2')).toEqual(['Da 1ª SB']);
    // a query de cada pedido vale por cima do guardado
    expect(await dosAvisos('CHEFEGB2', 'minha')).toEqual([]);
    expect((await gente.CHEFEGB2!.pedir('PUT', '/api/eu/filtros-do-mural', { publicacoes: [] })).status).toBe(204);
    expect(await eu('CHEFEGB2')).toEqual({ avisos: ['abaixo'], publicacoes: [] });
  });

  it('a gravação recusa corpo vazio e valor que não existe, e pede sessão', async () => {
    expect((await gente.NASB!.pedir('PUT', '/api/eu/filtros-do-mural', {})).status).toBe(400);
    expect((await gente.NASB!.pedir('PUT', '/api/eu/filtros-do-mural', { avisos: ['ao-lado'] })).status).toBe(400);
    expect((await api.app.request(`${URL_BASE}/api/eu/filtros-do-mural`, { method: 'PUT', headers: { Origin: URL_BASE } })).status).toBe(401);
  });
});

describe('as publicações pela posição', () => {
  it('a lista segue as mesmas classes; quem publicou vê a sua; o endereço abre pela posição, sem depender das caixas', async () => {
    const endereco = await publicacao('CHEFEGB', 'SB', 'Da 1ª SB');
    await publicacao('CHEFEGB', 'OUTRA', 'Da seção ao lado');
    expect(await dasPublicacoes('CHEFEGB')).toEqual(['Da 1ª SB', 'Da seção ao lado']);
    expect(await dasPublicacoes('CHEFEGB2')).toEqual([]);
    expect(await dasPublicacoes('CHEFEGB2', 'abaixo')).toEqual(['Da 1ª SB', 'Da seção ao lado']);
    expect(await dasPublicacoes('NASB')).toEqual(['Da 1ª SB']);
    expect(await dasPublicacoes('DUASLOTACOES')).toEqual(['Da 1ª SB', 'Da seção ao lado']);
    // o endereço: o outro gestor do 2º GB pode alterar (nível em cima), então abre; quem está na seção ao lado não
    expect((await gente.CHEFEGB2!.pedir('GET', `/api/publicacoes/${endereco}`)).status).toBe(200);
    expect((await gente.NASB!.pedir('GET', `/api/publicacoes/${endereco}`)).status).toBe(200);
    expect((await gente.NAOUTRA!.pedir('GET', `/api/publicacoes/${endereco}`)).status).toBe(404);
  });

  it('o administrador sem lotação vê as da raiz e, com "abaixo", as de toda a árvore', async () => {
    await publicacao('ADMSEMLOT', 'RAIZ', 'Da raiz');
    await publicacao('CHEFEGB', 'SB', 'Da 1ª SB');
    expect(await dasPublicacoes('ADMSEMLOT')).toEqual(['Da raiz']);
    expect(await dasPublicacoes('ADMSEMLOT', 'acima,minha,abaixo')).toEqual(['Da 1ª SB', 'Da raiz']);
  });
});

describe('os links da unidade pela posição (sem caixas)', () => {
  it('seguem acima e minha: o gestor lotado no 2º GB com nível na 1ª SB vê os do 2º GB e os da 1ª SB; o administrador sem lotação vê os da raiz; a irmã não aparece', async () => {
    await link('CHEFEGB', 'GB', 'Do 2º GB');
    await link('CHEFEGB', 'SB', 'Da 1ª SB');
    await link('CHEFEGB', 'OUTRA', 'Da seção ao lado');
    await link('ADMSEMLOT', 'RAIZ', 'Da raiz');
    expect(await dosLinks('NASB')).toEqual(['Da 1ª SB', 'Da raiz', 'Do 2º GB']);
    expect(await dosLinks('ESCSB')).toEqual(['Da 1ª SB', 'Da raiz', 'Do 2º GB']);
    expect(await dosLinks('ADMSEMLOT')).toEqual(['Da raiz']);
    expect(await dosLinks('DUASLOTACOES')).toEqual(['Da 1ª SB', 'Da raiz', 'Da seção ao lado', 'Do 2º GB']);
    // o "abaixo" não entra na faixa: o gestor do 2º GB vê os do 2º GB e de cima, e não os das seções
    expect(await dosLinks('CHEFEGB2')).toEqual(['Da raiz', 'Do 2º GB']);
  });
});

describe('o "chega a N militares" da janela de publicar', () => {
  const alcance = async (quem: string, unidade: string) => gente[quem]!.pedir('GET', `/api/unidades/${ids[unidade]}/alcance-do-mural`);

  it('conta os lotados hoje na unidade e abaixo; quem tem só nível de acesso não entra', async () => {
    const r = await alcance('CHEFEGB', 'SB');
    expect(r.status).toBe(200);
    // NASB, ESCSB, DUASLOTACOES (uma vez só) na 1ª SB; NASUB, PAPELVENCIDO e PAPELFUTURO na SUB; o ADMIN não tem lotação
    expect(await r.json()).toEqual({ militares: 6 });
    // uma unidade sem ninguém lotado: zero (o administrador, só com nível, não conta)
    ids.VAZIA = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'VAZIA', nome: 'Seção vazia', mae_id: ids.GB, desde: '2020-01-01' });
    expect(await (await alcance('ADMSEMLOT', 'VAZIA')).json()).toEqual({ militares: 0 });
    expect(await (await alcance('CHEFEGB', 'VAZIA')).json()).toEqual({ militares: 0 });
  });

  it('quem publica na unidade por competência (sem papel nela) também pergunta', async () => {
    await pessoa('COMPET', ['OUTRA'], { papel: 'escalante', unidade: 'OUTRA' });
    expect((await alcance('COMPET', 'SB')).status).toBe(403);
    await inserir(api.banco, 'competencia', { unidade_id: ids.OUTRA, assunto: 'escalas', alcance_unidade_id: ids.SB, inclui_abaixo: true, desde: '2026-01-01' });
    expect((await alcance('COMPET', 'SB')).status).toBe(200);
  });

  it('só quem tem nível de acesso na unidade (ou em cima) pergunta; o militar comum recebe 403', async () => {
    expect((await alcance('NASB', 'SB')).status).toBe(403);
    expect((await alcance('CHEFEGB', 'SB')).status).toBe(200);
    expect((await alcance('CHEFEGB', 'NAOEXISTE')).status).toBe(404);
  });
});

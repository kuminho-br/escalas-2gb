import { MSG_MODULO_EM_DESENVOLVIMENTO, type IdDoModuloComSituacao, type MissaoAutomatica, type SituacaoDoModulo } from 'contratos';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { limparCacheDasSituacoes } from '../src/modulos/guarda.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';

// 6.244.2: o real recusa as rotas do módulo em desenvolvimento (404), o espelho atende só o administrador e o liberado, e a Missão da instrução some. Nomes fictícios.
const FRASE = 'Este módulo está em desenvolvimento.';
const LAB = { 'x-laboratorio': '1' };
let api: ApiDeTeste;
let sb: string;
const militarDe = async (quem: Quem) => (await api.banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1', [api.usuarios[quem]])).rows[0]!.militar_id;

/** Muda a situação direto no banco (como o PUT faria) e esquece o que o processo guardou. */
async function situar(modulo: IdDoModuloComSituacao, situacao: SituacaoDoModulo) {
  await api.banco.query('insert into modulo_situacao (modulo, situacao) values ($1, $2) on conflict (modulo) do update set situacao = excluded.situacao', [modulo, situacao]);
  limparCacheDasSituacoes();
}
async function liberar(modulo: IdDoModuloComSituacao, quem: Quem) {
  await api.banco.query('insert into modulo_liberado (modulo, militar_id) values ($1, $2) on conflict do nothing', [modulo, await militarDe(quem)]);
}
async function recusa(r: Response) {
  expect(r.status, await r.clone().text()).toBe(404);
  expect(await r.json()).toEqual({ erro: FRASE });
}
const lab = (quem: Quem, caminho: string, metodo = 'GET') => api.pedir(quem, metodo, `/api/lab${caminho}`, undefined, LAB);

beforeAll(async () => {
  api = await montarApi(undefined, { espelho: true });
  sb = api.ids.secao;
  // as contas do apoio ficam na 1ª SB, para a instrução da unidade chegar a elas
  for (const quem of ['semPapel', 'escalante'] as const) {
    const militar = await militarDe(quem);
    await api.banco.query('delete from rastreio where militar_id = $1', [militar]);
    await inserir(api.banco, 'rastreio', { militar_id: militar, unidade_id: sb, jornada: 'adm', desde: '2020-01-01' });
  }
}, 300000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  await api.banco.exec('delete from modulo_liberado; delete from modulo_situacao; delete from instrucao_leitura; delete from instrucao');
  limparCacheDasSituacoes();
});
afterEach(() => vi.restoreAllMocks());

describe('o real recusa o módulo em desenvolvimento', () => {
  it('com as Instruções em desenvolvimento (o padrão), as rotas das Instruções e do Quiz dão 404 com a frase, também para o administrador', async () => {
    expect(MSG_MODULO_EM_DESENVOLVIMENTO).toBe(FRASE);
    for (const quem of ['admin', 'semPapel'] as const) {
      await recusa(await api.pedir(quem, 'GET', '/api/minhas-instrucoes'));
      await recusa(await api.pedir(quem, 'GET', `/api/unidades/${sb}/instrucoes`));
      await recusa(await api.pedir(quem, 'GET', `/api/unidades/${sb}/aplicacao`));
      await recusa(await api.pedir(quem, 'POST', '/api/instrucoes/00000000-0000-4000-8000-000000000001/leitura'));
      await recusa(await api.pedir(quem, 'GET', '/api/quiz/temas'));
      await recusa(await api.pedir(quem, 'GET', '/api/arquivos/00000000-0000-4000-8000-000000000001'));
    }
  });

  it('publicadas, as Instruções respondem, com o que já estava gravado (nada se apaga: voltar a desenvolvimento esconde, publicar de novo mostra)', async () => {
    const id = await inserir(api.banco, 'instrucao', { unidade_id: sb, titulo: 'Nós e amarrações', inicio: '2000-01-01', fim: '2999-12-31', quem_ministra: 'Fulano' });
    const titulos = async () => ((await (await api.pedir('semPapel', 'GET', '/api/minhas-instrucoes')).json()) as { vigentes: { id: string }[] }).vigentes.map((i) => i.id);
    await recusa(await api.pedir('semPapel', 'GET', '/api/minhas-instrucoes'));
    await situar('instrucoes', 'publicado');
    expect(await titulos()).toEqual([id]);
    expect((await api.pedir('semPapel', 'GET', '/api/quiz/temas')).status).not.toBe(404);
    await situar('instrucoes', 'em_desenvolvimento');
    await recusa(await api.pedir('semPapel', 'GET', '/api/minhas-instrucoes'));
    await situar('instrucoes', 'publicado');
    expect(await titulos()).toEqual([id]);
  });

  it('com as Ocorrências em desenvolvimento: 404; publicadas: 200', async () => {
    await recusa(await api.pedir('admin', 'GET', '/api/ocorrencias/catalogos'));
    await recusa(await api.pedir('semPapel', 'GET', '/api/ocorrencias/servico'));
    await situar('ocorrencias', 'publicado');
    expect((await api.pedir('admin', 'GET', '/api/ocorrencias/catalogos')).status).toBe(200);
  });

  it('a situação de um módulo não alcança as rotas de outro: com as Instruções em desenvolvimento, as Ocorrências publicadas respondem, e as rotas do resto também', async () => {
    await situar('ocorrencias', 'publicado');
    expect((await api.pedir('admin', 'GET', '/api/ocorrencias/catalogos')).status).toBe(200);
    expect((await api.pedir('admin', 'GET', '/api/postos')).status).toBe(200);
    await recusa(await api.pedir('admin', 'GET', '/api/minhas-instrucoes'));
  });

  it('sem sessão, a rota segue dando 401 quando o módulo está publicado (o guarda não esconde a recusa de sempre)', async () => {
    await situar('instrucoes', 'publicado');
    await situar('ocorrencias', 'publicado');
    for (const caminho of ['/api/minhas-instrucoes', '/api/quiz/temas', '/api/ocorrencias/catalogos']) {
      expect((await api.app.request(`http://localhost:8787${caminho}`, { headers: { Origin: 'http://localhost:8787' } })).status, caminho).toBe(401);
    }
  });

  it('o administrador que publica pelo PUT vê a rota abrir no mesmo instante (o PUT limpa o que o processo guardou)', async () => {
    await recusa(await api.pedir('semPapel', 'GET', '/api/minhas-instrucoes'));
    expect((await api.pedir('admin', 'PUT', '/api/modulos/instrucoes/situacao', { situacao: 'publicado' })).status).toBe(204);
    expect((await api.pedir('semPapel', 'GET', '/api/minhas-instrucoes')).status).toBe(200);
    expect((await api.pedir('admin', 'PUT', '/api/modulos/instrucoes/situacao', { situacao: 'em_desenvolvimento' })).status).toBe(204);
    await recusa(await api.pedir('semPapel', 'GET', '/api/minhas-instrucoes'));
  });

  it('a situação fica guardada no processo: um pedido seguinte não a lê de novo (uma consulta a modulo_situacao só)', async () => {
    const lida = vi.spyOn(api.banco, 'query');
    for (let i = 0; i < 3; i++) await api.pedir('semPapel', 'GET', '/api/minhas-instrucoes');
    const leituras = lida.mock.calls.filter(([sql]) => /from modulo_situacao/i.test(String(sql)));
    expect(leituras).toHaveLength(1);
  });
});

describe('o espelho (/api/lab) atende só o administrador e o liberado', () => {
  let perfilGestor: string;
  beforeAll(async () => {
    const perfis = (await (await api.pedir('admin', 'GET', '/api/laboratorio/perfis')).json()) as { perfilId: string; nivel: string }[];
    perfilGestor = perfis.find((p) => p.nivel === 'gestor')!.perfilId;
  });
  const escolherPerfil = async (quem: Quem) => expect((await api.pedir(quem, 'PUT', '/api/laboratorio/perfil', { perfilId: perfilGestor })).status).toBe(200);

  it('o liberado nas Instruções acha /api/lab/minhas-instrucoes: 200, sobre o espelho (a instrução do real não aparece)', async () => {
    await inserir(api.banco, 'instrucao', { unidade_id: sb, titulo: 'Só no real', inicio: '2000-01-01', fim: '2999-12-31', quem_ministra: 'Fulano' });
    await liberar('instrucoes', 'semPapel');
    await escolherPerfil('semPapel');
    const r = await lab('semPapel', '/minhas-instrucoes');
    expect(r.status, await r.clone().text()).toBe(200);
    expect(((await r.json()) as { vigentes: unknown[] }).vigentes).toEqual([]);
    expect((await lab('semPapel', '/quiz/temas')).status).not.toBe(404);
    expect((await lab('semPapel', '/ocorrencias/catalogos')).status).toBe(200);
  });

  it('o administrador entra sem liberação', async () => {
    await escolherPerfil('admin');
    expect((await lab('admin', '/minhas-instrucoes')).status).toBe(200);
  });

  it('quem foi liberado só nas Ocorrências também passa (provisório: alcança as rotas do espelho todo, mas só vê dados de teste)', async () => {
    await liberar('ocorrencias', 'escalante');
    await escolherPerfil('escalante');
    expect((await lab('escalante', '/postos')).status).toBe(200);
  });

  it('o comum: 404 com a frase, e o espelho nem é consultado', async () => {
    const transacao = vi.spyOn(api.banco, 'transacao');
    for (const caminho of ['/postos', '/minhas-instrucoes', '/eu']) await recusa(await lab('semPapel', caminho));
    await recusa(await api.pedir('semPapel', 'POST', '/api/lab/qualquer/coisa', {}, LAB));
    // todo pedido ao espelho passa por `transacao` do banco real (o papel do Laboratório): nenhum passou
    expect(transacao).not.toHaveBeenCalled();
  });

  it('a liberação só vale enquanto o módulo está em desenvolvimento: publicado, o liberado deixa de ter o espelho (se não tem outro módulo)', async () => {
    await liberar('instrucoes', 'semPapel');
    await escolherPerfil('semPapel');
    expect((await lab('semPapel', '/postos')).status).toBe(200);
    await situar('instrucoes', 'publicado');
    await recusa(await lab('semPapel', '/postos'));
  });

  it('o liberado que perde a liberação com o módulo aberto: o pedido seguinte é recusado', async () => {
    await liberar('instrucoes', 'semPapel');
    await escolherPerfil('semPapel');
    expect((await lab('semPapel', '/postos')).status).toBe(200);
    await api.banco.query('delete from modulo_liberado');
    await recusa(await lab('semPapel', '/postos'));
  });

  it('sem login o /api/lab segue dando 401, e o pedido sem cabeçalho de quem pode, 409 (a ordem de sempre)', async () => {
    expect((await api.app.request('http://localhost:8787/api/lab/postos', { headers: { ...LAB, Origin: 'http://localhost:8787' } })).status).toBe(401);
    expect((await api.pedir('admin', 'GET', '/api/lab/postos')).status).toBe(409);
  });

  it('/api/laboratorio/eu do comum é null, e escolher o perfil ou recomeçar dá 404 com a frase; o liberado escolhe', async () => {
    const eu = await api.pedir('semPapel', 'GET', '/api/laboratorio/eu');
    expect(eu.status).toBe(200);
    expect(await eu.json()).toBeNull();
    await recusa(await api.pedir('semPapel', 'PUT', '/api/laboratorio/perfil', { perfilId: perfilGestor }));
    await recusa(await api.pedir('semPapel', 'POST', '/api/laboratorio/recomecar'));
    await liberar('laboratorio', 'semPapel');
    await escolherPerfil('semPapel');
    expect(await (await api.pedir('semPapel', 'GET', '/api/laboratorio/eu')).json()).toMatchObject({ perfilId: perfilGestor });
  });
});

describe('a Missão da instrução', () => {
  const automaticas = async (quem: Quem) => (await (await api.pedir(quem, 'GET', `/api/missoes/automaticas?unidade=${sb}`)).json()) as MissaoAutomatica[];

  it('com as Instruções em desenvolvimento: sem a Missão, para ninguém, e a consulta das instruções nem é feita', async () => {
    await inserir(api.banco, 'instrucao', { unidade_id: sb, titulo: 'Nós e amarrações', inicio: '2000-01-01', fim: '2999-12-31', quem_ministra: 'Fulano' });
    const consultas = vi.spyOn(api.banco, 'query');
    expect(await automaticas('semPapel')).toEqual([]);
    expect(await automaticas('admin')).toEqual([]);
    expect(consultas.mock.calls.filter(([sql]) => /instrucao/i.test(String(sql)))).toEqual([]);
  });

  it('publicadas, a Missão volta', async () => {
    const instrucao = await inserir(api.banco, 'instrucao', { unidade_id: sb, titulo: 'Nós e amarrações', inicio: '2000-01-01', fim: '2999-12-31', quem_ministra: 'Fulano' });
    await situar('instrucoes', 'publicado');
    expect(await automaticas('semPapel')).toEqual([{ tipo: 'instrucao', instrucaoId: instrucao, titulo: 'Nós e amarrações' }]);
  });
});

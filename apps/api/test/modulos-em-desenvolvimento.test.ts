import { MSG_MODULO_EM_DESENVOLVIMENTO, type IdDoModuloComSituacao, type MissaoAutomatica, type SituacaoDoModulo } from 'contratos';
import { Hono } from 'hono';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarApp } from '../src/app.ts';
import { guardaDoEspelho } from '../src/laboratorio/aberto.ts';
import type { Banco } from '../src/banco/banco.ts';
import { limparCacheDasSituacoes, situacoesDoProcesso } from '../src/modulos/guarda.ts';
import { noPedido } from '../src/banco/medidor.ts';
import { inserir } from './banco-teste.ts';
import { formulario, planilha } from './planilha-teste.ts';
import { montarApi, SENHA, URL_BASE, type ApiDeTeste, type Quem } from './apoio-api.ts';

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
      await recusa(await api.pedir(quem, 'GET', '/api/quiz/baralhos'));
      await recusa(await api.pedir(quem, 'GET', `/api/unidades/${sb}/acervo`));
      await recusa(await api.pedir(quem, 'POST', `/api/unidades/${sb}/acervo/pastas`, { nome: 'Salvamento', pastaPaiId: null }));
      // todas as rotas do acervo (6.245.1 e 6.245.2) estão sob o guarda das Instruções
      const outro = '00000000-0000-4000-8000-000000000002';
      for (const [metodo, caminho] of [
        ['GET', `/api/unidades/${sb}/acervo/busca?q=nos`],
        ['PATCH', `/api/acervo/pastas/${outro}`],
        ['DELETE', `/api/acervo/pastas/${outro}`],
        ['POST', `/api/unidades/${sb}/acervo/materiais`],
        ['PATCH', `/api/acervo/materiais/${outro}`],
        ['DELETE', `/api/acervo/materiais/${outro}`],
        ['PUT', `/api/acervo/pastas/${outro}/ordem`],
        ['PUT', `/api/unidades/${sb}/acervo/pastas/${outro}/nome`],
        ['DELETE', `/api/unidades/${sb}/acervo/pastas/${outro}/nome`],
        ['POST', `/api/unidades/${sb}/acervo/pastas/${outro}/trava`],
        ['DELETE', `/api/unidades/${sb}/acervo/pastas/${outro}/trava`],
        ['POST', `/api/unidades/${sb}/acervo/espalhar`],
        ['DELETE', `/api/acervo/espalhados/${outro}`],
      ] as const) {
        const r = await api.pedir(quem, metodo, caminho, metodo === 'GET' || metodo === 'DELETE' ? undefined : {});
        expect(r.status, `${quem} ${metodo} ${caminho}`).toBe(404);
        expect(((await r.json()) as { erro: string }).erro, `${quem} ${metodo} ${caminho}`).toBe(FRASE);
      }
      await recusa(await api.pedir(quem, 'GET', '/api/arquivos/00000000-0000-4000-8000-000000000001'));
    }
  });

  it('publicadas, as Instruções respondem, com o que já estava gravado (nada se apaga: voltar a desenvolvimento esconde, publicar de novo mostra)', async () => {
    const id = await inserir(api.banco, 'instrucao', { unidade_id: sb, titulo: 'Nós e amarrações', inicio: '2000-01-01', fim: '2999-12-31', quem_ministra: 'Fulano' });
    const titulos = async () => ((await (await api.pedir('semPapel', 'GET', '/api/minhas-instrucoes')).json()) as { vigentes: { id: string }[] }).vigentes.map((i) => i.id);
    await recusa(await api.pedir('semPapel', 'GET', '/api/minhas-instrucoes'));
    await situar('instrucoes', 'publicado');
    expect(await titulos()).toEqual([id]);
    expect((await api.pedir('semPapel', 'GET', '/api/quiz/baralhos')).status).not.toBe(404);
    expect((await api.pedir('semPapel', 'GET', `/api/unidades/${sb}/acervo`)).status).not.toBe(404);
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

  // 6.244.3 (M9): a importação da classificação grava no catálogo real das Ocorrências; com o módulo em desenvolvimento ela responde 404, como as rotas do módulo
  it('a importação da classificação das Ocorrências: 404 com o módulo em desenvolvimento (prévia, confirmação e modelo); publicado, segue como sempre', async () => {
    const caminho = `/api/unidades/${api.ids.raiz}/importacao/ocorrencias-classificacao`;
    const arquivo = async () => formulario(await planilha({ CLASSIFICACAO: [['NATUREZA', 'GRUPO', 'SUBGRUPO', 'PEDE_AREA'], ['Salvamento marítimo', 'Afogamento', 'Em rio', 'NAO']] }));
    const naturezas = async () => (await api.banco.query("select 1 from ocorrencia_natureza where nome = 'Salvamento marítimo'")).rows.length;
    await recusa(await api.pedir('admin', 'POST', caminho, await arquivo()));
    await recusa(await api.pedir('admin', 'POST', `${caminho}?confirmar=1`, await arquivo()));
    await recusa(await api.pedir('admin', 'GET', `${caminho}/modelo`));
    expect(await naturezas()).toBe(0);
    // a importação de outro cadastro não é alcançada pelo guarda das Ocorrências
    expect((await api.pedir('admin', 'GET', `/api/unidades/${api.ids.raiz}/importacao/feriados/modelo`)).status).toBe(200);
    await situar('ocorrencias', 'publicado');
    expect((await api.pedir('admin', 'GET', `${caminho}/modelo`)).status).toBe(200);
    expect((await api.pedir('admin', 'POST', caminho, await arquivo())).status).toBe(200);
    expect((await api.pedir('admin', 'POST', `${caminho}?confirmar=1`, await arquivo())).status).toBe(200);
    expect(await naturezas()).toBe(1);
    await api.banco.exec("delete from ocorrencia_subgrupo where nome = 'Em rio'; delete from ocorrencia_grupo where nome = 'Afogamento'; delete from ocorrencia_natureza where nome = 'Salvamento marítimo'");
  });

  // 6.244.3 (M-b): a tabela `municipio` só é usada pelas Ocorrências: a importação dos municípios segue a situação do módulo
  it('a importação dos municípios: 404 com as Ocorrências em desenvolvimento (prévia, confirmação e modelo); publicadas, segue como sempre', async () => {
    const caminho = `/api/unidades/${api.ids.raiz}/importacao/municipios`;
    const arquivo = async () => formulario(await planilha({ MUNICIPIOS: [['CODIGO_IBGE', 'MUNICIPIO'], ['2699901', 'Vila Fictícia do Sul']] }));
    const municipios = async () => (await api.banco.query("select 1 from municipio where codigo_ibge = '2699901'")).rows.length;
    await recusa(await api.pedir('admin', 'POST', caminho, await arquivo()));
    await recusa(await api.pedir('admin', 'POST', `${caminho}?confirmar=1`, await arquivo()));
    await recusa(await api.pedir('admin', 'GET', `${caminho}/modelo`));
    expect(await municipios()).toBe(0);
    await situar('ocorrencias', 'publicado');
    expect((await api.pedir('admin', 'GET', `${caminho}/modelo`)).status).toBe(200);
    expect((await api.pedir('admin', 'POST', caminho, await arquivo())).status).toBe(200);
    expect((await api.pedir('admin', 'POST', `${caminho}?confirmar=1`, await arquivo())).status).toBe(200);
    expect(await municipios()).toBe(1);
    await api.banco.exec("delete from municipio where codigo_ibge = '2699901'");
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
    for (const caminho of ['/api/minhas-instrucoes', '/api/quiz/baralhos', '/api/ocorrencias/catalogos']) {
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
    expect((await lab('semPapel', '/quiz/baralhos')).status).not.toBe(404);
    const sbDoEspelho = (await api.banco.query<{ id: string }>("select id from laboratorio.unidade where sigla = '1ª SB'")).rows[0]!.id;
    expect((await lab('semPapel', `/unidades/${sbDoEspelho}/acervo`)).status).toBe(200);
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

// I3 da revisão: a situação guardada vale poucos segundos (há vários processos da API: o PUT só limpa o seu), e uma leitura que estava no ar quando o PUT limpou não regrava a cópia velha
describe('a situação guardada no processo', () => {
  /** Um banco que só responde à leitura das situações, uma resposta de cada vez, e conta as consultas. */
  function bancoFalso() {
    const pendentes: ((rows: { modulo: string; situacao: string }[]) => void)[] = [];
    let consultas = 0;
    const banco = { query: () => { consultas++; return new Promise((resolve) => pendentes.push((rows) => resolve({ rows }))); } } as unknown as Banco;
    return { banco, consultas: () => consultas, responder: (rows: { modulo: string; situacao: string }[] = []) => { const resolver = pendentes.shift(); if (!resolver) throw new Error('nenhuma consulta pendente'); resolver(rows); } };
  }

  it('vale por 5 segundos e depois lê de novo', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const b = bancoFalso();
      const p = situacoesDoProcesso(b.banco);
      b.responder();
      await p;
      await situacoesDoProcesso(b.banco);
      expect(b.consultas()).toBe(1);
      vi.setSystemTime(Date.now() + 4_000);
      await situacoesDoProcesso(b.banco);
      expect(b.consultas()).toBe(1);
      vi.setSystemTime(Date.now() + 2_000);
      const de_novo = situacoesDoProcesso(b.banco);
      b.responder();
      await de_novo;
      expect(b.consultas()).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a leitura que estava no ar quando o PUT limpou (número de geração) responde ao seu pedido, mas não regrava a cópia velha', async () => {
    limparCacheDasSituacoes();
    const b = bancoFalso();
    const emVoo = situacoesDoProcesso(b.banco);
    // o administrador publica as Instruções (o PUT limpa) enquanto a leitura velha ainda não voltou
    limparCacheDasSituacoes();
    b.responder([{ modulo: 'instrucoes', situacao: 'em_desenvolvimento' }]);
    expect((await emVoo).instrucoes).toBe('em_desenvolvimento');
    // o pedido seguinte lê de novo, e não encontra a cópia velha guardada
    const seguinte = situacoesDoProcesso(b.banco);
    b.responder([{ modulo: 'instrucoes', situacao: 'publicado' }]);
    expect((await seguinte).instrucoes).toBe('publicado');
    expect(b.consultas()).toBe(2);
  });
});

// M3 e M10 da revisão: o guarda do espelho vem antes da checagem de migração (o comum recebe 404, nunca 503), e, com a 0114 ainda não aplicada, deixa seguir para o 503 da migração (e não dá 500)
describe('o guarda do espelho e a migração pendente', () => {
  const EMAILS: Partial<Record<Quem, string>> = { admin: 'admin@exemplo.test', semPapel: 'comum@exemplo.test' };
  async function cookieDe(quem: Quem) {
    const r = await api.app.request(`${URL_BASE}/api/auth/sign-in/email`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: URL_BASE }, body: JSON.stringify({ email: EMAILS[quem], password: SENHA }) });
    return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  }
  const pedido = (cookie: string) => ({ headers: { Cookie: cookie, Origin: URL_BASE, ...LAB } });

  it('com migração pendente, o comum recebe 404 "em desenvolvimento" (e não 503), e o administrador, o 503 da migração', async () => {
    const atrasado = criarApp({ banco: api.banco, auth: api.auth, migracoesEsperadas: ['9999_futura.sql'], intervaloMs: 0 });
    const comum = await atrasado.request(`${URL_BASE}/api/lab/postos`, pedido(await cookieDe('semPapel')));
    expect(comum.status).toBe(404);
    expect(await comum.json()).toEqual({ erro: FRASE });
    expect((await atrasado.request(`${URL_BASE}/api/lab/postos`, pedido(await cookieDe('admin')))).status).toBe(503);
  });

  it('com a 0114 ainda não aplicada (sem as tabelas dos módulos), o guarda não quebra: deixa seguir, e a checagem de migração responde 503', async () => {
    const cookie = await cookieDe('semPapel');
    const m = new Hono();
    m.use('*', guardaDoEspelho(api.banco, api.auth));
    m.get('/x', (c) => c.text('passou'));
    await api.banco.exec('alter table modulo_liberado rename to modulo_liberado_x; alter table modulo_situacao rename to modulo_situacao_x');
    limparCacheDasSituacoes();
    try {
      const r = await m.request('http://localhost/x', { headers: { Cookie: cookie, Origin: URL_BASE } });
      expect(r.status, await r.clone().text()).toBe(200);
      const atrasado = criarApp({ banco: api.banco, auth: api.auth, migracoesEsperadas: ['9999_futura.sql'], intervaloMs: 0 });
      expect((await atrasado.request(`${URL_BASE}/api/lab/postos`, pedido(cookie))).status).toBe(503);
    } finally {
      await api.banco.exec('alter table modulo_liberado_x rename to modulo_liberado; alter table modulo_situacao_x rename to modulo_situacao');
      limparCacheDasSituacoes();
    }
  });
});

// M4 da revisão: o medidor de tráfego (`noPedido`) conta as consultas do pedido: o comum não faz nenhuma consulta ao schema do espelho
describe('o espelho não é consultado para quem não pode usá-lo', () => {
  it('o pedido do comum ao /api/lab mede consultas só ao real, e nenhuma delas toca o schema laboratorio', async () => {
    const sqls: string[] = [];
    const consulta = api.banco.query.bind(api.banco);
    vi.spyOn(api.banco, 'query').mockImplementation(((sql: string, params?: unknown[]) => { sqls.push(sql); return consulta(sql, params); }) as never);
    const { resultado, medida } = await noPedido(() => lab('semPapel', '/postos'));
    await recusa(resultado);
    expect(medida.consultas).toBeGreaterThan(0);
    expect(sqls.filter((q) => /laboratorio/i.test(q) && !/modulo_|usuario|papel/i.test(q))).toEqual([]);
  });
});

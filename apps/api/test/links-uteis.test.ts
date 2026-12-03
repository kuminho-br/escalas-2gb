import { CORES_DAS_INICIAIS, GALERIA, iniciaisDoNome, type LinkUtil } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { URL_BASE, montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';

// 6.102.3, Tarefa 1: os links úteis da pessoa (`/api/eu/links`). Contas e endereços fictícios (D7).
let api: ApiDeTeste;
const EU = 'semPapel' as Quem;
const OUTRO = 'escalante' as Quem;
const galeria = (nome = 'Portal', endereco = 'https://portal.exemplo.test/') => ({ nome, endereco, icone: { tipo: 'galeria', galeria: 'portal' } });
const criar = (corpo: unknown, quem = EU) => api.pedir(quem, 'POST', '/api/eu/links', corpo);
const listar = async (quem = EU) => (await (await api.pedir(quem, 'GET', '/api/eu/links')).json()) as LinkUtil[];
const novo = async (corpo: unknown, quem = EU) => {
  const r = await criar(corpo, quem);
  expect(r.status, await r.clone().text()).toBe(201);
  return (await r.json()) as LinkUtil;
};

/** Um PNG só com o que o servidor confere: a assinatura, o IHDR com as medidas e o IEND; `tamanho` completa com zeros. */
function png(largura: number, altura: number, tamanho = 0): Uint8Array {
  const base = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52];
  const medida = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const fim = [0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
  const bytes = [...base, ...medida(largura), ...medida(altura), 8, 6, 0, 0, 0, 0, 0, 0, 0, ...fim];
  const saida = new Uint8Array(Math.max(bytes.length, tamanho));
  saida.set(bytes);
  return saida;
}
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9, 0, 0, 0, 0]);
const formulario = (imagem?: Uint8Array, campos: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ nome: 'Meu sistema', endereco: 'https://sistema.exemplo.test/', ...campos })) f.append(k, v);
  if (imagem) f.append('imagem', new File([imagem as BlobPart], 'icone.png', { type: 'image/png' }));
  return f;
};

beforeAll(async () => {
  api = await montarApi();
}, 120000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  await api.banco.exec('delete from link_util');
});

describe('os links úteis (6.102.3)', () => {
  it('criar e listar na ordem de criação', async () => {
    expect(await listar()).toEqual([]);
    const a = await novo(galeria('  SEI  ', '  https://sei.exemplo.test/entrar  '));
    expect(a).toEqual({ id: a.id, nome: 'SEI', endereco: 'https://sei.exemplo.test/entrar', icone: { tipo: 'galeria', galeria: 'portal' } });
    const b = await novo({ nome: 'Diário Oficial', endereco: 'http://diario.exemplo.test', icone: { tipo: 'iniciais', cor: CORES_DAS_INICIAIS[1] } });
    expect(b.icone).toEqual({ tipo: 'iniciais', iniciais: 'DO', cor: CORES_DAS_INICIAIS[1] });
    const c = await novo(formulario(png(64, 64)));
    expect(c).toMatchObject({ nome: 'Meu sistema', icone: { tipo: 'imagem' } });
    expect(await listar()).toEqual([a, b, c]);
    // tirar o do meio não mexe nos outros, e o novo vai para o fim
    expect((await api.pedir(EU, 'DELETE', `/api/eu/links/${b.id}`)).status).toBe(204);
    const d = await novo(galeria('Outro'));
    expect((await listar()).map((x) => x.id)).toEqual([a.id, c.id, d.id]);
  });

  it('as iniciais saem do nome', () => {
    expect(iniciaisDoNome('Diário Oficial')).toBe('DO');
    expect(iniciaisDoNome('Portal da Transparência')).toBe('PT');
    expect(iniciaisDoNome('Escala do mês')).toBe('EM');
    expect(iniciaisDoNome('  SEI ')).toBe('SE');
    expect(iniciaisDoNome('é')).toBe('É');
    // o hífen e o ponto não viram inicial
    expect(iniciaisDoNome('E-mail')).toBe('EM');
    expect(iniciaisDoNome('Férias - consulta')).toBe('FC');
    // um nome só de palavras curtas, ou sem letra nenhuma, ainda tem inicial
    expect(iniciaisDoNome('de')).toBe('DE');
    expect(iniciaisDoNome('★')).toBe('★');
  });

  it('o endereço só aceita http e https', async () => {
    for (const endereco of ['javascript:alert(1)', 'www.sei.pe.gov.br', 'ftp://exemplo.test', 'http:exemplo.test', '', `https://exemplo.test/${'a'.repeat(500)}`]) {
      const r = await criar(galeria('X', endereco));
      expect(r.status, endereco).toBe(400);
      expect(((await r.json()) as { campos: Record<string, string> }).campos.endereco, endereco).toBeTruthy();
      const m = await criar(formulario(png(64, 64), { endereco }));
      expect(m.status, endereco).toBe(400);
      expect(((await m.json()) as { campos: Record<string, string> }).campos.endereco, endereco).toBeTruthy();
    }
    for (const [corpo, campo] of [[galeria(''), 'nome'], [galeria('N'.repeat(41)), 'nome'], [{ ...galeria(), icone: { tipo: 'galeria', galeria: 'foguete' } }, 'icone.galeria'], [{ ...galeria(), icone: { tipo: 'iniciais', cor: '#000000' } }, 'icone.cor']] as const) {
      const r = await criar(corpo);
      expect(r.status, campo).toBe(400);
      expect(((await r.json()) as { campos: Record<string, string> }).campos[campo], campo).toBeTruthy();
    }
    // a imagem não vem em JSON
    expect((await criar({ ...galeria(), icone: { tipo: 'imagem' } })).status).toBe(400);
    expect((await criar(galeria('N'.repeat(40)))).status).toBe(201);
    expect(await listar()).toHaveLength(1);
  });

  it('o servidor confere a assinatura e as medidas do PNG', async () => {
    const recusa = async (corpo: FormData, frase: string) => {
      const r = await criar(corpo);
      expect(r.status, frase).toBe(400);
      expect(await r.json(), frase).toEqual({ erro: frase, campos: { imagem: frase } });
    };
    await recusa(formulario(png(300, 120)), 'A imagem tem 300×120 px; ela precisa ser quadrada, de 32 a 256 px.');
    await recusa(formulario(png(16, 16)), 'A imagem tem 16×16 px; ela precisa ser quadrada, de 32 a 256 px.');
    await recusa(formulario(png(257, 256)), 'A imagem tem 257×256 px; ela precisa ser quadrada, de 32 a 256 px.');
    await recusa(formulario(png(64, 61)), 'A imagem tem 64×61 px; ela precisa ser quadrada, de 32 a 256 px.');
    await recusa(formulario(JPG), 'A imagem precisa ser PNG.');
    await recusa(formulario(new TextEncoder().encode('isto não é uma imagem')), 'A imagem precisa ser PNG.');
    await recusa(formulario(new Uint8Array(0)), 'A imagem precisa ser PNG.');
    await recusa(formulario(png(64, 64, 101 * 1024)), 'A imagem tem 101 KB; o limite é 100 KB.');
    await recusa(formulario(png(64, 64, 102401)), 'A imagem tem 101 KB; o limite é 100 KB.');
    await recusa(formulario(), 'Escolha um PNG, ou use a galeria ou as iniciais.');
    expect(await listar()).toEqual([]);
    // no limite passa: 100 KB, 32 e 256 px, e os lados com 2 px de diferença
    for (const imagem of [png(64, 64, 102400), png(32, 32), png(256, 256), png(64, 62)]) expect((await criar(formulario(imagem))).status).toBe(201);
    const [primeiro] = await listar();
    const r = await api.pedir(EU, 'GET', `/api/eu/links/${primeiro!.id}/imagem`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/png');
    expect(r.headers.get('cache-control')).toBe('private, max-age=86400');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(png(64, 64, 102400));
    // um link sem imagem não tem o que mostrar
    const sem = await novo(galeria());
    expect((await api.pedir(EU, 'GET', `/api/eu/links/${sem.id}/imagem`)).status).toBe(404);
  });

  it('o 21º link é recusado', async () => {
    for (let i = 1; i <= 19; i++) await novo(galeria(`Link ${i}`));
    // dois ao mesmo tempo no último lugar: só um entra
    const dois = await Promise.all([criar(galeria('A')), criar(galeria('B'))]);
    expect(dois.map((r) => r.status).sort()).toEqual([201, 409]);
    const r = await criar(galeria('Link 21'));
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ erro: 'Você já tem 20 links. Tire um para adicionar outro.' });
    expect((await criar(formulario(png(64, 64)))).status).toBe(409);
    expect(await listar()).toHaveLength(20);
    // o limite é de cada pessoa
    expect((await criar(galeria(), OUTRO)).status).toBe(201);
  });

  it('cada conta só vê e tira os seus', async () => {
    const meu = await novo(formulario(png(64, 64)));
    expect(await listar(OUTRO)).toEqual([]);
    for (const [metodo, caminho] of [['DELETE', `/api/eu/links/${meu.id}`], ['GET', `/api/eu/links/${meu.id}/imagem`], ['DELETE', '/api/eu/links/nao-e-id'], ['GET', '/api/eu/links/nao-e-id/imagem']] as const) {
      const r = await api.pedir(OUTRO, metodo, caminho);
      expect(r.status, caminho).toBe(404);
      expect(await r.json(), caminho).toEqual({ erro: 'Link não encontrado.' });
    }
    expect(await listar()).toHaveLength(1);
    expect((await api.pedir(EU, 'DELETE', `/api/eu/links/${meu.id}`)).status).toBe(204);
    expect((await api.pedir(EU, 'DELETE', `/api/eu/links/${meu.id}`)).status).toBe(404);
  });

  it('sem sessão, com a senha provisória ou desativada, a conta não passa', async () => {
    expect((await api.app.request(`${URL_BASE}/api/eu/links`)).status).toBe(401);
    const meu = await novo(galeria());
    const rotas = [['GET', '/api/eu/links'], ['POST', '/api/eu/links'], ['DELETE', `/api/eu/links/${meu.id}`], ['GET', `/api/eu/links/${meu.id}/imagem`]] as const;
    const conferir = async (status: number) => {
      for (const [metodo, caminho] of rotas) expect((await api.pedir(EU, metodo, caminho, metodo === 'POST' ? galeria() : undefined)).status, `${metodo} ${caminho}`).toBe(status);
    };
    await api.banco.query("update usuario set senha_provisoria_ate = now() + interval '1 day' where id = $1", [api.usuarios.semPapel]);
    await conferir(403);
    await api.banco.query('update usuario set senha_provisoria_ate = null, ativo = false where id = $1', [api.usuarios.semPapel]);
    await conferir(401);
    await api.banco.query('update usuario set ativo = true where id = $1', [api.usuarios.semPapel]);
    expect(await listar()).toHaveLength(1);
  });

  it('apagar a conta leva os links', async () => {
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    const militar = await inserir(api.banco, 'militar', { matricula: '100701-2', posto_grad_id: sd, nome_guerra: 'M70B' });
    const conta = await inserir(api.banco, 'usuario', { nome: 'Conta que sai', email: 'sai70@exemplo.test', militar_id: militar });
    await inserir(api.banco, 'link_util', { usuario_id: conta, ordem: 1, nome: 'Portal', endereco: 'https://exemplo.test/', icone: 'galeria', galeria: GALERIA[0] });
    await api.banco.query('delete from usuario where id = $1', [conta]);
    expect((await api.banco.query('select 1 from link_util where usuario_id = $1', [conta])).rows).toHaveLength(0);
  });
});

import type { ImagemDoModulo } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app.ts';
import type { Banco } from '../src/banco/banco.ts';
import { entrarComo, montarApi, URL_BASE, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15', { andando: true });

// 6.183, Tarefa 1: as imagens dos módulos. Cenário fictício (D7): o 2º GB (gestorGb) e a 1ª SB embaixo dele (gestorSb); o escalante da 1ª SB e o militar comum. O relógio é injetado.
let api: ApiDeTeste;
let relogio = new Date('2027-03-10T15:00:00Z');
let gestorSb: Pessoa;
let gb: string;
let sb: string;
/** Os comandos que as transações mandaram ao banco, na ordem. */
const comandos: { sql: string; params: unknown[] }[] = [];
/** O SQL das consultas feitas fora de transação (as leituras das rotas GET), na ordem. */
const leituras: string[] = [];
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 1, 2, 3]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
const PDF = new Uint8Array(Buffer.from('%PDF-1.4 ficticio'));
const form = (nome: string, tipo: string, bytes: Uint8Array) => {
  const f = new FormData();
  f.append('arquivo', new File([bytes as BlobPart], nome, { type: tipo }));
  return f;
};
const por = (quem: 'gestorGb' | 'escalante' | 'semPapel', u: string, modulo: string, f: FormData) => api.pedir(quem, 'PUT', `/api/unidades/${u}/imagens-dos-modulos/${modulo}`, f);
const lista = async (u: string, quem: 'gestorGb' | 'semPapel' = 'semPapel') => {
  const r = await api.pedir(quem, 'GET', `/api/unidades/${u}/imagens-dos-modulos`);
  expect(r.status, await r.clone().text()).toBe(200);
  return (await r.json()) as ImagemDoModulo[];
};
const de = async (u: string, modulo: string) => (await lista(u)).find((i) => i.modulo === modulo)!;
const arquivos = async () => (await api.banco.query<{ n: number }>('select count(*)::int as n from arquivo')).rows[0]!.n;
const erro = async (r: Response, status: number, frase?: string) => {
  expect(r.status, await r.clone().text()).toBe(status);
  if (frase) expect(((await r.json()) as { erro: string }).erro).toBe(frase);
};

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => {
    const registrando: Banco = { ...banco, query: ((sql: string, params?: unknown[]) => { leituras.push(sql); return banco.query(sql, params); }) as Banco['query'], transacao: (fn) => banco.transacao((tx) => fn({ ...tx, query: ((sql: string, params?: unknown[]) => { comandos.push({ sql, params: params ?? [] }); return tx.query(sql, params); }) as typeof tx.query })) };
    return criarApp({ banco: registrando, auth, limiteDeBuscas: Infinity, agora: () => relogio });
  });
  gb = api.ids.gb;
  sb = api.ids.secao;
  gestorSb = await entrarComo(api, { matricula: '100951-1', nome: 'GESTORSB2', nivel: { papel: 'gestor', unidadeId: sb } });
}, 120000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  relogio = new Date('2027-03-10T15:00:00Z');
  await api.banco.exec('delete from imagem_do_modulo; delete from arquivo');
});

describe('as imagens dos módulos (6.183)', () => {
  it('sem foto, os dez módulos do mosaico valem a arte do sistema', async () => {
    const l = await lista(sb);
    expect(l.map((i) => i.modulo)).toEqual(['escalas', 'peculio', 'estrutura', 'visualizacao', 'meu-voluntariado', 'minha-ficha', 'instrucoes', 'quiz', 'configuracoes', 'laboratorio']);
    expect(l.every((i) => i.origem === 'arte' && i.daUnidade === null && i.postaPor === null && i.postaEm === null)).toBe(true);
  });

  it('a foto da unidade de cima vale para a de baixo até ela pôr a sua; DELETE volta à arte', async () => {
    const r = await por('gestorGb', gb, 'visualizacao', form('foto do gb.png', 'image/png', PNG));
    expect(r.status, await r.clone().text()).toBe(204);
    expect(await de(gb, 'visualizacao')).toMatchObject({ origem: 'propria', daUnidade: { id: gb, sigla: '2º GB' }, postaPor: 'SD GESTORGB', postaEm: expect.any(String) });
    expect(await de(sb, 'visualizacao')).toMatchObject({ origem: 'herdada', daUnidade: { id: gb, sigla: '2º GB' } });
    // a de baixo põe a sua: vale a dela, e a de cima segue com a sua
    expect((await gestorSb.pedir('PUT', `/api/unidades/${sb}/imagens-dos-modulos/visualizacao`, form('foto da sb.jpg', 'image/jpeg', JPG))).status).toBe(204);
    expect(await de(sb, 'visualizacao')).toMatchObject({ origem: 'propria', daUnidade: { id: sb, sigla: '1ª SB' }, postaPor: 'SD GESTORSB2' });
    expect(await de(gb, 'visualizacao')).toMatchObject({ origem: 'propria', daUnidade: { id: gb } });
    // DELETE na de baixo: volta a valer a de cima; na de cima: volta à arte
    expect((await gestorSb.pedir('DELETE', `/api/unidades/${sb}/imagens-dos-modulos/visualizacao`)).status).toBe(204);
    expect(await de(sb, 'visualizacao')).toMatchObject({ origem: 'herdada', daUnidade: { id: gb } });
    expect((await api.pedir('gestorGb', 'DELETE', `/api/unidades/${gb}/imagens-dos-modulos/visualizacao`)).status).toBe(204);
    expect(await de(sb, 'visualizacao')).toMatchObject({ origem: 'arte', daUnidade: null });
    // a foto trocada e a tirada não ficam no depósito
    expect(await arquivos()).toBe(0);
  });

  it('trocar a foto apaga a anterior do depósito', async () => {
    await por('gestorGb', gb, 'quiz', form('um.png', 'image/png', PNG));
    await por('gestorGb', gb, 'quiz', form('dois.webp', 'image/webp', WEBP));
    expect(await arquivos()).toBe(1);
    expect((await api.banco.query<{ tipo: string }>('select tipo from arquivo')).rows[0]!.tipo).toBe('image/webp');
  });

  it('o envio trava a unidade e o módulo antes de ler a foto atual (o banco de teste não corre em paralelo: a trava só se prova pelo comando) (6.195)', async () => {
    // o id da unidade em maiúsculas no endereço cai na mesma trava
    for (const u of [gb, gb.toUpperCase()]) {
      comandos.length = 0;
      expect((await por('gestorGb', u, 'quiz', form('q.png', 'image/png', PNG))).status).toBe(204);
      const trava = comandos.findIndex((c) => c.sql.includes('pg_advisory_xact_lock'));
      const leitura = comandos.findIndex((c) => /from imagem_do_modulo/.test(c.sql));
      const escrita = comandos.findIndex((c) => /^\s*(insert|update|delete)/i.test(c.sql));
      expect(trava).toBeGreaterThanOrEqual(0);
      expect(trava).toBeLessThan(leitura);
      expect(trava).toBeLessThan(escrita);
      expect(comandos[trava]!.params).toEqual([`imagem:${gb}:quiz`]);
    }
  });

  it('dois envios ao mesmo tempo terminam com uma foto só e nenhum arquivo sem dono (6.195)', async () => {
    const respostas = await Promise.all([por('gestorGb', gb, 'quiz', form('um.png', 'image/png', PNG)), por('gestorGb', gb, 'quiz', form('dois.webp', 'image/webp', WEBP))]);
    expect(respostas.map((r) => r.status)).toEqual([204, 204]);
    expect((await api.banco.query('select 1 from imagem_do_modulo')).rows).toHaveLength(1);
    expect(await arquivos()).toBe(1);
    expect((await api.banco.query('select 1 from arquivo a where not exists (select 1 from imagem_do_modulo i where i.arquivo_id = a.id)')).rows).toEqual([]);
  });

  it('o arquivo que não é JPG, PNG ou WebP dá 400, mesmo com o nome e o tipo de imagem (Review Focus 3)', async () => {
    await erro(await por('gestorGb', gb, 'quiz', form('relatorio.pdf', 'application/pdf', PDF)), 400, 'Escolha uma imagem JPG, PNG ou WebP.');
    // um PDF renomeado para .jpg, com o tipo de imagem declarado
    await erro(await por('gestorGb', gb, 'quiz', form('foto.jpg', 'image/jpeg', PDF)), 400, 'Escolha uma imagem JPG, PNG ou WebP.');
    await erro(await por('gestorGb', gb, 'quiz', form('foto.png', 'image/png', JPG)), 400);
    await erro(await por('gestorGb', gb, 'quiz', form('vazio.png', 'image/png', new Uint8Array())), 400);
    // sem arquivo no corpo
    await erro(await api.pedir('gestorGb', 'PUT', `/api/unidades/${gb}/imagens-dos-modulos/quiz`, { arquivo: 'x' }), 400);
    expect(await arquivos()).toBe(0);
    expect((await api.banco.query('select 1 from imagem_do_modulo')).rows).toEqual([]);
  });

  it('o JPEG verdadeiro declarado como image/jpg ou image/pjpeg (navegadores e sistemas antigos) é aceito (revisão final)', async () => {
    for (const tipo of ['image/jpg', 'image/pjpeg']) {
      expect((await por('gestorGb', gb, 'quiz', form('foto.jpg', tipo, JPG))).status, tipo).toBe(204);
    }
    expect((await api.banco.query<{ tipo: string }>('select tipo from arquivo')).rows).toEqual([{ tipo: 'image/jpeg' }]);
    // o tipo de outra imagem continua recusado
    await erro(await por('gestorGb', gb, 'quiz', form('foto.jpg', 'image/png', JPG)), 400);
  });

  it('o ETag da foto não deixa à mostra o id do arquivo no depósito (revisão final)', async () => {
    await por('gestorGb', gb, 'quiz', form('q.png', 'image/png', PNG));
    const id = (await api.banco.query<{ id: string }>('select id from arquivo')).rows[0]!.id;
    const r = await api.pedir('semPapel', 'GET', `/api/modulos/quiz/imagem?unidade=${gb}`);
    const etag = r.headers.get('etag')!;
    expect(etag).toBeTruthy();
    expect(etag).not.toContain(id);
  });

  it('o arquivo acima de 4 MB dá 400', async () => {
    const grande = new Uint8Array(4 * 1024 * 1024 + 1);
    grande.set(PNG);
    await erro(await por('gestorGb', gb, 'quiz', form('grande.png', 'image/png', grande)), 400);
    expect(await arquivos()).toBe(0);
  });

  it('só o gestor ou o administrador troca a foto (403); a unidade que não existe é 404; o módulo sem bloco ou inexistente é 404', async () => {
    await erro(await por('escalante', sb, 'quiz', form('a.png', 'image/png', PNG)), 403);
    await erro(await por('semPapel', sb, 'quiz', form('a.png', 'image/png', PNG)), 403);
    await erro(await api.pedir('escalante', 'DELETE', `/api/unidades/${sb}/imagens-dos-modulos/quiz`), 403);
    await erro(await por('gestorGb', '00000000-0000-4000-8000-000000000000', 'quiz', form('a.png', 'image/png', PNG)), 404);
    await erro(await por('gestorGb', gb, 'missoes', form('a.png', 'image/png', PNG)), 404);
    await erro(await por('gestorGb', gb, 'enquete', form('a.png', 'image/png', PNG)), 404);
    expect(await arquivos()).toBe(0);
  });

  it('o gestor da seção não troca a foto da unidade de cima (403), e a de cima troca a de baixo só pela própria unidade', async () => {
    await erro(await gestorSb.pedir('PUT', `/api/unidades/${gb}/imagens-dos-modulos/quiz`, form('a.png', 'image/png', PNG)), 403);
    await erro(await gestorSb.pedir('DELETE', `/api/unidades/${gb}/imagens-dos-modulos/quiz`), 403);
  });

  it('o GET da imagem serve a foto em vigor com o tipo certo e cache, ou 404 quando vale a arte', async () => {
    await erro(await api.pedir('semPapel', 'GET', `/api/modulos/visualizacao/imagem?unidade=${sb}`), 404);
    await por('gestorGb', gb, 'visualizacao', form('foto.png', 'image/png', PNG));
    // a unidade de baixo recebe a da de cima
    const r = await api.pedir('semPapel', 'GET', `/api/modulos/visualizacao/imagem?unidade=${sb}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/png');
    expect(r.headers.get('cache-control')).toMatch(/max-age=/);
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(PNG);
    // a de cima não vê a de baixo
    await gestorSb.pedir('PUT', `/api/unidades/${sb}/imagens-dos-modulos/quiz`, form('q.jpg', 'image/jpeg', JPG));
    await erro(await api.pedir('semPapel', 'GET', `/api/modulos/quiz/imagem?unidade=${gb}`), 404);
    expect((await api.pedir('semPapel', 'GET', `/api/modulos/quiz/imagem?unidade=${sb}`)).headers.get('content-type')).toBe('image/jpeg');
    // módulo inválido ou unidade inválida: 404
    await erro(await api.pedir('semPapel', 'GET', `/api/modulos/missoes/imagem?unidade=${sb}`), 404);
    await erro(await api.pedir('semPapel', 'GET', '/api/modulos/quiz/imagem?unidade=nada'), 404);
  });

  it('a tela inicial lê as imagens em vigor da unidade de trabalho junto com as evidências', async () => {
    await por('gestorGb', gb, 'minha-ficha', form('f.png', 'image/png', PNG));
    const m = (await (await api.pedir('semPapel', 'GET', `/api/inicio/modulos?unidade=${sb}`)).json()) as { imagens: ImagemDoModulo[] };
    expect(m.imagens.find((i) => i.modulo === 'minha-ficha')).toMatchObject({ origem: 'herdada', daUnidade: { sigla: '2º GB' } });
  });
});

// 6.213: a imagem do módulo vai com ETag e cache; com o mesmo ETag a resposta é 304 e o conteúdo (bytea) nem é lido do banco
describe('a imagem do módulo com 304 e cache (6.213)', () => {
  const LE_O_CONTEUDO = 'select tipo, conteudo from arquivo';
  const pedirImagem = (u: string, extra = '', cabecalhos: Record<string, string> = {}) => api.pedir('semPapel', 'GET', `/api/modulos/visualizacao/imagem?unidade=${u}${extra}`, undefined, cabecalhos);

  it('com o If-None-Match igual, responde 304 sem corpo e sem ler o conteúdo da foto', async () => {
    await por('gestorGb', gb, 'visualizacao', form('foto.png', 'image/png', PNG));
    const primeira = await pedirImagem(sb);
    expect(primeira.status).toBe(200);
    const etag = primeira.headers.get('etag')!;
    expect(leituras.some((q) => q.includes(LE_O_CONTEUDO))).toBe(true);
    leituras.length = 0;
    const segunda = await pedirImagem(sb, '', { 'If-None-Match': etag });
    expect(segunda.status).toBe(304);
    expect(await segunda.text()).toBe('');
    expect(segunda.headers.get('etag')).toBe(etag);
    expect(segunda.headers.get('cache-control')).toBe('private, max-age=3600');
    expect(leituras.filter((q) => q.includes(LE_O_CONTEUDO))).toEqual([]);
  });

  it('com outro ETag (a foto foi trocada), responde 200 com a foto nova', async () => {
    await por('gestorGb', gb, 'visualizacao', form('foto.png', 'image/png', PNG));
    const antigo = (await pedirImagem(sb)).headers.get('etag')!;
    await por('gestorGb', gb, 'visualizacao', form('nova.jpg', 'image/jpeg', JPG));
    const r = await pedirImagem(sb, '', { 'If-None-Match': antigo });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/jpeg');
  });

  it('o endereço com `&v=` (muda a cada troca) vai com cache de um dia e imutável; sem ele, uma hora', async () => {
    await por('gestorGb', gb, 'visualizacao', form('foto.png', 'image/png', PNG));
    expect((await pedirImagem(sb, '&v=2027-03-10T15:00:00.000Z')).headers.get('cache-control')).toBe('private, max-age=86400, immutable');
    expect((await pedirImagem(sb)).headers.get('cache-control')).toBe('private, max-age=3600');
  });

  it('sem sessão a imagem continua recusada, mesmo com o ETag', async () => {
    await por('gestorGb', gb, 'visualizacao', form('foto.png', 'image/png', PNG));
    const etag = (await pedirImagem(sb)).headers.get('etag')!;
    const r = await api.app.request(`${URL_BASE}/api/modulos/visualizacao/imagem?unidade=${sb}`, { headers: { Origin: URL_BASE, 'If-None-Match': etag } });
    expect(r.status).toBe(401);
  });
});


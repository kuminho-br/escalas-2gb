import type { ListaDePublicacoes, PublicacaoAberta } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarApp } from '../src/app.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa, type Quem } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 9.4.4: o "hoje" do sistema fica em dezembro de 2026, antes do relógio deste arquivo (o `relogio` abaixo, de 2027), como era quando foi escrito: com o dia de verdade depois dele, as contas criadas "hoje" passavam a valer depois do relógio do teste (403 sem nível de acesso)
fixarHoje('2026-12-15');

// 6.102.5, Tarefa 3: a capa e o anexo por arquivo, pelo depósito. Cenário fictício (D7): o auxiliar da 1ª SB publica; o relógio é injetado, em 2027.
let api: ApiDeTeste;
let relogio = new Date('2027-03-10T15:00:00Z');
let fora: Pessoa;
let sb: string;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 1, 2, 3]);
const PDF = new Uint8Array(Buffer.from('%PDF-1.4 ficticio'));
const form = (nome: string, tipo: string, bytes: Uint8Array) => {
  const f = new FormData();
  f.append('arquivo', new File([bytes as BlobPart], nome, { type: tipo }));
  return f;
};
const enviar = (id: string, onde: 'capa' | 'anexo', f: FormData, quem: Quem = 'escalante') => api.pedir(quem, 'POST', `/api/publicacoes/${id}/${onde}`, f);
const baixar = (id: string, onde: 'capa' | 'anexo', quem: Quem = 'semPapel') => api.pedir(quem, 'GET', `/api/publicacoes/${id}/${onde}`);
const publicada = async () => {
  const r = await api.pedir('escalante', 'POST', '/api/publicacoes', { unidadeId: sb, titulo: 'Ordem', resumo: 'r', texto: 't', anexoLink: null });
  expect(r.status).toBe(201);
  return (await r.json()) as { id: string; endereco: string };
};
const aberta = async (endereco: string) => (await (await api.pedir('semPapel', 'GET', `/api/publicacoes/${endereco}`)).json()) as Extract<PublicacaoAberta, { retirada: false }>;
const arquivos = async () => (await api.banco.query<{ n: number }>('select count(*)::int as n from arquivo')).rows[0]!.n;
const arquivoDe = async (id: string, coluna: 'capa_id' | 'anexo_arquivo_id') => (await api.banco.query<Record<string, string>>(`select ${coluna} as a from publicacao where id = $1`, [id])).rows[0]!.a!;
const erro = async (r: Response, status: number, frase: string) => {
  expect(r.status, await r.clone().text()).toBe(status);
  expect(((await r.json()) as { erro: string }).erro).toBe(frase);
};

beforeAll(async () => {
  api = await montarApi(({ banco, auth }) => criarApp({ banco, auth, limiteDeBuscas: Infinity, agora: () => relogio }));
  sb = api.ids.secao;
  for (const quem of ['escalante', 'semPapel'] as const) {
    const militar = (await api.banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1', [api.usuarios[quem]])).rows[0]!.militar_id;
    await api.banco.query('delete from rastreio where militar_id = $1', [militar]);
    await inserir(api.banco, 'rastreio', { militar_id: militar, unidade_id: sb, jornada: 'adm', desde: '2020-01-01' });
  }
  const outra = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: '8ª Seção', mae_id: api.ids.gb, desde: '2020-01-01' });
  fora = await entrarComo(api, { matricula: '100830-1', nome: 'FORAPUB' });
  await api.banco.query('delete from rastreio where militar_id = $1', [fora.militarId]);
  await inserir(api.banco, 'rastreio', { militar_id: fora.militarId, unidade_id: outra, jornada: 'adm', desde: '2020-01-01' });
}, 120000);
afterAll(async () => {
  await api.fechar();
});
beforeEach(async () => {
  relogio = new Date('2027-03-10T15:00:00Z');
  await api.banco.exec('delete from publicacao_leitura; delete from publicacao; delete from arquivo');
});

describe('a capa e o anexo por arquivo (6.102.5)', () => {
  it('enviar e baixar o anexo', async () => {
    const p = await publicada();
    const r = await enviar(p.id, 'anexo', form('ordem de março.pdf', 'application/pdf', PDF));
    expect(r.status, await r.clone().text()).toBe(204);
    const vista = await aberta(p.endereco);
    expect(vista.anexo).toEqual({ tipo: 'arquivo', nome: 'ordem de março.pdf', mime: 'application/pdf', tamanho: PDF.length });
    // o envio logo depois de publicar ainda é a publicação: não marca "atualizada em"
    expect(vista.atualizadaEm).toBeNull();
    expect(((await (await api.pedir('semPapel', 'GET', '/api/publicacoes')).json()) as ListaDePublicacoes).publicacoes[0]!.anexo).toBe('documento');
    const b = await baixar(p.id, 'anexo');
    expect(b.status).toBe(200);
    expect(b.headers.get('content-type')).toBe('application/pdf');
    expect(b.headers.get('content-disposition')).toContain('attachment; filename="ordem de mar_o.pdf"');
    expect(b.headers.get('content-disposition')).toContain("filename*=UTF-8''ordem%20de%20mar%C3%A7o.pdf");
    expect(b.headers.get('cache-control')).toBe('private, no-cache');
    expect(b.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await b.arrayBuffer())).toEqual(PDF);
  });

  it('a capa aceita PNG e JPG, e aparece na própria página', async () => {
    const p = await publicada();
    expect((await enviar(p.id, 'capa', form('capa.png', 'image/png', PNG))).status).toBe(204);
    expect((await aberta(p.endereco)).temCapa).toBe(true);
    const b = await baixar(p.id, 'capa');
    expect(b.headers.get('content-type')).toBe('image/png');
    expect(b.headers.get('content-disposition')).toMatch(/^inline/);
    expect(b.headers.get('cache-control')).toBe('private, no-cache');
    expect(b.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await enviar(p.id, 'capa', form('capa.jpg', 'image/jpeg', JPG))).status).toBe(204);
    expect((await baixar(p.id, 'capa')).headers.get('content-type')).toBe('image/jpeg');
    expect(await arquivos()).toBe(1);
  });

  it('a capa e o anexo vão com ETag e revalidam sempre; com o ETag igual, 304 sem ler o conteúdo, e a retirada vale na hora (6.213)', async () => {
    const p = await publicada();
    expect((await enviar(p.id, 'capa', form('capa.png', 'image/png', PNG))).status).toBe(204);
    const primeira = await baixar(p.id, 'capa');
    const etag = primeira.headers.get('etag')!;
    expect(etag).toBeTruthy();
    expect(primeira.headers.get('cache-control')).toBe('private, no-cache');
    const espiao = vi.spyOn(api.banco, 'query');
    const segunda = await api.pedir('semPapel', 'GET', `/api/publicacoes/${p.id}/capa`, undefined, { 'If-None-Match': etag });
    expect(segunda.status).toBe(304);
    expect(espiao.mock.calls.filter(([sql]) => /conteudo/.test(String(sql)))).toEqual([]);
    espiao.mockRestore();
    // retirada a publicação, o ETag velho não vale: 404, como sem ele
    await api.banco.query('update publicacao set retirada_em = now() where id = $1', [p.id]);
    expect((await api.pedir('semPapel', 'GET', `/api/publicacoes/${p.id}/capa`, undefined, { 'If-None-Match': etag })).status).toBe(404);
  });

  it('a capa recusa PDF', async () => {
    const p = await publicada();
    for (const f of [form('ordem.pdf', 'application/pdf', PDF), form('foto.png', 'image/png', PDF), form('foto.gif', 'image/gif', PNG), form('foto.jpg', 'image/jpeg', PNG)]) {
      await erro(await enviar(p.id, 'capa', f), 400, 'A capa precisa ser PNG ou JPG.');
    }
    expect(await arquivos()).toBe(0);
  });

  it('arquivo acima de 4 MB é 400; o de 2 MB passa', async () => {
    const p = await publicada();
    const grande = new Uint8Array(4 * 1024 * 1024 + 1).fill(1);
    await erro(await enviar(p.id, 'anexo', form('grande.pdf', 'application/pdf', grande)), 400, 'O arquivo passa de 4 MB.');
    const medio = new Uint8Array(2 * 1024 * 1024).fill(1);
    expect((await enviar(p.id, 'anexo', form('medio.pdf', 'application/pdf', medio))).status).toBe(204);
    expect((await enviar(p.id, 'anexo', form('programa.exe', 'application/octet-stream', PDF))).status).toBe(400);
    expect((await api.pedir('escalante', 'POST', `/api/publicacoes/${p.id}/anexo`, new FormData())).status).toBe(400);
    expect(await arquivos()).toBe(1);
  });

  it('trocar o anexo apaga o antigo', async () => {
    const p = await publicada();
    await enviar(p.id, 'anexo', form('um.pdf', 'application/pdf', PDF));
    const um = await arquivoDe(p.id, 'anexo_arquivo_id');
    relogio = new Date('2027-03-12T15:00:00Z');
    expect((await enviar(p.id, 'anexo', form('dois.pdf', 'application/pdf', PDF))).status).toBe(204);
    expect((await api.banco.query('select 1 from arquivo where id = $1', [um])).rows).toHaveLength(0);
    expect(await arquivos()).toBe(1);
    expect(await aberta(p.endereco)).toMatchObject({ anexo: { nome: 'dois.pdf' }, atualizadaEm: '2027-03-12T15:00:00.000Z' });
    // por link: o arquivo sai
    expect((await api.pedir('escalante', 'PATCH', `/api/publicacoes/${p.id}`, { anexoLink: { nome: 'Portal', link: 'https://exemplo.test' } })).status).toBe(204);
    expect(await arquivos()).toBe(0);
    expect((await aberta(p.endereco)).anexo).toMatchObject({ tipo: 'link' });
    await enviar(p.id, 'capa', form('capa.png', 'image/png', PNG));
    await enviar(p.id, 'anexo', form('tres.pdf', 'application/pdf', PDF));
    expect((await api.pedir('escalante', 'PATCH', `/api/publicacoes/${p.id}`, { tirarCapa: true, tirarAnexo: true })).status).toBe(204);
    expect(await arquivos()).toBe(0);
    expect(await aberta(p.endereco)).toMatchObject({ temCapa: false, anexo: null });
    expect((await baixar(p.id, 'capa')).status).toBe(404);
  });

  it('quem não vê a publicação não baixa, inclusive por /api/arquivos', async () => {
    const p = await publicada();
    await enviar(p.id, 'capa', form('capa.png', 'image/png', PNG));
    await enviar(p.id, 'anexo', form('ordem.pdf', 'application/pdf', PDF));
    for (const onde of ['capa', 'anexo'] as const) expect((await fora.pedir('GET', `/api/publicacoes/${p.id}/${onde}`)).status).toBe(404);
    for (const coluna of ['capa_id', 'anexo_arquivo_id'] as const) {
      const arquivo = await arquivoDe(p.id, coluna);
      for (const quem of ['admin', 'escalante', 'semPapel'] as const) await erro(await api.pedir(quem, 'GET', `/api/arquivos/${arquivo}`), 404, 'Arquivo não encontrado.');
    }
    // alterar os arquivos pede o mesmo poder do resto
    await erro(await enviar(p.id, 'anexo', form('x.pdf', 'application/pdf', PDF), 'semPapel'), 403, 'Você não tem nível de acesso nesta unidade.');
    await erro(await enviar('nao-e-id', 'capa', form('x.png', 'image/png', PNG)), 404, 'Publicação não encontrada.');
  });

  it('retirada não entrega conteúdo nem arquivo', async () => {
    const p = await publicada();
    await enviar(p.id, 'capa', form('capa.png', 'image/png', PNG));
    await enviar(p.id, 'anexo', form('ordem.pdf', 'application/pdf', PDF));
    const arquivo = await arquivoDe(p.id, 'anexo_arquivo_id');
    expect((await api.pedir('escalante', 'POST', `/api/publicacoes/${p.id}/retirar`)).status).toBe(204);
    for (const quem of ['semPapel', 'escalante', 'admin'] as const) for (const onde of ['capa', 'anexo'] as const) expect((await baixar(p.id, onde, quem)).status, `${quem} ${onde}`).toBe(404);
    expect((await api.pedir('semPapel', 'GET', `/api/arquivos/${arquivo}`)).status).toBe(404);
    await erro(await enviar(p.id, 'anexo', form('x.pdf', 'application/pdf', PDF)), 404, 'Publicação não encontrada.');
  });

  it('o arquivo apagado do depósito deixa a publicação, com "arquivo apagado"', async () => {
    const p = await publicada();
    await enviar(p.id, 'anexo', form('ordem.pdf', 'application/pdf', PDF));
    await api.banco.query('delete from arquivo');
    expect((await aberta(p.endereco)).anexo).toEqual({ tipo: 'apagado', nome: 'ordem.pdf' });
    expect((await baixar(p.id, 'anexo')).status).toBe(404);
  });
});

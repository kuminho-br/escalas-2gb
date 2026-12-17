import type { AchadoNoAcervo, ConteudoDaPasta, Instrucao } from 'contratos';
import { MSG_LINK, MSG_MATERIAL_DE_CIMA, MSG_MATERIAL_EM_USO, MSG_PASTA_CHEIA, MSG_PASTA_DE_CIMA } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.245.1: o acervo das Instruções. Árvore fictícia: CBMPE › 2º GB › 1ª SB e 2ª SB (a 2ª SB é "outro ramo" para a 1ª SB); a SICT é uma seção do 2º GB com a competência Instrução sobre o 2º GB.
// Dados fictícios (D7).
let api: ApiDeTeste;
let sb2: string;
let sict: string;
let esc2: Pessoa;
let comum1: Pessoa;
let sictPessoa: Pessoa;
const erro = async (r: Response) => ((await r.json()) as { erro: string; campos?: Record<string, string> });
const criar = async (quem: string, caminho: string, corpo: unknown) => {
  const r = await (quem === 'esc2' ? esc2 : quem === 'sict' ? sictPessoa : quem === 'comum1' ? comum1 : { pedir: (m: string, c: string, b?: unknown) => api.pedir(quem as 'admin', m as 'POST', c, b) }).pedir('POST', caminho, corpo);
  expect(r.status, `${caminho} ${await r.clone().text()}`).toBe(201);
  return ((await r.json()) as { id: string }).id;
};
const como = (quem: string) => (quem === 'esc2' ? esc2 : quem === 'sict' ? sictPessoa : quem === 'comum1' ? comum1 : { pedir: (m: string, c: string, b?: unknown) => api.pedir(quem as 'admin', m as 'GET', c, b) });
const pasta = (quem: string, unidade: string, nome: string, pastaPaiId: string | null = null) => criar(quem, `/api/unidades/${unidade}/acervo/pastas`, { nome, pastaPaiId });
const material = (quem: string, unidade: string, pastaId: string, titulo: string, extra: object = {}) =>
  criar(quem, `/api/unidades/${unidade}/acervo/materiais`, { pastaId, titulo, link: `https://exemplo.test/${encodeURIComponent(titulo)}`, tags: [], ...extra });
const ler = async (quem: string, unidade: string, pastaId?: string): Promise<{ status: number; corpo: ConteudoDaPasta }> => {
  const r = await como(quem).pedir('GET', `/api/unidades/${unidade}/acervo${pastaId ? `?pasta=${pastaId}` : ''}`);
  return { status: r.status, corpo: (await r.json()) as ConteudoDaPasta };
};
const busca = async (quem: string, unidade: string, consulta: string): Promise<AchadoNoAcervo[]> => (await (await como(quem).pedir('GET', `/api/unidades/${unidade}/acervo/busca?${consulta}`)).json()) as AchadoNoAcervo[];
const nomes = (c: ConteudoDaPasta) => c.pastas.map((p) => p.nome);

beforeAll(async () => {
  api = await montarApi();
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  sict = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: 'SICT Q', nome: 'Seção de Instrução do quiz', mae_id: api.ids.gb, desde: '2020-01-01' });
  await inserir(api.banco, 'competencia', { unidade_id: sict, assunto: 'instrucao', alcance_unidade_id: api.ids.gb, desde: '2020-01-01' });
  esc2 = await entrarComo(api, { matricula: '109001-1', nome: 'DUARTE', nivel: { papel: 'escalante', unidadeId: sb2 } });
  sictPessoa = await entrarComo(api, { matricula: '109002-2', nome: 'SANTOS', nivel: { papel: 'escalante', unidadeId: sict } });
  comum1 = await entrarComo(api, { matricula: '109003-3', nome: 'BARROS' });
  await inserir(api.banco, 'rastreio', { militar_id: comum1.militarId, unidade_id: api.ids.secao, jornada: 'adm', desde: '2026-01-01' });
});
afterAll(async () => {
  await api.fechar();
});

describe('a pasta de cima com coisas de baixo (Review Focus)', () => {
  let doutrina: string;
  let subpasta: string;
  let aula: string;
  beforeAll(async () => {
    doutrina = await pasta('gestorGb', api.ids.gb, 'Doutrina');
    subpasta = await pasta('escalante', api.ids.secao, 'Treino da 1ª SB', doutrina);
    aula = await material('escalante', api.ids.secao, subpasta, 'Aula da 1ª SB');
  });

  it('quem lê como a 1ª SB vê a pasta do 2º GB, a subpasta e o material', async () => {
    const raiz = await ler('escalante', api.ids.secao);
    expect(nomes(raiz.corpo)).toContain('Doutrina');
    const dentro = await ler('escalante', api.ids.secao, doutrina);
    expect(nomes(dentro.corpo)).toEqual(['Treino da 1ª SB']);
    expect(dentro.corpo.caminho.map((p) => p.nome)).toEqual(['Doutrina']);
    const treino = await ler('escalante', api.ids.secao, subpasta);
    expect(treino.corpo.materiais.map((m) => m.titulo)).toEqual(['Aula da 1ª SB']);
    expect(treino.corpo.caminho.map((p) => p.nome)).toEqual(['Doutrina', 'Treino da 1ª SB']);
    expect(treino.corpo.materiais[0]).toMatchObject({ deBaixo: false, quemCriou: { unidade: '1ª SB' } });
  });

  it('quem lê como a 2ª SB vê a pasta do 2º GB, mas não a subpasta nem o material da 1ª SB', async () => {
    expect(nomes((await ler('esc2', sb2)).corpo)).toContain('Doutrina');
    expect(nomes((await ler('esc2', sb2, doutrina)).corpo)).toEqual([]);
    expect((await ler('esc2', sb2, subpasta)).status).toBe(404);
    expect(await busca('esc2', sb2, 'q=aula')).toEqual([]);
  });

  it('quem monta no 2º GB vê a subpasta e o material marcados "de baixo"', async () => {
    const dentro = await ler('gestorGb', api.ids.gb, doutrina);
    expect(dentro.corpo.pastas).toMatchObject([{ nome: 'Treino da 1ª SB', deBaixo: true, dona: '1ª SB', quemCriou: { unidade: '1ª SB' } }]);
    expect((await ler('gestorGb', api.ids.gb, subpasta)).corpo.materiais).toMatchObject([{ titulo: 'Aula da 1ª SB', deBaixo: true }]);
    // a do 2º GB, na raiz do 2º GB, não é "de baixo"
    expect((await ler('gestorGb', api.ids.gb)).corpo.pastas.find((p) => p.nome === 'Doutrina')).toMatchObject({ deBaixo: false, podeMudar: true });
    // a busca de quem monta traz o de baixo marcado (a instrução não o aceita), e o baralho da 1ª SB não é para mexer de quem só lê como a 2ª SB
    expect((await busca('gestorGb', api.ids.gb, 'q=aula')).map((a) => [a.nome, a.deBaixo])).toEqual([['Aula da 1ª SB', true]]);
    expect((await busca('escalante', api.ids.secao, 'q=aula')).map((a) => a.deBaixo)).toEqual([false]);
    const baralhoDoGb = await criar('gestorGb', '/api/quiz/baralhos', { pastaId: doutrina, nome: 'Baralho do GB', unidadeId: api.ids.gb });
    expect((await ler('escalante', api.ids.secao, doutrina)).corpo.baralhos).toMatchObject([{ id: baralhoDoGb, podeMudar: false }]);
    expect((await ler('gestorGb', api.ids.gb, doutrina)).corpo.baralhos).toMatchObject([{ id: baralhoDoGb, podeMudar: true }]);
  });

  it('ninguém altera nem apaga o que tem dona acima da unidade em que monta (403, com a frase)', async () => {
    const p = await api.pedir('escalante', 'PATCH', `/api/acervo/pastas/${doutrina}`, { nome: 'Outro nome' });
    expect([p.status, (await erro(p)).erro]).toEqual([403, MSG_PASTA_DE_CIMA]);
    expect((await api.pedir('escalante', 'DELETE', `/api/acervo/pastas/${doutrina}`)).status).toBe(403);
    // um material de cima: o da 1ª SB dentro da pasta do 2º GB é da 1ª SB, mas o do 2º GB não é dela
    const doGb = await material('gestorGb', api.ids.gb, doutrina, 'Manual do GB');
    const m = await api.pedir('escalante', 'PATCH', `/api/acervo/materiais/${doGb}`, { titulo: 'x' });
    expect([m.status, (await erro(m)).erro]).toEqual([403, MSG_MATERIAL_DE_CIMA]);
    expect((await api.pedir('escalante', 'DELETE', `/api/acervo/materiais/${doGb}`)).status).toBe(403);
    // a 1ª SB muda o que é dela; e o gestor do 2º GB, que monta acima dela, também
    expect((await api.pedir('escalante', 'PATCH', `/api/acervo/materiais/${aula}`, { titulo: 'Aula da 1ª SB (nova)' })).status).toBe(204);
    expect((await api.pedir('gestorGb', 'PATCH', `/api/acervo/pastas/${subpasta}`, { nome: 'Treino da 1ª SB' })).status).toBe(204);
  });

  it('apagar a pasta com filhos é recusado (409) e nada some em cascata', async () => {
    const r = await api.pedir('gestorGb', 'DELETE', `/api/acervo/pastas/${doutrina}`);
    expect([r.status, (await erro(r)).erro]).toEqual([409, MSG_PASTA_CHEIA]);
    const cheia = await api.pedir('escalante', 'DELETE', `/api/acervo/pastas/${subpasta}`);
    expect([cheia.status, (await erro(cheia)).erro]).toEqual([409, MSG_PASTA_CHEIA]);
    expect((await ler('escalante', api.ids.secao, subpasta)).corpo.materiais).toHaveLength(1);
    // vazia, apaga
    const vazia = await pasta('escalante', api.ids.secao, 'Vazia', doutrina);
    expect((await api.pedir('escalante', 'DELETE', `/api/acervo/pastas/${vazia}`)).status).toBe(204);
  });
});

describe('outro ramo nunca entra', () => {
  it('nada da 2ª SB aparece para a 1ª SB, nem pela busca nem pelo id direto (404, e não 403)', async () => {
    const dela = await pasta('esc2', sb2, 'Só da 2ª SB');
    const doc = await material('esc2', sb2, dela, 'Procedimento exclusivo da segunda');
    expect(nomes((await ler('escalante', api.ids.secao)).corpo)).not.toContain('Só da 2ª SB');
    expect((await ler('escalante', api.ids.secao, dela)).status).toBe(404);
    expect(await busca('escalante', api.ids.secao, 'q=exclusivo')).toEqual([]);
    expect(await busca('escalante', api.ids.secao, 'q=segunda')).toEqual([]);
    // o dono acha: e a 1ª SB não lê como a 2ª SB (403)
    expect((await busca('esc2', sb2, 'q=exclusivo')).map((a) => a.id)).toEqual([doc]);
    expect((await api.pedir('escalante', 'GET', `/api/unidades/${sb2}/acervo`)).status).toBe(403);
    // não cria dentro da pasta dela
    expect((await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/acervo/pastas`, { nome: 'Invasora', pastaPaiId: dela })).status).toBe(404);
  });
});

describe('quem lê e quem monta', () => {
  it('a raiz da 1ª SB tem as pastas raiz do CBMPE, do 2º GB e da 1ª SB, em ordem alfabética', async () => {
    await pasta('admin', api.ids.raiz, 'Zebra do CBMPE');
    await pasta('gestorGb', api.ids.gb, 'Ética do 2º GB');
    await pasta('escalante', api.ids.secao, 'Água da 1ª SB');
    const raiz = (await ler('escalante', api.ids.secao)).corpo;
    expect(raiz.pasta).toBeNull();
    expect(nomes(raiz)).toEqual(expect.arrayContaining(['Zebra do CBMPE', 'Ética do 2º GB', 'Água da 1ª SB']));
    const ordem = nomes(raiz);
    expect(ordem.indexOf('Água da 1ª SB')).toBeLessThan(ordem.indexOf('Ética do 2º GB'));
    expect(ordem.indexOf('Ética do 2º GB')).toBeLessThan(ordem.indexOf('Zebra do CBMPE'));
    expect(raiz.podeMontar).toBe(true);
    // a 2ª SB não vê a da 1ª SB
    expect(nomes((await ler('esc2', sb2)).corpo)).not.toContain('Água da 1ª SB');
  });

  it('o militar comum da 1ª SB lê e não monta (403 nos POST)', async () => {
    const raiz = await ler('comum1', api.ids.secao);
    expect([raiz.status, raiz.corpo.podeMontar]).toEqual([200, false]);
    expect(raiz.corpo.pastas.every((p) => !p.podeMudar)).toBe(true);
    const nova = await comum1.pedir('POST', `/api/unidades/${api.ids.secao}/acervo/pastas`, { nome: 'X', pastaPaiId: null });
    expect([nova.status, (await erro(nova)).erro]).toEqual([403, 'Você não monta o acervo desta unidade.']);
    const alguma = raiz.corpo.pastas[0]!.id;
    expect((await comum1.pedir('POST', `/api/unidades/${api.ids.secao}/acervo/materiais`, { pastaId: alguma, titulo: 'x', link: 'https://exemplo.test', tags: [] })).status).toBe(403);
    // e não lê como outra unidade
    expect((await comum1.pedir('GET', `/api/unidades/${sb2}/acervo`)).status).toBe(403);
  });

  it('a SICT, com a competência Instrução sobre o 2º GB, monta no 2º GB', async () => {
    const id = await pasta('sict', api.ids.gb, 'Criada pela SICT');
    expect((await ler('gestorGb', api.ids.gb)).corpo.pastas.find((p) => p.id === id)).toMatchObject({ dona: '2º GB' });
    // a 2ª SB não tem essa competência
    expect((await esc2.pedir('POST', `/api/unidades/${api.ids.gb}/acervo/pastas`, { nome: 'Y', pastaPaiId: null })).status).toBe(403);
  });
});

describe('o material', () => {
  let p: string;
  beforeAll(async () => {
    p = await pasta('escalante', api.ids.secao, 'Primeiros socorros');
  });

  it('link sem http e tag fora da lista são recusados (400, com a frase do link)', async () => {
    const ruim = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/acervo/materiais`, { pastaId: p, titulo: 'x', link: 'ftp://exemplo.test/a', tags: [] });
    expect([ruim.status, (await erro(ruim)).campos?.link]).toEqual([400, MSG_LINK]);
    expect((await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/acervo/materiais`, { pastaId: p, titulo: 'x', link: 'javascript:alert(1)', tags: [] })).status).toBe(400);
    expect((await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/acervo/materiais`, { pastaId: p, titulo: 'x', link: 'https://exemplo.test', tags: ['outra'] })).status).toBe(400);
    const bom = await material('escalante', api.ids.secao, p, 'Com tags', { tags: ['operacionalidade', 'militarismo', 'militarismo'], descricao: 'Uma frase.' });
    expect((await ler('escalante', api.ids.secao, p)).corpo.materiais.find((m) => m.id === bom)).toMatchObject({ tags: ['operacionalidade', 'militarismo'], descricao: 'Uma frase.', quemCriou: { unidade: '1ª SB' } });
    expect((await api.pedir('escalante', 'DELETE', `/api/acervo/materiais/${bom}`)).status).toBe(204);
  });

  it('reordenar materiais muda a ordem', async () => {
    const q = await pasta('escalante', api.ids.secao, 'Ordem');
    const a = await material('escalante', api.ids.secao, q, 'Primeiro');
    const b = await material('escalante', api.ids.secao, q, 'Segundo');
    const c = await material('escalante', api.ids.secao, q, 'Terceiro');
    expect((await ler('escalante', api.ids.secao, q)).corpo.materiais.map((m) => m.id)).toEqual([a, b, c]);
    expect((await api.pedir('escalante', 'PUT', `/api/acervo/pastas/${q}/ordem`, { ids: [c, a, b] })).status).toBe(204);
    expect((await ler('escalante', api.ids.secao, q)).corpo.materiais.map((m) => m.id)).toEqual([c, a, b]);
    expect((await api.pedir('escalante', 'PUT', `/api/acervo/pastas/${q}/ordem`, { ids: ['00000000-0000-4000-8000-000000000000'] })).status).toBe(409);
  });

  it('a busca acha pelo nome sem acento e sem caixa, e filtra por tag; a busca curta pede mais letras', async () => {
    const q = await pasta('escalante', api.ids.secao, 'Ressuscitação');
    const reanimar = await material('escalante', api.ids.secao, q, 'Reanimação cardíaca', { tags: ['operacionalidade'] });
    await material('escalante', api.ids.secao, q, 'Reanimação do protocolo', { tags: ['administrativo'] });
    expect((await busca('escalante', api.ids.secao, 'q=REANIMACAO')).map((a) => a.nome).sort()).toEqual(['Reanimação cardíaca', 'Reanimação do protocolo']);
    expect(await busca('escalante', api.ids.secao, 'q=reanimacao&tag=operacionalidade')).toEqual([{ tipo: 'material', id: reanimar, nome: 'Reanimação cardíaca', pastaId: q, caminho: 'Ressuscitação', deBaixo: false }]);
    expect((await busca('escalante', api.ids.secao, 'q=ressuscitacao')).map((a) => [a.tipo, a.nome])).toContainEqual(['pasta', 'Ressuscitação']);
    expect((await busca('escalante', api.ids.secao, 'tag=administrativo')).map((a) => a.nome)).toContain('Reanimação do protocolo');
    const curta = await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/acervo/busca?q=r`);
    expect([curta.status, (await erro(curta)).erro]).toEqual([400, 'Digite pelo menos 2 letras.']);
    expect((await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/acervo/busca?q=ab&tag=inventada`)).status).toBe(400);
  });
});

describe('a instrução aponta para o material do acervo', () => {
  const hoje = hojeRecife();
  const instrucao = async () => {
    const r = await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.secao}/instrucoes`, { titulo: 'Salvamento aquático', objetivo: 'Objetivo.', inicio: somarDias(hoje, -1), fim: somarDias(hoje, 5), quemMinistra: 'O adjunto de dia' });
    expect(r.status).toBe(201);
    return ((await r.json()) as Instrucao).id;
  };

  const daSecao = async (id: string) => ((await (await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.secao}/instrucoes`)).json()) as Instrucao[]).find((x) => x.id === id)!;

  it('apagar um material usado numa instrução: a instrução mostra "material apagado", com o título que tinha', async () => {
    const p = await pasta('escalante', api.ids.secao, 'Para instrução');
    const m = await material('escalante', api.ids.secao, p, 'Vídeo de apoio');
    const i = await instrucao();
    const post = await api.pedir('gestorGb', 'POST', `/api/instrucoes/${i}/materiais`, { acervoMaterialId: m });
    expect(post.status).toBe(201);
    expect(((await post.json()) as Instrucao).materiais).toMatchObject([{ titulo: 'Vídeo de apoio', link: 'https://exemplo.test/V%C3%ADdeo%20de%20apoio', acervoMaterialId: m, materialApagado: false }]);
    // mudar o título no acervo muda na instrução
    expect((await api.pedir('escalante', 'PATCH', `/api/acervo/materiais/${m}`, { titulo: 'Vídeo novo' })).status).toBe(204);
    expect((await daSecao(i)).materiais[0]!.titulo).toBe('Vídeo novo');
    // 6.245.3: usado numa instrução em andamento, o apagar pede a confirmação (409, com as instruções); com ?confirmar=1 apaga
    // a tela pergunta o uso antes de confirmar (uma confirmação só): a mesma lista do 409
    const uso = await api.pedir('escalante', 'GET', `/api/acervo/materiais/${m}/uso`);
    expect(uso.status).toBe(200);
    expect(await uso.json()).toEqual([{ id: i, titulo: 'Salvamento aquático', inicio: somarDias(hoje, -1), fim: somarDias(hoje, 5), unidade: '1ª SB' }]);
    expect((await api.pedir('semPapel', 'GET', `/api/acervo/materiais/${m}/uso`)).status).toBe(403);
    const aviso = await api.pedir('escalante', 'DELETE', `/api/acervo/materiais/${m}`);
    expect(aviso.status).toBe(409);
    expect(await aviso.json()).toEqual({ erro: MSG_MATERIAL_EM_USO, instrucoes: [{ id: i, titulo: 'Salvamento aquático', inicio: somarDias(hoje, -1), fim: somarDias(hoje, 5), unidade: '1ª SB' }] });
    expect((await api.pedir('escalante', 'GET', `/api/unidades/${api.ids.secao}/acervo?pasta=${p}`)).status).toBe(200);
    expect((await api.pedir('escalante', 'DELETE', `/api/acervo/materiais/${m}?confirmar=1`)).status).toBe(204);
    const depois = await daSecao(i);
    expect(depois.materiais).toMatchObject([{ titulo: 'Vídeo novo', link: null, acervoMaterialId: null, materialApagado: true }]);
  });

  it('o material usado só em instrução que já acabou, ou em nenhuma, apaga direto; o das passadas e o das futuras mostram "material apagado"', async () => {
    const p = await pasta('escalante', api.ids.secao, 'Para o aviso');
    const antigo = await material('escalante', api.ids.secao, p, 'Só numa instrução que acabou');
    const livre = await material('escalante', api.ids.secao, p, 'Sem uso');
    const passada = await instrucao();
    await api.pedir('gestorGb', 'POST', `/api/instrucoes/${passada}/materiais`, { acervoMaterialId: antigo });
    await api.banco.query('update instrucao set inicio = $2, fim = $3 where id = $1', [passada, somarDias(hoje, -10), somarDias(hoje, -3)]);
    expect(await (await api.pedir('escalante', 'GET', `/api/acervo/materiais/${livre}/uso`)).json()).toEqual([]);
    expect(await (await api.pedir('escalante', 'GET', `/api/acervo/materiais/${antigo}/uso`)).json()).toEqual([]);
    expect((await api.pedir('escalante', 'DELETE', `/api/acervo/materiais/${livre}`)).status).toBe(204);
    expect((await api.pedir('escalante', 'DELETE', `/api/acervo/materiais/${antigo}`)).status).toBe(204);
    expect((await daSecao(passada)).materiais).toMatchObject([{ materialApagado: true }]);
    // numa futura: pede a confirmação e, confirmada, a futura também mostra "material apagado"
    const comFutura = await material('escalante', api.ids.secao, p, 'Para a semana que vem');
    const futura = await instrucao();
    await api.pedir('gestorGb', 'POST', `/api/instrucoes/${futura}/materiais`, { acervoMaterialId: comFutura });
    await api.banco.query('update instrucao set inicio = $2, fim = $3 where id = $1', [futura, somarDias(hoje, 7), somarDias(hoje, 9)]);
    expect((await api.pedir('escalante', 'DELETE', `/api/acervo/materiais/${comFutura}`)).status).toBe(409);
    expect((await api.pedir('escalante', 'DELETE', `/api/acervo/materiais/${comFutura}?confirmar=1`)).status).toBe(204);
    expect((await daSecao(futura)).materiais).toMatchObject([{ materialApagado: true }]);
  });

  it('a instrução só aceita material do acervo visível para a unidade dela (400 no material da 2ª SB e no que não existe)', async () => {
    const dela = await pasta('esc2', sb2, 'Pasta da 2ª SB');
    const alheio = await material('esc2', sb2, dela, 'Material alheio');
    const i = await instrucao();
    const r = await api.pedir('gestorGb', 'POST', `/api/instrucoes/${i}/materiais`, { acervoMaterialId: alheio });
    expect([r.status, (await erro(r)).erro]).toEqual([400, 'Material do acervo não encontrado.']);
    expect((await api.pedir('gestorGb', 'POST', `/api/instrucoes/${i}/materiais`, { acervoMaterialId: '00000000-0000-4000-8000-000000000000' })).status).toBe(400);
    // o do 2º GB (de cima da 1ª SB) vale
    const p = await pasta('gestorGb', api.ids.gb, 'Pasta do GB');
    const doGb = await material('gestorGb', api.ids.gb, p, 'Material do GB');
    expect((await api.pedir('gestorGb', 'POST', `/api/instrucoes/${i}/materiais`, { acervoMaterialId: doGb })).status).toBe(201);
    // o da 1ª SB numa instrução do 2º GB não vale (é de baixo)
    const pastaSecao = await pasta('escalante', api.ids.secao, 'Pasta da 1ª SB');
    const baixo = await material('escalante', api.ids.secao, pastaSecao, 'Material da 1ª SB');
    const criada = await api.pedir('gestorGb', 'POST', `/api/unidades/${api.ids.gb}/instrucoes`, { titulo: 'Do GB', objetivo: 'O.', inicio: hoje, fim: hoje, quemMinistra: 'O adjunto de dia' });
    expect(criada.status, await criada.clone().text()).toBe(201);
    const iGb = ((await criada.json()) as Instrucao).id;
    expect((await api.pedir('gestorGb', 'POST', `/api/instrucoes/${iGb}/materiais`, { acervoMaterialId: baixo })).status).toBe(400);
  });
});

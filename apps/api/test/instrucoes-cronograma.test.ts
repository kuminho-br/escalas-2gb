import type { Instrucao, MinhasInstrucoes } from 'contratos';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hojeRecife, somarDias } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa, type Quem } from './apoio-api.ts';

// 6.88, Task 2: o cronograma, o material e a leitura. Dados fictícios (D7): o 2º GB (gestorGb), a 1ª SB abaixo dele (escalante), SOLDADO lotado na 1ª SB, FORA lotado numa 8ª SB irmã.
let api: ApiDeTeste;
let soldado: Pessoa;
let fora: Pessoa;
let outra: string;
const hoje = hojeRecife();
const periodo = { inicio: somarDias(hoje, -1), fim: somarDias(hoje, 5) };
const corpo = (extra: object = {}) => ({ titulo: 'Salvamento aquático', objetivo: 'Reconhecer os sinais de afogamento.', ...periodo, quemMinistra: 'O adjunto de dia', ...extra });
const secao = () => `/api/unidades/${api.ids.secao}`;
const criar = (extra: object = {}, quem: Quem = 'gestorGb', unidade = api.ids.secao) => api.pedir(quem, 'POST', `/api/unidades/${unidade}/instrucoes`, corpo(extra));
const nova = async (extra: object = {}, unidade = api.ids.secao) => {
  const r = await criar(extra, 'gestorGb', unidade);
  expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
  return (await r.json()) as Instrucao;
};
const minhas = async (quem: Pessoa) => (await (await quem.pedir('GET', '/api/minhas-instrucoes')).json()) as MinhasInstrucoes;
const limpar = () => api.banco.exec('delete from instrucao_leitura; delete from instrucao');
const arquivoDe = (nome: string, tipo: string, bytes: number) => {
  const f = new FormData();
  f.append('titulo', 'Manual');
  f.append('arquivo', new File([new Uint8Array(bytes).fill(1)], nome, { type: tipo }));
  return f;
};
const lotar = (militarId: string, unidadeId: string) => inserir(api.banco, 'rastreio', { militar_id: militarId, unidade_id: unidadeId, jornada: 'adm', desde: '2026-10-01' });

beforeAll(async () => {
  api = await montarApi();
  outra = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: '8ª Seção de Bombeiros', mae_id: api.ids.gb, desde: '2026-11-01' });
  soldado = await entrarComo(api, { matricula: '100970-1', nome: 'SOLDADO' });
  fora = await entrarComo(api, { matricula: '100971-2', nome: 'FORA' });
  await lotar(soldado.militarId, api.ids.secao);
  await lotar(fora.militarId, outra);
});
afterAll(async () => {
  await api.fechar();
});

describe('o cronograma (6.88)', () => {
  it('o gestor cria, muda e apaga uma instrução; o escalante só lê', async () => {
    expect((await criar({}, 'escalante')).status).toBe(403);
    const i = await nova();
    expect(i).toMatchObject({ titulo: 'Salvamento aquático', unidade: { id: api.ids.secao, sigla: '1ª SB' }, quemMinistra: 'O adjunto de dia', materiais: [], avisos: [] });
    const lista = (await (await api.pedir('escalante', 'GET', `${secao()}/instrucoes`)).json()) as Instrucao[];
    expect(lista.map((x) => x.id)).toContain(i.id);
    expect((await api.pedir('escalante', 'PATCH', `/api/instrucoes/${i.id}`, { titulo: 'Outro' })).status).toBe(403);
    const m = await api.pedir('gestorGb', 'PATCH', `/api/instrucoes/${i.id}`, { titulo: 'Mangueiras e linhas de ataque', quemMinistra: '2º SGT RAMALHO' });
    expect(m.status).toBe(200);
    expect(await m.json()).toMatchObject({ titulo: 'Mangueiras e linhas de ataque', quemMinistra: '2º SGT RAMALHO' });
    // o período não termina antes de começar; o corpo vazio é recusado
    expect((await api.pedir('gestorGb', 'PATCH', `/api/instrucoes/${i.id}`, { fim: somarDias(periodo.inicio, -3) })).status).toBe(400);
    expect((await api.pedir('gestorGb', 'PATCH', `/api/instrucoes/${i.id}`, {})).status).toBe(400);
    expect((await api.pedir('escalante', 'DELETE', `/api/instrucoes/${i.id}`)).status).toBe(403);
    expect((await api.pedir('gestorGb', 'DELETE', `/api/instrucoes/${i.id}`)).status).toBe(200);
    expect((await (await api.pedir('escalante', 'GET', `${secao()}/instrucoes`)).json() as Instrucao[]).map((x) => x.id)).not.toContain(i.id);
    expect((await api.pedir('gestorGb', 'DELETE', `/api/instrucoes/${i.id}`)).status).toBe(404);
  });

  it('período cruzado salva com o aviso, e os dois lados mostram o aviso', async () => {
    await limpar();
    const a = await nova({ titulo: 'A', inicio: '2026-12-01', fim: '2026-12-06' });
    expect(a.avisos).toEqual([]);
    const b = await nova({ titulo: 'B', inicio: '2026-12-04', fim: '2026-12-10' });
    expect(b.avisos).toEqual(['O período cruza com outra instrução desta unidade.']);
    const lista = (await (await api.pedir('gestorGb', 'GET', `${secao()}/instrucoes?de=2026-12-01&ate=2026-12-31`)).json()) as Instrucao[];
    expect(lista.map((x) => [x.titulo, x.avisos.length])).toEqual([['A', 1], ['B', 1]]);
    // sem cruzar, sem aviso
    const c = await nova({ titulo: 'C', inicio: '2026-12-14', fim: '2026-12-20' });
    expect(c.avisos).toEqual([]);
  });

  // o material de arquivo saiu na 6.245.1 (só o do acervo entra); os que já existem seguem abrindo: aqui entram direto no banco
  const arquivoAntigo = async (instrucaoId: string, nome = 'manual.pdf', bytes = 2000) => {
    const arquivo = await inserir(api.banco, 'arquivo', { unidade_id: api.ids.secao, nome, tipo: 'application/pdf', tamanho: bytes, conteudo: new Uint8Array(bytes).fill(1) });
    const material = await inserir(api.banco, 'instrucao_material', { instrucao_id: instrucaoId, titulo: 'Manual', arquivo_id: arquivo });
    return { arquivo, material };
  };
  const doAcervo = async (titulo = 'Vídeo', link = 'https://exemplo.test/video') => {
    const pasta = await inserir(api.banco, 'acervo_pasta', { unidade_id: api.ids.gb, nome: 'Salvamento' });
    return inserir(api.banco, 'acervo_material', { pasta_id: pasta, unidade_id: api.ids.gb, titulo, link });
  };

  it('o material da instrução é o do acervo (título e link de lá); o antigo de arquivo segue abrindo; link solto e arquivo novo são recusados; baixar o arquivo de outra unidade é 403', async () => {
    await limpar();
    const i = await nova();
    const doGb = await doAcervo();
    const link = await api.pedir('gestorGb', 'POST', `/api/instrucoes/${i.id}/materiais`, { acervoMaterialId: doGb });
    expect(link.status, JSON.stringify(await link.clone().json())).toBe(201);
    const antigo = await arquivoAntigo(i.id);
    const com = ((await (await api.pedir('gestorGb', 'GET', `${secao()}/instrucoes`)).json()) as Instrucao[]).find((x) => x.id === i.id)!;
    expect(com.materiais.map((m) => [m.titulo, m.link, m.arquivo?.nome, m.acervoMaterialId, m.materialApagado])).toEqual([['Manual', null, 'manual.pdf', null, false], ['Vídeo', 'https://exemplo.test/video', undefined, doGb, false]]);
    // quem é da unidade baixa; quem é de outra unidade não
    const baixou = await soldado.pedir('GET', `/api/arquivos/${antigo.arquivo}`);
    expect(baixou.status).toBe(200);
    expect(baixou.headers.get('content-type')).toBe('application/pdf');
    expect(baixou.headers.get('content-disposition')).toContain('manual.pdf');
    expect((await baixou.arrayBuffer()).byteLength).toBe(2000);
    expect((await fora.pedir('GET', `/api/arquivos/${antigo.arquivo}`)).status).toBe(403);
    expect((await api.pedir('semPapel', 'GET', `/api/arquivos/${antigo.arquivo}`)).status).toBe(403);
    expect((await soldado.pedir('GET', '/api/arquivos/00000000-0000-4000-8000-000000000000')).status).toBe(404);
    // link solto e arquivo novo não entram mais
    expect((await api.pedir('gestorGb', 'POST', `/api/instrucoes/${i.id}/materiais`, { titulo: 'Vídeo', link: 'https://exemplo.test/video' })).status).toBe(400);
    expect((await api.pedir('gestorGb', 'POST', `/api/instrucoes/${i.id}/materiais`, arquivoDe('manual.pdf', 'application/pdf', 2000))).status).toBe(400);
    // escalante não monta o cronograma
    expect((await api.pedir('escalante', 'POST', `/api/instrucoes/${i.id}/materiais`, { acervoMaterialId: doGb })).status).toBe(403);
    // tirar o material tira também o arquivo dele; a instrução fica
    expect((await api.pedir('gestorGb', 'DELETE', `/api/materiais/${antigo.material}`)).status).toBe(200);
    expect((await api.pedir('gestorGb', 'DELETE', `/api/materiais/${antigo.material}`)).status).toBe(404);
    expect((await soldado.pedir('GET', `/api/arquivos/${antigo.arquivo}`)).status).toBe(404);
  });

  it('o arquivo do material vai com ETag e cache que revalida sempre; com o ETag igual, 304 sem ler o conteúdo, e só para quem tem acesso (6.213)', async () => {
    await limpar();
    const i = await nova();
    const antigo = await arquivoAntigo(i.id);
    const url = `/api/arquivos/${antigo.arquivo}`;
    const primeira = await soldado.pedir('GET', url);
    expect(primeira.status).toBe(200);
    expect(primeira.headers.get('cache-control')).toBe('private, no-cache');
    const etag = primeira.headers.get('etag')!;
    expect(etag).toBeTruthy();
    expect(etag).not.toContain(antigo.arquivo);
    const espiao = vi.spyOn(api.banco, 'query');
    const segunda = await soldado.pedir('GET', url, undefined, { 'If-None-Match': etag });
    expect(segunda.status).toBe(304);
    expect(await segunda.text()).toBe('');
    expect(segunda.headers.get('etag')).toBe(etag);
    expect(espiao.mock.calls.filter(([sql]) => /conteudo/.test(String(sql)))).toEqual([]);
    espiao.mockRestore();
    // quem não pode abrir o arquivo não ganha 304 com o ETag de outra pessoa
    expect((await fora.pedir('GET', url, undefined, { 'If-None-Match': etag })).status).toBe(403);
    // outro ETag: o arquivo vem inteiro
    expect((await soldado.pedir('GET', url, undefined, { 'If-None-Match': '"outro"' })).status).toBe(200);
  });

  it('o link solto não vale mais (nem o que não é http); o mesmo arquivo antigo em dois materiais só sai com o último', async () => {
    await limpar();
    const i = await nova();
    for (const ruim of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'ftp://exemplo.test/a', 'https://exemplo.test/ok']) {
      expect((await api.pedir('gestorGb', 'POST', `/api/instrucoes/${i.id}/materiais`, { titulo: 'Ruim', link: ruim })).status, ruim).toBe(400);
    }
    // dois materiais com o mesmo arquivo: tirar um não apaga o arquivo do outro
    const um = await arquivoAntigo(i.id, 'ok.pdf', 10);
    const dois = await inserir(api.banco, 'instrucao_material', { instrucao_id: i.id, titulo: 'Repetido', arquivo_id: um.arquivo });
    expect((await api.pedir('gestorGb', 'DELETE', `/api/materiais/${dois}`)).status).toBe(200);
    expect((await soldado.pedir('GET', `/api/arquivos/${um.arquivo}`)).status).toBe(200);
    expect((await soldado.pedir('GET', `/api/arquivos/${um.arquivo}`)).headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('o militar vê a instrução da lotação e, sem ela, a da unidade de cima', async () => {
    await limpar();
    // só o 2º GB tem instrução hoje: o soldado (lotado na 1ª SB) vê a de cima
    const doGb = await nova({ titulo: 'Do 2º GB' }, api.ids.gb);
    let m = await minhas(soldado);
    expect(m.vigentes.map((x) => x.titulo)).toEqual(['Do 2º GB']);
    // a 1ª SB passa a ter a dela: vale a da lotação, e a de cima some
    const daSb = await nova({ titulo: 'Da 1ª SB' });
    m = await minhas(soldado);
    expect(m.vigentes.map((x) => x.titulo)).toEqual(['Da 1ª SB']);
    expect(m.vigentes[0]).toMatchObject({ lidaPorMim: false });
    expect(m.naoLidas).toBe(1);
    // quem é de outra seção vê só a do 2º GB
    expect((await minhas(fora)).vigentes.map((x) => x.titulo)).toEqual(['Do 2º GB']);
    // as próximas: a que ainda vai começar
    await nova({ titulo: 'Semana que vem', inicio: somarDias(hoje, 7), fim: somarDias(hoje, 13) });
    expect((await minhas(soldado)).proximas.map((x) => x.titulo)).toEqual(['Semana que vem']);
    expect(doGb.id).not.toBe(daSb.id);
    // quem não tem lotação não vê nada
    expect(await (await api.pedir('semPapel', 'GET', '/api/minhas-instrucoes')).json()).toEqual({ vigentes: [], proximas: [], naoLidas: 0, registrarHoje: null, deServicoHoje: null });
  });

  it('Li o material e Desfazer', async () => {
    await limpar();
    const i = await nova();
    const li = await soldado.pedir('POST', `/api/instrucoes/${i.id}/leitura`);
    expect(li.status).toBe(200);
    expect((await minhas(soldado)).vigentes[0]).toMatchObject({ lidaPorMim: true });
    expect((await minhas(soldado)).naoLidas).toBe(0);
    const linha = (await api.banco.query<{ pelo_proprio: boolean }>('select pelo_proprio from instrucao_leitura where instrucao_id = $1 and militar_id = $2', [i.id, soldado.militarId])).rows[0]!;
    expect(linha.pelo_proprio).toBe(true);
    // marcar de novo não quebra e não duplica
    expect((await soldado.pedir('POST', `/api/instrucoes/${i.id}/leitura`)).status).toBe(200);
    expect((await soldado.pedir('DELETE', `/api/instrucoes/${i.id}/leitura`)).status).toBe(200);
    expect((await minhas(soldado)).vigentes[0]).toMatchObject({ lidaPorMim: false });
    // quem não é da unidade não marca a leitura da instrução dela
    expect((await fora.pedir('POST', `/api/instrucoes/${i.id}/leitura`)).status).toBe(403);
  });

  it('o gestor registra a leitura por outro militar, com pelo_proprio falso', async () => {
    await limpar();
    const i = await nova();
    expect((await api.pedir('escalante', 'POST', `/api/instrucoes/${i.id}/leituras`, { militarId: soldado.militarId })).status).toBe(403);
    expect((await api.pedir('gestorGb', 'POST', `/api/instrucoes/${i.id}/leituras`, { militarId: fora.militarId })).status).toBe(400);
    const r = await api.pedir('gestorGb', 'POST', `/api/instrucoes/${i.id}/leituras`, { militarId: soldado.militarId });
    expect(r.status).toBe(200);
    const linha = (await api.banco.query<{ pelo_proprio: boolean; registrada_por: string }>('select pelo_proprio, registrada_por from instrucao_leitura where instrucao_id = $1 and militar_id = $2', [i.id, soldado.militarId])).rows[0]!;
    expect(linha).toEqual({ pelo_proprio: false, registrada_por: api.usuarios.gestorGb });
    expect((await minhas(soldado)).vigentes[0]).toMatchObject({ lidaPorMim: true });
  });

  it('a função do adjunto é herdada da unidade de cima', async () => {
    const a = await inserir(api.banco, 'funcao', { unidade_id: api.ids.gb, nome: 'Adjunto de dia' });
    const b = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Adjunto da seção' });
    expect(await (await api.pedir('gestorGb', 'GET', `${secao()}/instrucoes/config`)).json()).toEqual({ funcaoAdjuntoId: null, propria: null, daUnidade: null });
    expect((await api.pedir('gestorGb', 'PUT', `/api/unidades/${api.ids.gb}/instrucoes/config`, { funcaoAdjuntoId: a })).status).toBe(200);
    expect(await (await api.pedir('gestorGb', 'GET', `${secao()}/instrucoes/config`)).json()).toEqual({ funcaoAdjuntoId: a, propria: null, daUnidade: { id: api.ids.gb, sigla: '2º GB' } });
    // a 1ª SB escolhe a dela: vale a própria
    expect((await api.pedir('gestorGb', 'PUT', `${secao()}/instrucoes/config`, { funcaoAdjuntoId: b })).status).toBe(200);
    expect(await (await api.pedir('gestorGb', 'GET', `${secao()}/instrucoes/config`)).json()).toEqual({ funcaoAdjuntoId: b, propria: b, daUnidade: { id: api.ids.secao, sigla: '1ª SB' } });
    // tirar a própria volta à de cima; função de outra unidade ou que não existe é recusada; escalante não muda
    expect((await api.pedir('gestorGb', 'PUT', `${secao()}/instrucoes/config`, { funcaoAdjuntoId: null })).status).toBe(200);
    expect((await (await api.pedir('gestorGb', 'GET', `${secao()}/instrucoes/config`)).json() as { funcaoAdjuntoId: string }).funcaoAdjuntoId).toBe(a);
    const deOutra = await inserir(api.banco, 'funcao', { unidade_id: outra, nome: 'Adjunto da 8ª' });
    expect((await api.pedir('gestorGb', 'PUT', `${secao()}/instrucoes/config`, { funcaoAdjuntoId: deOutra })).status).toBe(400);
    expect((await api.pedir('escalante', 'PUT', `${secao()}/instrucoes/config`, { funcaoAdjuntoId: a })).status).toBe(403);
    expect((await api.pedir('escalante', 'GET', `${secao()}/instrucoes/config`)).status).toBe(403);
  });
});

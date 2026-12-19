import type { MeuPedidoDaFicha, PedidoDaFicha, PedidoNaFila, SecaoEditavelNaUnidade } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';

// 6.116, Task 2: as seções que o militar edita, por unidade, descendo pela hierarquia (a mais próxima vale). Dados fictícios (D7); matrículas 1009xx-x.
let api: ApiDeTeste;
let sb2: string;
let dinter: string;
let doSb1: Pessoa;
let doSb2: Pessoa;
let seq = 0;
// 6.272: a seção Voluntariado entra na lista (liberada por padrão)
const TODAS = ['identificacao', 'contato', 'dados_pessoais', 'habilitacoes', 'voluntariado'];

async function militarEm(unidade: string): Promise<Pessoa> {
  seq++;
  const p = await entrarComo(api, { matricula: `1009${String(70 + seq).padStart(2, '0')}-${seq % 10}`, nome: `SECAO${seq}` });
  await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: unidade, jornada: 'adm', desde: '2026-01-01', situacao_id: (await api.banco.query<{ id: string }>("select id from situacao_militar where nome = 'Ativa'")).rows[0]!.id });
  return p;
}
const meu = async (p: Pessoa): Promise<MeuPedidoDaFicha> => (await p.pedir('GET', '/api/eu/ficha/pedido')).json();
const config = async (quem: 'gestorGb' | 'escalante' | 'semPapel', unidade: string) => api.pedir(quem, 'GET', `/api/unidades/${unidade}/secoes-editaveis`);
const lerConfig = async (unidade: string): Promise<SecaoEditavelNaUnidade[]> => (await config('gestorGb', unidade)).json();
const marcar = (quem: 'gestorGb' | 'escalante' | 'semPapel', unidade: string, secao: string, editavel: boolean) => api.pedir(quem, 'PUT', `/api/unidades/${unidade}/secoes-editaveis`, { secao, editavel });
const de = (lista: SecaoEditavelNaUnidade[], secao: string) => lista.find((s) => s.secao === secao)!;

beforeAll(async () => {
  api = await montarApi();
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB'")).rows[0]!.id;
  dinter = (await api.banco.query<{ mae_id: string }>('select mae_id from unidade where id = $1', [api.ids.gb])).rows[0]!.mae_id;
  doSb1 = await militarEm(api.ids.secao);
  doSb2 = await militarEm(sb2);
});
afterAll(async () => {
  await api.fechar();
});

describe('as seções que o militar edita', () => {
  it('sem nenhuma configuração, o padrão: Identificação, Contato, Dados pessoais, Habilitações e Voluntariado vêm marcadas', async () => {
    expect((await meu(doSb1)).secoesEditaveis).toEqual(TODAS);
    const lista = await lerConfig(api.ids.gb);
    expect(lista.map((s) => s.secao)).toEqual(TODAS);
    for (const s of lista) expect(s).toMatchObject({ editavel: true, origem: 'padrao', deUnidade: null });
  });

  it('a configuração da unidade de cima vale para a de baixo (herdada, com a sigla de quem definiu); a da própria unidade vence', async () => {
    expect((await marcar('gestorGb', api.ids.gb, 'contato', false)).status).toBe(200);
    const doGb = await lerConfig(api.ids.gb);
    expect(de(doGb, 'contato')).toMatchObject({ editavel: false, origem: 'propria', deUnidade: null });
    const naSb1 = await lerConfig(api.ids.secao);
    expect(de(naSb1, 'contato')).toMatchObject({ editavel: false, origem: 'herdada', deUnidade: '2º GB' });
    expect(de(naSb1, 'identificacao')).toMatchObject({ editavel: true, origem: 'padrao' });
    expect((await meu(doSb1)).secoesEditaveis).toEqual(['identificacao', 'dados_pessoais', 'habilitacoes', 'voluntariado']);
    expect((await meu(doSb2)).secoesEditaveis).toEqual(['identificacao', 'dados_pessoais', 'habilitacoes', 'voluntariado']);
    // a 1ª SB marca de volta a sua: vence a do 2º GB, só para ela
    expect((await marcar('gestorGb', api.ids.secao, 'contato', true)).status).toBe(200);
    expect(de(await lerConfig(api.ids.secao), 'contato')).toMatchObject({ editavel: true, origem: 'propria' });
    expect((await meu(doSb1)).secoesEditaveis).toEqual(TODAS);
    expect((await meu(doSb2)).secoesEditaveis).toEqual(['identificacao', 'dados_pessoais', 'habilitacoes', 'voluntariado']);
  });

  it('a mais próxima de cada seção vale, seção por seção (a do 2º GB e a da DInter/1 se misturam)', async () => {
    await api.banco.query('delete from secao_editavel');
    await inserir(api.banco, 'secao_editavel', { unidade_id: dinter, secao: 'habilitacoes', editavel: false });
    await inserir(api.banco, 'secao_editavel', { unidade_id: dinter, secao: 'dados_pessoais', editavel: false });
    await inserir(api.banco, 'secao_editavel', { unidade_id: api.ids.gb, secao: 'dados_pessoais', editavel: true });
    const naSb1 = await lerConfig(api.ids.secao);
    expect(de(naSb1, 'habilitacoes')).toMatchObject({ editavel: false, origem: 'herdada' });
    expect(de(naSb1, 'dados_pessoais')).toMatchObject({ editavel: true, origem: 'herdada', deUnidade: '2º GB' });
    expect((await meu(doSb1)).secoesEditaveis).toEqual(['identificacao', 'contato', 'dados_pessoais', 'voluntariado']);
    await api.banco.query('delete from secao_editavel');
  });

  it('marcar duas vezes a mesma seção só atualiza a linha (uma por unidade e seção)', async () => {
    await marcar('gestorGb', api.ids.gb, 'habilitacoes', false);
    await marcar('gestorGb', api.ids.gb, 'habilitacoes', true);
    expect((await api.banco.query('select 1 from secao_editavel where unidade_id = $1 and secao = $2', [api.ids.gb, 'habilitacoes'])).rows).toHaveLength(1);
    expect(de(await lerConfig(api.ids.gb), 'habilitacoes').editavel).toBe(true);
    await api.banco.query('delete from secao_editavel');
  });

  it('quem configura é quem tem o Pecúlio na unidade: o escalante da própria 1ª SB configura a dela (pela hierarquia), mas não a do 2º GB nem a de outra seção; sem nível, 403', async () => {
    expect((await marcar('escalante', api.ids.secao, 'identificacao', false)).status).toBe(200);
    expect((await config('escalante', api.ids.secao)).status).toBe(200);
    for (const unidade of [api.ids.gb, sb2]) {
      expect((await config('escalante', unidade)).status).toBe(403);
      expect((await marcar('escalante', unidade, 'identificacao', false)).status).toBe(403);
    }
    expect((await config('semPapel', api.ids.secao)).status).toBe(403);
    expect((await marcar('semPapel', api.ids.secao, 'identificacao', true)).status).toBe(403);
    expect((await config('gestorGb', '00000000-0000-0000-0000-000000000000')).status).toBe(404);
    await api.banco.query('delete from secao_editavel');
  });

  it('a seção desconhecida e o corpo sem `editavel` são recusados', async () => {
    expect((await marcar('gestorGb', api.ids.gb, 'lotacao', false)).status).toBe(400);
    expect((await api.pedir('gestorGb', 'PUT', `/api/unidades/${api.ids.gb}/secoes-editaveis`, { secao: 'contato' })).status).toBe(400);
  });
});

describe('o pedido e a configuração', () => {
  it('o pedido recusa campo de seção que a unidade não libera (400, "Esta parte da ficha não pode ser pedida.")', async () => {
    const p = await militarEm(api.ids.secao);
    await marcar('gestorGb', api.ids.gb, 'contato', false);
    const r = await p.pedir('POST', '/api/eu/ficha/pedido', { campos: [{ secao: 'contato', campo: 'telefone', valor: '(81) 91111-0000' }] });
    expect(r.status).toBe(400);
    expect(((await r.json()) as { erro: string }).erro).toBe('Esta parte da ficha não pode ser pedida.');
    // a liberada segue
    expect((await p.pedir('POST', '/api/eu/ficha/pedido', { campos: [{ secao: 'identificacao', campo: 'sexo', valor: 'F' }] })).status).toBe(201);
    await api.banco.query('delete from secao_editavel');
  });

  it('Review Focus 3: seção desmarcada depois do pedido: os campos já pedidos continuam na fila e podem ser decididos; a ficha do militar não deixa pedir mais nela', async () => {
    const p = await militarEm(api.ids.secao);
    const pedido = (await (await p.pedir('POST', '/api/eu/ficha/pedido', { campos: [{ secao: 'contato', campo: 'telefone', valor: '(81) 92222-0000' }, { secao: 'identificacao', campo: 'sexo', valor: 'M' }] })).json()) as PedidoDaFicha;
    expect((await marcar('gestorGb', api.ids.gb, 'contato', false)).status).toBe(200);
    // o militar já não tem a seção na lista, e o que ele pediu antes continua esperando
    const dele = await meu(p);
    expect(dele.secoesEditaveis).not.toContain('contato');
    expect(dele.aguardando?.id).toBe(pedido.id);
    expect(dele.aguardando?.campos.map((c) => c.campo).sort()).toEqual(['sexo', 'telefone']);
    const fila = ((await (await api.pedir('gestorGb', 'GET', `/api/unidades/${api.ids.gb}/pedidos-da-ficha`)).json()) as PedidoNaFila[]).find((x) => x.militar.id === p.militarId)!;
    const telefone = fila.campos.find((c) => c.campo === 'telefone')!;
    expect((await api.pedir('gestorGb', 'POST', `/api/pedidos-da-ficha/campos/${telefone.id}/aprovar`, { valor: telefone.pedido })).status).toBe(200);
    expect((await api.banco.query<{ telefone: string }>('select telefone from militar where id = $1', [p.militarId])).rows[0]!.telefone).toBe('(81) 92222-0000');
    // pedir mais um campo da seção desmarcada, agora, não passa
    const novo = await p.pedir('POST', '/api/eu/ficha/pedido', { campos: [{ secao: 'contato', campo: 'emailPessoal', valor: 'pessoal@exemplo.test' }] });
    expect(novo.status).toBe(400);
    await api.banco.query('delete from secao_editavel');
  });
});

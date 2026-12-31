import type { Permuta } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa, type Quem } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.325.1: a lista das permutas da unidade diz, para quem vê, de que unidade é cada permuta e se ele pode decidi-la (GESTAO na unidade da permuta). Cenário fictício (D7), dezembro de 2026
// (o relógio fica em 8/12), 1ª SB e 2ª SB sob o 2º GB: o Pronto é um só, do 2º GB (A 08–20, B 20–08), e cada seção tem a escala dela, publicada. A permuta entre seções é do 2º GB.
fixarHoje('2026-12-08');

let api: ApiDeTeste;
let outra: string;
const servico: { id: string; a: string; b: string } = { id: '', a: '', b: '' };
const escala: Record<string, string> = {};
const militar: Record<string, string> = {};
const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;

const montarSecao = async (nome: string, unidade: string) => {
  escala[nome] = ((await (await api.pedir('admin', 'POST', `/api/unidades/${unidade}/escalas`, { nome: `Ordinário ${nome}` })).json()) as { id: string }).id;
  expect((await api.pedir('admin', 'PUT', `/api/escalas/${escala[nome]}/servicos`, { servicoIds: [servico.id] })).status).toBe(200);
  await inserir(api.banco, 'escala_estado', { escala_id: escala[nome], mes: '2026-12-01', estado: 'publicada' });
};
let seq = 0;
async function criar(nome: string, unidade: string) {
  seq++;
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `109${850 + seq}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: unidade, jornada: 'pronto', desde: '2026-10-01' });
}
const alocar = (nome: string, secao: string, unidade: string, data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala[secao], unidade_id: unidade, servico_id: servico.id, turno_id: servico.a, data, origem: 'manual' });
const registrar = (a: string, b: string, quem: Quem = 'gestorGb') => api.pedir(quem, 'POST', '/api/permutas', { alocacaoA: a, alocacaoB: b, motivo: 'Troca combinada entre os dois' });
const lista = async (quem: Quem | Pessoa, unidade: string): Promise<Permuta[]> => {
  const caminho = `/api/unidades/${unidade}/permutas?mes=2026-12`;
  const r = typeof quem === 'string' ? await api.pedir(quem, 'GET', caminho) : await quem.pedir('GET', caminho);
  expect(r.status).toBe(200);
  return (await r.json()) as Permuta[];
};

let entre: Permuta;
let dentro: Permuta;
let gestorDaSecao: Pessoa;
let gestorDasDuas: Pessoa;
let escalanteDeCima: Pessoa;

beforeAll(async () => {
  api = await montarApi();
  outra = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  servico.id = await inserir(api.banco, 'servico', { unidade_id: api.ids.gb, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  servico.a = await inserir(api.banco, 'turno', { servico_id: servico.id, letra: 'A', inicio: '08:00', fim: '20:00' });
  servico.b = await inserir(api.banco, 'turno', { servico_id: servico.id, letra: 'B', inicio: '20:00', fim: '08:00' });
  await montarSecao('secao', api.ids.secao);
  await montarSecao('outra', outra);
  // a chave das seções diferentes, ligada no 2º GB: a permuta entre a 1ª SB e a 2ª SB passa a ser do 2º GB
  expect((await api.pedir('admin', 'POST', `/api/unidades/${api.ids.gb}/parametros`, { chave: 'PERMUTA_SECOES_DIFERENTES', valor: 'true', vigencia: '2026-12' })).status).toBe(201);
  await criar('SC1', api.ids.secao);
  await criar('OT1', outra);
  await criar('DENTRO1', api.ids.secao);
  await criar('DENTRO2', api.ids.secao);
  const e = await registrar(await alocar('SC1', 'secao', api.ids.secao, dia(10)), await alocar('OT1', 'outra', outra, dia(11)));
  expect(e.status, JSON.stringify(await e.clone().json())).toBe(201);
  entre = (await e.json()) as Permuta;
  const d = await registrar(await alocar('DENTRO1', 'secao', api.ids.secao, dia(12)), await alocar('DENTRO2', 'secao', api.ids.secao, dia(13)));
  expect(d.status, JSON.stringify(await d.clone().json())).toBe(201);
  dentro = (await d.json()) as Permuta;
  gestorDaSecao = await entrarComo(api, { matricula: '101551-1', nome: 'GESTORSB', nivel: { papel: 'gestor', unidadeId: api.ids.secao } });
  gestorDasDuas = await entrarComo(api, { matricula: '101552-2', nome: 'GESTORDUAS', nivel: { papel: 'gestor', unidadeId: api.ids.secao } });
  await api.banco.query("insert into papel_usuario (usuario_id, unidade_id, papel, desde) values ($1, $2, 'gestor', '2026-01-01')", [gestorDasDuas.usuarioId, api.ids.gb]);
  escalanteDeCima = await entrarComo(api, { matricula: '101553-3', nome: 'ESCALANTEGB', nivel: { papel: 'escalante', unidadeId: api.ids.gb } });
});
afterAll(async () => {
  await api.fechar();
});

const dessa = (permutas: Permuta[], p: Permuta) => permutas.find((x) => x.id === p.id)!;

describe('a lista da unidade diz de que unidade é a permuta e se quem vê decide', () => {
  it('o gestor só da seção, na lista da seção: a entre seções é do 2º GB e não decide; a da própria seção decide', async () => {
    const permutas = await lista(gestorDaSecao, api.ids.secao);
    expect(permutas.map((p) => p.id).sort()).toEqual([entre.id, dentro.id].sort());
    expect(dessa(permutas, entre).unidade).toEqual({ id: api.ids.gb, sigla: '2º GB' });
    expect(dessa(permutas, entre).podeDecidir).toBe(false);
    expect(dessa(permutas, dentro).unidade).toEqual({ id: api.ids.secao, sigla: '1ª SB' });
    expect(dessa(permutas, dentro).podeDecidir).toBe(true);
  });

  it('o gestor do 2º GB decide as duas, na lista dele e na da seção', async () => {
    const dele = await lista('gestorGb', api.ids.gb);
    expect(dele.map((p) => [p.id, p.podeDecidir])).toEqual([[entre.id, true]]);
    const daSecao = await lista('gestorGb', api.ids.secao);
    expect([dessa(daSecao, entre).podeDecidir, dessa(daSecao, dentro).podeDecidir]).toEqual([true, true]);
  });

  it('quem é gestor da seção e do 2º GB decide a entre seções, na lista da seção também (a API deixa)', async () => {
    const daSecao = await lista(gestorDasDuas, api.ids.secao);
    expect([dessa(daSecao, entre).podeDecidir, dessa(daSecao, dentro).podeDecidir]).toEqual([true, true]);
    expect(dessa(await lista(gestorDasDuas, api.ids.gb), entre).podeDecidir).toBe(true);
  });

  it('o escalante da seção não decide nenhuma (nem a da própria seção)', async () => {
    const permutas = await lista('escalante', api.ids.secao);
    expect([dessa(permutas, entre).podeDecidir, dessa(permutas, dentro).podeDecidir]).toEqual([false, false]);
  });

  it('a checagem de gestão é uma por unidade distinta: mais uma permuta da mesma unidade não custa consulta', async () => {
    const consultas = async () => (await noPedido(() => lista(gestorDaSecao, api.ids.secao))).medida.consultas;
    const antes = await consultas();
    await criar('MAIS1', api.ids.secao);
    await criar('MAIS2', api.ids.secao);
    const r = await registrar(await alocar('MAIS1', 'secao', api.ids.secao, dia(14)), await alocar('MAIS2', 'secao', api.ids.secao, dia(15)));
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
    expect((await lista(gestorDaSecao, api.ids.secao)).length).toBe(3);
    expect(await consultas()).toBe(antes);
  });

  // revisão final (Opus): o documento e o número SEI são de quem escala (CADASTRO) na unidade da permuta; a API deixa o escalante de cima nas permutas das seções de baixo
  it('`podeEscalar`: quem escala na unidade da permuta (a de cima, ou acima dela) baixa o documento e grava o número SEI, mesmo sem decidir', async () => {
    const tabela = async (quem: Pessoa | Quem, unidade: string) => {
      const permutas = await lista(quem, unidade);
      return [dessa(permutas, entre), dessa(permutas, dentro)].map((p) => [p.podeDecidir, p.podeEscalar]);
    };
    // o escalante do 2º GB escala no 2º GB e nas seções de baixo, e não decide: nas listas dele e na da seção
    expect(await tabela(escalanteDeCima, api.ids.secao)).toEqual([[false, true], [false, true]]);
    expect(dessa(await lista(escalanteDeCima, api.ids.gb), entre)).toMatchObject({ podeDecidir: false, podeEscalar: true });
    // o gestor só da seção não escala no 2º GB (a entre seções é de lá): a API dá 403 no documento e no número SEI
    expect(await tabela(gestorDaSecao, api.ids.secao)).toEqual([[false, false], [true, true]]);
    expect((await gestorDaSecao.pedir('GET', `/api/permutas/${entre.id}/documento-sei`)).status).toBe(403);
    expect((await gestorDaSecao.pedir('PATCH', `/api/permutas/${entre.id}`, { numeroSei: '123' })).status).toBe(403);
    expect((await escalanteDeCima.pedir('PATCH', `/api/permutas/${entre.id}`, { numeroSei: null })).status).toBe(200);
    // o escalante da seção: o mesmo; quem decide, escala
    expect(await tabela('escalante', api.ids.secao)).toEqual([[false, false], [false, true]]);
    expect(await tabela('gestorGb', api.ids.secao)).toEqual([[true, true], [true, true]]);
    expect(await tabela(gestorDasDuas, api.ids.secao)).toEqual([[true, true], [true, true]]);
  });

  it('as outras leituras trazem a unidade, mas não o `podeDecidir`: o painel aberto por elas decide como sempre', async () => {
    const lida = (await (await api.pedir('gestorGb', 'POST', `/api/permutas/${dentro.id}/recusar`, { motivo: 'Não vai dar agora' })).json()) as Permuta;
    expect(lida.unidade).toEqual({ id: api.ids.secao, sigla: '1ª SB' });
    expect(['podeDecidir' in lida, 'podeEscalar' in lida]).toEqual([false, false]);
  });
});

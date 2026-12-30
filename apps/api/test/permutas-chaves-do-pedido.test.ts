// 6.324 (RN-87), o pedido do militar, o mural e as listas seguem as chaves das permutas: serviço que já passou, escala ainda não aberta, duração diferente e o mês seguinte. Todas nascem desligadas; ligada,
// a regra não barra e o gestor lê o aviso na permuta. Cenário fictício, dezembro de 2026 (o relógio fica em 8/12): Pronto (A 08–20, B 20–08, C 08–14), JES e Bioma, numa escala publicada.
import type { ListaDeTroca, MinhaPermuta, Mural, Permuta } from 'contratos';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje('2026-12-08');

let api: ApiDeTeste;
let escala: string;
let abt: string;
let combatente: string;
let peixoto: Pessoa;
let ramalho: Pessoa;
const servico: Record<string, { id: string; a: string; b?: string; c?: string }> = {};
const militar: Record<string, string> = {};
const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;
const FRASE_PASSADO = 'Este serviço já passou. Peça ao gestor, que registra pela Grade.';
const FRASE_FECHADA = 'A escala deste serviço ainda não foi aberta.';
const AVISO_FECHADA = 'A escala de um dos serviços ainda não foi aberta.';

const servicoComTurnos = async (nome: string, tipo: string, turnos: [string, string, string][]) => {
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B' });
  const ids: Record<string, string> = {};
  for (const [letra, inicio, fim] of turnos) ids[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
  servico[nome] = { id, a: ids.a!, b: ids.b, c: ids.c };
};
const alocar = (nome: string, servicoNome: string, letra: 'a' | 'b' | 'c', data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]![letra]!, data, guarnicao_id: abt, funcao_id: combatente, origem: 'manual' });
const limpar = () => api.banco.exec('delete from resposta_a_oferta; delete from oferta_de_permuta; delete from permuta_item; delete from permuta; delete from alocacao');
const lista = async (quem: Pessoa, alocacaoId: string): Promise<ListaDeTroca> => {
  const r = await quem.pedir('GET', `/api/permutas/opcoes/${alocacaoId}/lista`);
  expect(r.status, await r.clone().text()).toBe(200);
  return r.json();
};
const pedir = (quem: Pessoa, minha: string, dele: string) => quem.pedir('POST', '/api/minhas-permutas', { minhaAlocacao: minha, alocacaoDoColega: dele, motivo: 'Consulta médica' });
const chaves = new Set<string>();
const ligar = async (chave: string, valor: 'true' | 'false' = 'true') => {
  chaves.add(chave);
  expect((await api.pedir('admin', 'POST', `${secao()}/parametros`, { chave, valor, vigencia: '2026-12' })).status).toBe(201);
};

const criarMilitar = async (nome: string, matricula: string) => {
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const id = await inserir(api.banco, 'militar', { matricula, posto_grad_id: sd, nome_guerra: nome, motorista: false, cnh: [], voluntario_pjes: false, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-10-01' });
  militar[nome] = id;
  return id;
};

beforeAll(async () => {
  api = await montarApi();
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  await servicoComTurnos('Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00'], ['C', '08:00', '14:00']]);
  await servicoComTurnos('Bioma', 'diaria', [['A', '08:00', '16:00']]);
  const g = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: '2026-11', versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: combatente, minimo: 1, maximo: 40, cnhExigida: null }] },
  });
  abt = (await g.json()).id;
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.Pronto!.id, servico.Bioma!.id] })).status).toBe(200);
  for (const mes of ['2026-12', '2027-01']) {
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/${mes}`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }, { guarnicaoId: abt, inicio: '20:00', fim: '08:00' }, { guarnicaoId: abt, inicio: '08:00', fim: '14:00' }] })).status).toBe(200);
  }
  await inserir(api.banco, 'escala_estado', { escala_id: escala, mes: '2026-12-01', estado: 'publicada' });
  peixoto = await entrarComo(api, { matricula: '101520-1', nome: 'PEIXOTO' });
  ramalho = await entrarComo(api, { matricula: '101521-2', nome: 'RAMALHO' });
  militar.PEIXOTO = peixoto.militarId;
  militar.RAMALHO = ramalho.militarId;
  for (const id of [peixoto.militarId, ramalho.militarId]) await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-10-01' });
  await criarMilitar('LIMA', '101522-3');
  await criarMilitar('COSTA', '101523-4');
});
afterEach(async () => {
  await api.banco.query('delete from parametro where chave = any($1::text[])', [[...chaves]]);
  chaves.clear();
  // a escala de dezembro volta a estar publicada e a de janeiro volta ao rascunho
  await api.banco.exec("delete from escala_estado where mes = '2027-01-01'");
  await api.banco.query("insert into escala_estado (escala_id, mes, estado) select $1, '2026-12-01', 'publicada' where not exists (select 1 from escala_estado where escala_id = $1 and mes = '2026-12-01')", [escala]);
});
afterAll(async () => {
  await api.fechar();
});

describe('o pedido do militar com as chaves ligadas', () => {
  it('serviço que já passou: recusado; com PERMUTA_PEDIDO_SERVICO_PASSADO passa, com aviso, e o aviso fica no aceite e na autorização', async () => {
    await limpar();
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(5));
    const dele = await alocar('RAMALHO', 'Pronto', 'a', dia(15));
    const barrado = await pedir(peixoto, minha, dele);
    expect(barrado.status).toBe(409);
    expect(await erro(barrado)).toBe(FRASE_PASSADO);
    // a lista de troca de um serviço que passou também recusa, e passa a trazer os serviços com a chave
    expect((await peixoto.pedir('GET', `/api/permutas/opcoes/${minha}/lista`)).status).toBe(409);
    await ligar('PERMUTA_PEDIDO_SERVICO_PASSADO');
    expect((await lista(peixoto, minha)).servicos.map((s) => [s.alocacaoId, s.avisos])).toEqual([[dele, ['O serviço de 05/12/2026 já passou.']]]);
    const feito = await pedir(peixoto, minha, dele);
    expect(feito.status, await feito.clone().text()).toBe(201);
    const p = (await feito.json()) as MinhaPermuta;
    expect(p).toMatchObject({ situacao: 'aguardando_aceite', avisos: ['O serviço de 05/12/2026 já passou.'] });
    // o aceite recalcula o aviso e mantém o do pedido
    const aceito = (await (await ramalho.pedir('POST', `/api/minhas-permutas/${p.id}/aceitar`, {})).json()) as MinhaPermuta;
    expect(aceito).toMatchObject({ situacao: 'aguardando_aprovacao', avisos: ['O serviço de 05/12/2026 já passou.'] });
    // o gestor autoriza (o serviço de dezembro já passou: a justificativa é a de sempre) e o aviso continua lá
    const autorizada = await api.pedir('gestorGb', 'POST', `/api/permutas/${p.id}/autorizar`, { justificativa: 'Pedido do militar, deferido pelo gestor' });
    expect(autorizada.status, await autorizada.clone().text()).toBe(200);
    expect(((await autorizada.json()) as Permuta).avisos).toEqual(['O serviço de 05/12/2026 já passou.']);
  });

  it('escala ainda no rascunho: recusado; com PERMUTA_PEDIDO_ESCALA_FECHADA passa, com aviso', async () => {
    await limpar();
    await api.banco.exec('delete from escala_estado');
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(18));
    const dele = await alocar('RAMALHO', 'Pronto', 'a', dia(19));
    const barrado = await pedir(peixoto, minha, dele);
    expect(barrado.status).toBe(409);
    expect(await erro(barrado)).toBe(FRASE_FECHADA);
    expect((await peixoto.pedir('GET', `/api/permutas/opcoes/${minha}/lista`)).status).toBe(409);
    await ligar('PERMUTA_PEDIDO_ESCALA_FECHADA');
    expect((await lista(peixoto, minha)).servicos.map((s) => [s.alocacaoId, s.avisos])).toEqual([[dele, [AVISO_FECHADA]]]);
    const feito = await pedir(peixoto, minha, dele);
    expect(feito.status, await feito.clone().text()).toBe(201);
    expect(await feito.json()).toMatchObject({ situacao: 'aguardando_aceite', avisos: [AVISO_FECHADA] });
  });

  it('com as duas chaves ligadas e tudo em ordem, o pedido passa sem aviso nenhum', async () => {
    await limpar();
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(18));
    const dele = await alocar('RAMALHO', 'Pronto', 'a', dia(19));
    await ligar('PERMUTA_PEDIDO_SERVICO_PASSADO');
    await ligar('PERMUTA_PEDIDO_ESCALA_FECHADA');
    const feito = await pedir(peixoto, minha, dele);
    expect(feito.status).toBe(201);
    expect(((await feito.json()) as MinhaPermuta).avisos).toEqual([]);
  });
});

describe('as listas e o mural com as chaves dos pares', () => {
  it('a lista de troca do militar traz o mês seguinte com PERMUTA_MESES_DIFERENTES', async () => {
    await limpar();
    await inserir(api.banco, 'escala_estado', { escala_id: escala, mes: '2027-01-01', estado: 'publicada' });
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(30));
    const dele = await alocar('COSTA', 'Pronto', 'a', '2027-01-02');
    expect((await lista(peixoto, minha)).servicos).toEqual([]);
    await ligar('PERMUTA_MESES_DIFERENTES');
    const comChave = await lista(peixoto, minha);
    expect(comChave.servicos.map((s) => [s.alocacaoId, s.data, s.avisos])).toEqual([[dele, '2027-01-02', ['Serviços de meses diferentes (dezembro e janeiro).']]]);
    expect((await pedir(peixoto, minha, dele)).status).toBe(201);
  });

  it('a lista de troca mostra serviço de outra duração com PERMUTA_DURACOES_DIFERENTES, e o porQueNenhum deixa de dizer "de mesma duração"', async () => {
    await limpar();
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(10));
    const curto = await alocar('COSTA', 'Pronto', 'c', dia(12));
    const bioma = await alocar('LIMA', 'Bioma', 'a', dia(13));
    expect((await lista(peixoto, minha)).servicos).toEqual([]);
    expect((await lista(peixoto, minha)).porQueNenhum).toEqual(['serviços iguais', 'de mesma duração', 'na mesma função', 'em escala em prévia ou publicada', 'de hoje em diante', 'de quem não está noutra permuta']);
    await ligar('PERMUTA_DURACOES_DIFERENTES');
    const comChave = await lista(peixoto, minha);
    expect(comChave.servicos.map((s) => [s.alocacaoId, s.avisos])).toEqual([[curto, ['Os serviços têm durações diferentes (12 h e 6 h).']]]);
    // o Bioma é de outro serviço: continua de fora, e sem nenhum que sirva o texto não diz mais "de mesma duração"
    expect(comChave.servicos.some((s) => s.alocacaoId === bioma)).toBe(false);
    await api.banco.query('delete from alocacao where id = $1', [curto]);
    expect((await lista(peixoto, minha)).porQueNenhum).toEqual(['serviços iguais', 'na mesma função', 'em escala em prévia ou publicada', 'de hoje em diante', 'de quem não está noutra permuta']);
    await ligar('PERMUTA_PEDIDO_ESCALA_FECHADA');
    await ligar('PERMUTA_PEDIDO_SERVICO_PASSADO');
    expect((await lista(peixoto, minha)).porQueNenhum).toEqual(['serviços iguais', 'na mesma função', 'de quem não está noutra permuta']);
  });

  it('a permuta de 31/12 com 02/01 aparece em listar de dezembro e de janeiro, com o mesmo número', async () => {
    await limpar();
    const a = await alocar('LIMA', 'Pronto', 'a', dia(31));
    const b = await alocar('COSTA', 'Pronto', 'a', '2027-01-02');
    await ligar('PERMUTA_MESES_DIFERENTES');
    const r = await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: a, alocacaoB: b, motivo: 'Troca combinada entre os dois', comoGestor: 'so-registrar' });
    expect(r.status, await r.clone().text()).toBe(201);
    const p = (await r.json()) as Permuta;
    expect(p.numero).toBe('1/2026');
    for (const mes of ['2026-12', '2027-01']) {
      const doMes = (await (await api.pedir('gestorGb', 'GET', `${secao()}/permutas?mes=${mes}`)).json()) as Permuta[];
      expect(doMes.map((x) => [x.id, x.numero]), mes).toEqual([[p.id, '1/2026']]);
    }
    expect(((await (await api.pedir('gestorGb', 'GET', `${secao()}/permutas?mes=2027-02`)).json()) as Permuta[])).toEqual([]);
  });

  it('o mural segue as chaves: a resposta de duração diferente é aceita só com a chave ligada', async () => {
    await limpar();
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(10));
    const dele = await alocar('RAMALHO', 'Pronto', 'c', dia(12));
    const oferta = await peixoto.pedir('POST', '/api/minhas-permutas/mural', { alocacaoId: minha, motivo: 'Consulta médica' });
    expect(oferta.status, await oferta.clone().text()).toBe(201);
    const { id } = (await oferta.json()) as { id: string };
    // sem a chave, o serviço de 6 h não serve para a oferta de 12 h: o RAMALHO nem vê a oferta, e responder é recusado
    expect(((await (await ramalho.pedir('GET', '/api/minhas-permutas/mural')).json()) as Mural).ofertas).toEqual([]);
    const barrada = await ramalho.pedir('POST', `/api/minhas-permutas/mural/${id}/responder`, { alocacaoId: dele });
    expect(barrada.status).toBe(409);
    expect(await erro(barrada)).toBe('Este serviço não pode trocar com o da oferta.');
    await ligar('PERMUTA_DURACOES_DIFERENTES');
    const mural = (await (await ramalho.pedir('GET', '/api/minhas-permutas/mural')).json()) as Mural;
    expect(mural.ofertas.map((o) => [o.id, o.meus.map((m) => m.alocacaoId)])).toEqual([[id, [dele]]]);
    const respondida = await ramalho.pedir('POST', `/api/minhas-permutas/mural/${id}/responder`, { alocacaoId: dele });
    expect(respondida.status, await respondida.clone().text()).toBe(201);
    // quem publicou escolhe a resposta e a permuta nasce com o aviso da duração
    const resposta = ((await (await peixoto.pedir('GET', '/api/minhas-permutas/mural')).json()) as Mural).minhas[0]!.respostas[0]!;
    const escolhida = await peixoto.pedir('POST', `/api/minhas-permutas/mural/${id}/escolher`, { respostaId: resposta.id });
    expect(escolhida.status, await escolhida.clone().text()).toBe(200);
    expect(((await escolhida.json()) as MinhaPermuta).avisos).toEqual(['Os serviços têm durações diferentes (12 h e 6 h).']);
  });
});

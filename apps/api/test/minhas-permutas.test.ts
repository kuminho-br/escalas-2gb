import type { MinhaPermuta, OpcoesDoPedido } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.86, Task 5: o militar pede a permuta pela Minha escala e o colega aceita ou recusa. Cenário fictício (D7), dezembro de 2026: escala Ordinário com Pronto (A 08–20, B 20–08), JES (pjes, A 08–20)
// e Bioma (diária, A 08–16); guarnição ABT com Motorista e Combatente. PEIXOTO é quem pede, RAMALHO o colega e LIMA um terceiro; cada teste usa os seus dias.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

let api: ApiDeTeste;
let escala: string;
let abt: string;
let combatente: string;
let peixoto: Pessoa;
let ramalho: Pessoa;
let lima: Pessoa;
const servico: Record<string, { id: string; a: string; b?: string }> = {};
const militar: Record<string, string> = {};
const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;

const servicoComTurnos = async (nome: string, tipo: string, turnos: [string, string, string][]) => {
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B' });
  const ids: Record<string, string> = {};
  for (const [letra, inicio, fim] of turnos) ids[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
  servico[nome] = { id, a: ids.a!, b: ids.b };
};
const alocar = (nome: string, servicoNome: string, letra: 'a' | 'b', data: string, funcao: string | null = combatente) =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome], escala_id: escala, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]![letra]!, data,
    guarnicao_id: funcao ? abt : null, funcao_id: funcao, origem: 'manual',
  });
const pedir = (quem: Pessoa, minha: string, doColega: string, motivo = 'Compromisso de família') => quem.pedir('POST', '/api/minhas-permutas', { minhaAlocacao: minha, alocacaoDoColega: doColega, motivo });
const dono = async (id: string) => (await api.banco.query<{ militar_id: string }>('select militar_id from alocacao where id = $1', [id])).rows[0]!.militar_id;
const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;
const parametro = async (chave: string, valor: 'true' | 'false') => expect((await api.pedir('admin', 'POST', `${secao()}/parametros`, { chave, valor, vigencia: '2026-12' })).status).toBe(201);

beforeAll(async () => {
  api = await montarApi();
  const motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  await servicoComTurnos('Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  await servicoComTurnos('JES', 'pjes', [['A', '08:00', '20:00']]);
  await servicoComTurnos('Bioma', 'diaria', [['A', '08:00', '16:00']]);
  const g = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: '2026-11',
    versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: 'D' }, { funcaoId: combatente, minimo: 1, maximo: 3, cnhExigida: null }] },
  });
  abt = (await g.json()).id;
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.Pronto!.id, servico.JES!.id, servico.Bioma!.id] })).status).toBe(200);
  for (const mes of ['2026-11', '2026-12']) {
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/${mes}`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }, { guarnicaoId: abt, inicio: '20:00', fim: '08:00' }, { guarnicaoId: abt, inicio: '08:00', fim: '16:00' }] })).status).toBe(200);
  }
  // a escala está publicada em dezembro: o militar só pede com escala que já saiu do rascunho
  await inserir(api.banco, 'escala_estado', { escala_id: escala, mes: '2026-12-01', estado: 'publicada' });
  const alfa = await inserir(api.banco, 'equipe', { unidade_id: api.ids.secao, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
  peixoto = await entrarComo(api, { matricula: '100950-1', nome: 'PEIXOTO' });
  ramalho = await entrarComo(api, { matricula: '100951-2', nome: 'RAMALHO' });
  lima = await entrarComo(api, { matricula: '100952-3', nome: 'LIMA' });
  militar.PEIXOTO = peixoto.militarId;
  militar.RAMALHO = ramalho.militarId;
  militar.LIMA = lima.militarId;
  // PEIXOTO é voluntário PJES: o JES do colega só pode entrar nas opções de quem poderia assumi-lo
  await api.banco.query('update militar set voluntario_pjes = true where id = $1', [peixoto.militarId]);
  for (const id of [peixoto.militarId, ramalho.militarId, lima.militarId]) await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, equipe_id: alfa, jornada: 'pronto', desde: '2026-10-01' });
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  // colegas só de dados (sem conta) para o teste das opções
  for (const [k, nome] of ['OUTRO', 'COL1', 'COL2'].entries()) {
    const m = await inserir(api.banco, 'militar', { matricula: `10096${k}-${k + 1}`, posto_grad_id: sd, nome_guerra: nome, motorista: false, cnh: [], voluntario_pjes: false });
    militar[nome] = m;
    await inserir(api.banco, 'rastreio', { militar_id: m, unidade_id: api.ids.secao, equipe_id: alfa, jornada: 'pronto', desde: '2026-10-01' });
  }
});
afterAll(async () => {
  await api.fechar();
});

describe('o pedido do militar', () => {
  it('o militar pede; com o aceite ligado (o padrão), o pedido fica esperando o colega e a Grade não muda', async () => {
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(2));
    const dele = await alocar('RAMALHO', 'Pronto', 'a', dia(4));
    const r = await pedir(peixoto, minha, dele);
    expect(r.status).toBe(201);
    const p = (await r.json()) as MinhaPermuta;
    expect(p).toMatchObject({ situacao: 'aguardando_aceite', motivo: 'Compromisso de família', esperaVoce: false, registradaPor: 'SD PEIXOTO', pediu: { nome: 'SD PEIXOTO' } });
    expect(p.itens.map((i) => [i.deixa.nome, i.assume.nome])).toEqual([['SD PEIXOTO', 'SD RAMALHO'], ['SD RAMALHO', 'SD PEIXOTO']]);
    expect(await dono(minha)).toBe(militar.PEIXOTO);
    expect(await dono(dele)).toBe(militar.RAMALHO);
    expect((await api.banco.query<{ registrada_como: string }>('select registrada_como from permuta where id = $1', [p.id])).rows[0]!.registrada_como).toBe('militar');
    // do lado do colega, o pedido espera por ele
    const dele2 = (await (await ramalho.pedir('GET', '/api/minhas-permutas?mes=2026-12')).json()) as MinhaPermuta[];
    expect(dele2.find((x) => x.id === p.id)).toMatchObject({ esperaVoce: true, pediu: { nome: 'SD PEIXOTO' } });
  });

  it('o colega aceita e o pedido vai ao gestor; o gestor autoriza e os serviços trocam de dono', async () => {
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(6));
    const dele = await alocar('RAMALHO', 'Pronto', 'a', dia(8));
    const p = (await (await pedir(peixoto, minha, dele)).json()) as MinhaPermuta;
    const aceite = await ramalho.pedir('POST', `/api/minhas-permutas/${p.id}/aceitar`, {});
    expect(aceite.status).toBe(200);
    expect(await aceite.json()).toMatchObject({ situacao: 'aguardando_aprovacao', esperaVoce: false });
    expect(await dono(minha)).toBe(militar.PEIXOTO);
    expect((await api.pedir('gestorGb', 'POST', `/api/permutas/${p.id}/autorizar`, {})).status).toBe(200);
    expect(await dono(minha)).toBe(militar.RAMALHO);
    expect(await dono(dele)).toBe(militar.PEIXOTO);
    // aceitar de novo não vale: o pedido já passou dessa etapa
    expect((await ramalho.pedir('POST', `/api/minhas-permutas/${p.id}/aceitar`, {})).status).toBe(409);
  });

  it('o colega recusa: a permuta fica recusada, com o motivo fixo, e os dois serviços ficam livres', async () => {
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(10));
    const dele = await alocar('RAMALHO', 'Pronto', 'a', dia(12));
    const p = (await (await pedir(peixoto, minha, dele)).json()) as MinhaPermuta;
    const rec = await ramalho.pedir('POST', `/api/minhas-permutas/${p.id}/recusar`, {});
    expect(rec.status).toBe(200);
    expect(await rec.json()).toMatchObject({ situacao: 'recusada', motivoDaRecusa: 'Recusada pelo colega.' });
    expect(await dono(minha)).toBe(militar.PEIXOTO);
    expect((await pedir(peixoto, minha, dele)).status).toBe(201);
    // recusar o que já foi decidido: 409
    expect((await ramalho.pedir('POST', `/api/minhas-permutas/${p.id}/recusar`, {})).status).toBe(409);
  });

  it('o aceite confere de novo: se a escala mudou desde o pedido, 409 com a frase, e o pedido continua esperando', async () => {
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(14));
    const dele = await alocar('RAMALHO', 'Pronto', 'a', dia(16));
    const p = (await (await pedir(peixoto, minha, dele)).json()) as MinhaPermuta;
    await api.banco.query('update alocacao set data = $2 where id = $1', [dele, dia(17)]);
    const r = await ramalho.pedir('POST', `/api/minhas-permutas/${p.id}/aceitar`, {});
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('A escala mudou desde o pedido. Recuse e peça de novo.');
    expect((await api.banco.query<{ situacao: string }>('select situacao from permuta where id = $1', [p.id])).rows[0]!.situacao).toBe('aguardando_aceite');
  });

  it('o pedido confere as regras: duração diferente é 409 com a frase', async () => {
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(18));
    const curta = await alocar('RAMALHO', 'Bioma', 'a', dia(20));
    const r = await pedir(peixoto, minha, curta);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Os dois serviços precisam ter a mesma duração.');
  });

  it('escala em rascunho: nem pede nem aparece nas opções; id que não é uuid é 404', async () => {
    const outra = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Rascunho' })).json()).id as string;
    expect((await api.pedir('escalante', 'PUT', `/api/escalas/${outra}/servicos`, { servicoIds: [servico.Pronto!.id] })).status).toBe(200);
    const aloc = (militarNome: string, escalaId: string, data: string) =>
      inserir(api.banco, 'alocacao', { militar_id: militar[militarNome], escala_id: escalaId, servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.a, data, guarnicao_id: abt, funcao_id: combatente, origem: 'manual' });
    const minha = await aloc('PEIXOTO', escala, dia(1));
    const dele = await aloc('COL1', outra, dia(1));
    const r = await pedir(peixoto, minha, dele);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('A escala deste serviço ainda não foi aberta.');
    const opcoes = (await (await peixoto.pedir('GET', `/api/minhas-permutas/opcoes?alocacaoId=${minha}&colegaId=${militar.COL1}`)).json()) as OpcoesDoPedido;
    expect(opcoes.servicos).toEqual([]);
    expect((await ramalho.pedir('POST', '/api/minhas-permutas/x/aceitar', {})).status).toBe(404);
  });

  it('o militar não pede com o serviço de outro: 403; o motivo é obrigatório: 400', async () => {
    const dele = await alocar('RAMALHO', 'Pronto', 'a', dia(22));
    const dela = await alocar('LIMA', 'Pronto', 'a', dia(24));
    expect((await pedir(peixoto, dele, dela)).status).toBe(403);
    expect((await pedir(lima, dele, dela)).status).toBe(403);
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(26));
    expect((await pedir(peixoto, minha, dele, 'a')).status).toBe(400);
    // pedir com o próprio serviço nos dois lados não vale
    expect((await pedir(peixoto, minha, minha)).status).toBe(409);
  });

  it('só o colega aceita ou recusa: 403 para quem pediu e para qualquer outro; o que não existe é 404', async () => {
    const minha = await alocar('PEIXOTO', 'Pronto', 'b', dia(2));
    const dele = await alocar('RAMALHO', 'Pronto', 'b', dia(4));
    const p = (await (await pedir(peixoto, minha, dele)).json()) as MinhaPermuta;
    for (const quem of [peixoto, lima]) {
      expect((await quem.pedir('POST', `/api/minhas-permutas/${p.id}/aceitar`, {})).status).toBe(403);
      expect((await quem.pedir('POST', `/api/minhas-permutas/${p.id}/recusar`, {})).status).toBe(403);
    }
    // nem o gestor da unidade aceita pelo colega
    expect((await api.pedir('gestorGb', 'POST', `/api/minhas-permutas/${p.id}/aceitar`, {})).status).toBe(403);
    expect((await ramalho.pedir('POST', '/api/minhas-permutas/00000000-0000-4000-8000-000000000000/aceitar', {})).status).toBe(404);
    expect((await api.banco.query<{ situacao: string }>('select situacao from permuta where id = $1', [p.id])).rows[0]!.situacao).toBe('aguardando_aceite');
  });

  it('a lista traz as duas pontas e só o mês pedido; quem não é militar não tem lista', async () => {
    const minha = await alocar('PEIXOTO', 'Pronto', 'b', dia(6));
    const dele = await alocar('RAMALHO', 'Pronto', 'b', dia(8));
    const p = (await (await pedir(peixoto, minha, dele)).json()) as MinhaPermuta;
    const deLima = (await (await lima.pedir('GET', '/api/minhas-permutas?mes=2026-12')).json()) as MinhaPermuta[];
    expect(deLima.map((x) => x.id)).not.toContain(p.id);
    const deles = (await (await peixoto.pedir('GET', '/api/minhas-permutas?mes=2026-12')).json()) as MinhaPermuta[];
    expect(deles.map((x) => x.id)).toContain(p.id);
    expect(((await (await peixoto.pedir('GET', '/api/minhas-permutas?mes=2027-01')).json()) as MinhaPermuta[]).map((x) => x.id)).not.toContain(p.id);
    expect((await peixoto.pedir('GET', '/api/minhas-permutas?mes=dezembro')).status).toBe(400);
  });
});

describe('as opções do colega', () => {
  it('seguem os parâmetros (serviço e função) e deixam de fora quem está noutra permuta, quem está com acúmulo e o próprio militar', async () => {
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(28));
    const outraMinha = await alocar('PEIXOTO', 'Pronto', 'b', dia(29));
    const igual = await alocar('COL1', 'Pronto', 'a', dia(30));
    const jes = await alocar('COL1', 'JES', 'a', dia(27));
    const curta = await alocar('COL1', 'Bioma', 'a', dia(26));
    const semFuncao = await alocar('COL2', 'Pronto', 'a', dia(25), null);
    const comAcumulo = await alocar('COL2', 'Pronto', 'b', dia(25));
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: comAcumulo, guarnicao_id: abt, funcao_id: combatente });
    const ocupada = await alocar('OUTRO', 'Pronto', 'a', dia(3));
    const com = await alocar('COL2', 'Pronto', 'b', dia(5));
    const pre = await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: ocupada, alocacaoB: com, motivo: 'Troca combinada' });
    expect(pre.status, JSON.stringify(await pre.clone().json())).toBe(201);

    const opcoes = async (colegaId?: string) => {
      const r = await peixoto.pedir('GET', `/api/minhas-permutas/opcoes?alocacaoId=${minha}${colegaId ? `&colegaId=${colegaId}` : ''}`);
      expect(r.status).toBe(200);
      return (await r.json()) as OpcoesDoPedido;
    };
    // sem os parâmetros: serviço e função iguais, mesma duração, fora de permuta e de acúmulo
    const a = await opcoes(militar.COL1);
    expect(a.colegas.map((c) => c.nome)).toContain('SD COL1');
    expect(a.colegas.map((c) => c.nome)).not.toContain('SD COL2');
    expect(a.servicos!.map((s) => s.alocacaoId)).toEqual([igual]);
    expect(a.servicos![0]).toMatchObject({ data: dia(30), servico: 'Pronto', letra: 'A', inicio: '08:00', fim: '20:00' });
    // o serviço diferente entra com o parâmetro ligado; o de outra duração, nunca
    await parametro('PERMUTA_SERVICOS_DIFERENTES', 'true');
    const b = await opcoes(militar.COL1);
    expect(b.servicos!.map((s) => s.alocacaoId).sort()).toEqual([igual, jes].sort());
    expect(b.servicos!.map((s) => s.alocacaoId)).not.toContain(curta);
    // a função diferente (sem função, aqui) só com o outro parâmetro
    expect((await opcoes()).colegas.map((c) => c.nome)).not.toContain('SD COL2');
    await parametro('PERMUTA_FUNCOES_DIFERENTES', 'true');
    const c = await opcoes();
    expect(c.colegas.map((x) => x.nome)).toEqual(expect.arrayContaining(['SD COL1', 'SD COL2']));
    expect(c.colegas.map((x) => x.nome)).toEqual([...c.colegas.map((x) => x.nome)].sort((x, y) => x.localeCompare(y, 'pt-BR')));
    expect((await opcoes(militar.COL2)).servicos!.map((s) => s.alocacaoId)).toEqual([semFuncao]);
    // quem está noutra permuta e o acúmulo ficam de fora, e o militar não oferece a si mesmo
    expect(c.colegas.map((x) => x.militarId)).not.toContain(militar.OUTRO);
    expect(c.colegas.map((x) => x.militarId)).not.toContain(militar.PEIXOTO);
    expect((await opcoes(militar.PEIXOTO)).servicos).toEqual([]);
    // o serviço de outro militar: 403; o meu que já está numa permuta: 409
    expect((await peixoto.pedir('GET', `/api/minhas-permutas/opcoes?alocacaoId=${igual}`)).status).toBe(403);
    expect((await pedir(peixoto, outraMinha, igual)).status).toBe(201);
    const presa = await peixoto.pedir('GET', `/api/minhas-permutas/opcoes?alocacaoId=${outraMinha}`);
    expect(presa.status).toBe(409);
    expect(await erro(presa)).toBe('Este serviço já está numa permuta.');
    // quem pediu sai da lista dos outros: o serviço dele já está num pedido
    expect((await opcoes(militar.COL1)).servicos!.map((s) => s.alocacaoId)).not.toContain(igual);
  });
});

describe('sem o aceite', () => {
  it('com o parâmetro desligado, o pedido vai direto ao gestor', async () => {
    await parametro('PERMUTA_PRECISA_ACEITE', 'false');
    const minha = await alocar('PEIXOTO', 'Pronto', 'a', dia(31));
    const dele = await alocar('RAMALHO', 'Pronto', 'b', dia(19));
    const r = await pedir(peixoto, minha, dele);
    expect(r.status).toBe(201);
    expect(await r.json()).toMatchObject({ situacao: 'aguardando_aprovacao', esperaVoce: false });
  });
});

// 6.109 (itens 50 e 62): o aceite do colega confere de novo o que a unidade permite. Em janeiro de 2027, para não cruzar os dias de cima.
describe('os parâmetros conferidos de novo no aceite (6.109)', () => {
  beforeAll(async () => {
    await inserir(api.banco, 'escala_estado', { escala_id: escala, mes: '2027-01-01', estado: 'publicada' });
    // o RAMALHO também assume JES neste bloco
    await api.banco.query('update militar set voluntario_pjes = true where id = $1', [ramalho.militarId]);
  });
  const situacao = async (id: string) => (await api.banco.query<{ situacao: string }>('select situacao from permuta where id = $1', [id])).rows[0]!.situacao;

  it.each([
    ['PERMUTA_SERVICOS_DIFERENTES', 'JES', 'combatente', 5, 'Esta unidade não permite permuta entre serviços diferentes.'],
    ['PERMUTA_FUNCOES_DIFERENTES', 'Pronto', 'sem', 7, 'Esta unidade não permite permuta entre funções diferentes.'],
  ] as const)('%s desligado antes do aceite: 409 com a frase, e o pedido continua esperando', async (chave, servicoDoColega, funcaoDoColega, dia, frase) => {
    await parametro('PERMUTA_PRECISA_ACEITE', 'true');
    await parametro(chave, 'true');
    const minha = await alocar('RAMALHO', 'Pronto', 'a', `2027-01-0${dia}`);
    const dele = await alocar('PEIXOTO', servicoDoColega, 'a', `2027-01-0${dia + 1}`, funcaoDoColega === 'sem' ? null : combatente);
    const pedido = await pedir(ramalho, minha, dele);
    expect(pedido.status, await pedido.clone().text()).toBe(201);
    const p = (await pedido.json()) as MinhaPermuta;
    await parametro(chave, 'false');
    const r = await peixoto.pedir('POST', `/api/minhas-permutas/${p.id}/aceitar`, {});
    expect([r.status, await erro(r)]).toEqual([409, frase]);
    expect(await situacao(p.id)).toBe('aguardando_aceite');
  });
});

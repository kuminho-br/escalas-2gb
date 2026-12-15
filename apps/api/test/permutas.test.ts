import type { ConferenciaDaPermuta, EfetivoDoDia, EscalaDoMes, GradeDoMes, Permuta } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste, type Quem } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.85, Task 2: registrar, conferir, autorizar, recusar e desfazer a permuta. Cenário fictício (D7), dezembro de 2026: escala Ordinário com Pronto (A 08–20, B 20–08), JES (pjes, A 08–20)
// e Bioma (diária, A 08–16); guarnição ABT (Motorista CNH D, 1 vaga; Combatente, 1 a 2 vagas) nas duas faixas. Cada teste usa os seus dias.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

let api: ApiDeTeste;
let escala: string;
let abt: string;
let motorista: string;
let combatente: string;
let alfa: string;
const servico: Record<string, { id: string; a: string; b?: string }> = {};
const militar: Record<string, string> = {};
const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const FRASE_MUDOU = 'A escala mudou desde o registro. Registre a permuta de novo.';

const servicoComTurnos = async (nome: string, tipo: string, turnos: [string, string, string][]) => {
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B' });
  const ids: Record<string, string> = {};
  for (const [letra, inicio, fim] of turnos) ids[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
  servico[nome] = { id, a: ids.a!, b: ids.b };
};
const alocar = (nome: string, servicoNome: string, letra: 'a' | 'b', data: string, funcao: string | null = combatente, escalaId = escala) =>
  inserir(api.banco, 'alocacao', {
    militar_id: militar[nome], escala_id: escalaId, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]![letra]!, data,
    guarnicao_id: funcao ? abt : null, funcao_id: funcao, origem: 'manual',
  });
const registrar = (a: string, b: string, extra: object = {}, quem: Quem = 'gestorGb') => api.pedir(quem, 'POST', '/api/permutas', { alocacaoA: a, alocacaoB: b, motivo: 'Troca combinada entre os dois', ...extra });
const decidir = (id: string, acao: 'autorizar' | 'desfazer', quem: Quem = 'gestorGb', corpo: object = {}) => api.pedir(quem, 'POST', `/api/permutas/${id}/${acao}`, corpo);
const posicao = async (id: string) => (await api.banco.query<{ militar_id: string; guarnicao_id: string | null; funcao_id: string | null }>('select militar_id, guarnicao_id, funcao_id from alocacao where id = $1', [id])).rows[0]!;
const donoDe = async (id: string) => (await posicao(id)).militar_id;
const ligar = async (chave: string) => expect((await api.pedir('admin', 'POST', `${secao()}/parametros`, { chave, valor: 'true', vigencia: '2026-12' })).status).toBe(201);
const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;

beforeAll(async () => {
  api = await montarApi();
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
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
  alfa = await inserir(api.banco, 'equipe', { unidade_id: api.ids.secao, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  let seq = 0;
  const criar = async (nome: string, extra: { cnh?: string[]; jes?: boolean } = {}) => {
    seq++;
    const id = await inserir(api.banco, 'militar', { matricula: `100${800 + seq}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, motorista: (extra.cnh ?? []).length > 0, cnh: extra.cnh ?? [], voluntario_pjes: extra.jes ?? false });
    militar[nome] = id;
    await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, equipe_id: alfa, jornada: 'pronto', desde: '2026-10-01' });
  };
  for (const n of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']) await criar(n);
  await criar('JES1', { jes: true });
  await criar('JES2', { jes: true });
  await criar('MOT', { cnh: ['D'] });
});
afterAll(async () => {
  await api.fechar();
});

describe('registrar e autorizar', () => {
  it('registrar e autorizar troca os donos e mantém a vaga; o número segue 1/2026, 2/2026 na unidade', async () => {
    const a1 = await alocar('A', 'Pronto', 'a', dia(5));
    const a2 = await alocar('B', 'Pronto', 'b', dia(7));
    const r = await registrar(a1, a2, { comoGestor: 'autorizar' });
    expect(r.status).toBe(201);
    const p = (await r.json()) as Permuta;
    expect(p).toMatchObject({ numero: '1/2026', situacao: 'autorizada', motivo: 'Troca combinada entre os dois' });
    expect(p.itens.map((i) => [i.deixa.nome, i.assume.nome])).toEqual([['SD A', 'SD B'], ['SD B', 'SD A']]);
    expect(await posicao(a1)).toEqual({ militar_id: militar.B, guarnicao_id: abt, funcao_id: combatente });
    expect(await posicao(a2)).toEqual({ militar_id: militar.A, guarnicao_id: abt, funcao_id: combatente });
    const b1 = await alocar('C', 'Pronto', 'a', dia(8));
    const b2 = await alocar('D', 'Pronto', 'a', dia(9));
    expect(((await (await registrar(b1, b2, { comoGestor: 'so-registrar' })).json()) as Permuta).numero).toBe('2/2026');
  });

  it('só registrar e registrar pelo escalante deixam aguardando aprovação, e a Grade não muda', async () => {
    const a1 = await alocar('E', 'Pronto', 'a', dia(10));
    const a2 = await alocar('F', 'Pronto', 'a', dia(11));
    const r = await registrar(a1, a2, { comoGestor: 'so-registrar' });
    expect(r.status).toBe(201);
    expect(((await r.json()) as Permuta).situacao).toBe('aguardando_aprovacao');
    const b1 = await alocar('G', 'Pronto', 'a', dia(12));
    const b2 = await alocar('H', 'Pronto', 'a', dia(13));
    const e = await registrar(b1, b2, {}, 'escalante');
    expect(e.status).toBe(201);
    expect(((await e.json()) as Permuta).situacao).toBe('aguardando_aprovacao');
    for (const [id, dono] of [[a1, 'E'], [a2, 'F'], [b1, 'G'], [b2, 'H']] as const) expect(await donoDe(id)).toBe(militar[dono]);
    expect((await api.banco.query<{ registrada_como: string }>('select registrada_como from permuta order by numero desc limit 1')).rows[0]!.registrada_como).toBe('escalante');
  });

  it('o escalante não registra como gestor nem autoriza: 403', async () => {
    const a1 = await alocar('A', 'Pronto', 'a', dia(14));
    const a2 = await alocar('B', 'Pronto', 'a', dia(15));
    expect((await registrar(a1, a2, { comoGestor: 'autorizar' }, 'escalante')).status).toBe(403);
    const p = (await (await registrar(a1, a2, {}, 'escalante')).json()) as Permuta;
    expect((await decidir(p.id, 'autorizar', 'escalante')).status).toBe(403);
    expect((await api.pedir('escalante', 'POST', `/api/permutas/${p.id}/recusar`, { motivo: 'não pode' })).status).toBe(403);
    expect((await decidir(p.id, 'desfazer', 'escalante')).status).toBe(403);
    expect((await decidir(p.id, 'autorizar', 'semPapel')).status).toBe(403);
  });

  it('o gestor autoriza o que o escalante registrou, e recusar guarda o motivo e libera os serviços', async () => {
    const a1 = await alocar('C', 'Pronto', 'a', dia(16));
    const a2 = await alocar('D', 'Pronto', 'a', dia(17));
    const p = (await (await registrar(a1, a2, {}, 'escalante')).json()) as Permuta;
    const aut = await decidir(p.id, 'autorizar');
    expect(aut.status).toBe(200);
    expect(await aut.json()).toMatchObject({ situacao: 'autorizada', decididaPor: expect.any(String) });
    expect(await donoDe(a1)).toBe(militar.D);
    // a recusada: motivo guardado, os serviços saem da permuta e podem entrar em outra
    const b1 = await alocar('E', 'Pronto', 'a', dia(18));
    const b2 = await alocar('F', 'Pronto', 'a', dia(19));
    const q = (await (await registrar(b1, b2, {}, 'escalante')).json()) as Permuta;
    const rec = await api.pedir('gestorGb', 'POST', `/api/permutas/${q.id}/recusar`, { motivo: 'Falta gente nesse dia' });
    expect(rec.status).toBe(200);
    expect(await rec.json()).toMatchObject({ situacao: 'recusada', motivoDaRecusa: 'Falta gente nesse dia' });
    expect(await donoDe(b1)).toBe(militar.E);
    expect((await registrar(b1, b2, { comoGestor: 'so-registrar' })).status).toBe(201);
    // recusar pede o motivo
    expect((await api.pedir('gestorGb', 'POST', `/api/permutas/${q.id}/recusar`, {})).status).toBe(400);
  });
});

describe('as regras do par', () => {
  it('serviços diferentes com o parâmetro desligado: 409; ligado e mesma duração: passa (com aviso do voluntariado)', async () => {
    const a1 = await alocar('JES1', 'Pronto', 'a', dia(2), null);
    const a2 = await alocar('JES2', 'JES', 'a', dia(3), null);
    const r = await registrar(a1, a2);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Esta unidade não permite permuta entre serviços diferentes.');
    await ligar('PERMUTA_SERVICOS_DIFERENTES');
    const ok = await registrar(a1, a2, { comoGestor: 'autorizar' });
    expect(ok.status, JSON.stringify(await ok.clone().json())).toBe(201);
    expect(await donoDe(a1)).toBe(militar.JES2);
  });

  it('duração diferente: 409 sempre, mesmo com os parâmetros ligados', async () => {
    const a1 = await alocar('A', 'Pronto', 'a', dia(20), null);
    const a2 = await alocar('B', 'Bioma', 'a', dia(21), null);
    const r = await registrar(a1, a2);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Os dois serviços precisam ter a mesma duração.');
  });

  it('meses diferentes: 409', async () => {
    const a1 = await alocar('A', 'Pronto', 'a', dia(28));
    const a2 = await alocar('B', 'Pronto', 'a', '2027-01-03');
    const r = await registrar(a1, a2);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Não há permuta entre meses diferentes.');
  });

  it('o mesmo militar nos dois serviços: 409', async () => {
    const a1 = await alocar('C', 'Pronto', 'a', dia(22), null);
    const a2 = await alocar('C', 'Pronto', 'b', dia(22), null);
    expect(await erro(await registrar(a1, a2))).toBe('Escolha serviços de militares diferentes.');
  });

  it('função diferente com o parâmetro desligado: 409; ligado e sem a CNH: entra sem função, com o aviso', async () => {
    const a1 = await alocar('D', 'Pronto', 'a', dia(23), combatente);
    const a2 = await alocar('MOT', 'Pronto', 'a', dia(24), motorista);
    const r = await registrar(a1, a2);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Esta unidade não permite permuta entre funções diferentes.');
    await ligar('PERMUTA_FUNCOES_DIFERENTES');
    const ok = await registrar(a1, a2, { comoGestor: 'autorizar' });
    expect(ok.status).toBe(201);
    const p = (await ok.json()) as Permuta;
    expect(p.avisos).toContain('SD D entra no turno sem função: Sem a CNH exigida.');
    // o D assumiu o motorista sem a CNH: ficou no turno, sem função; o MOT assumiu o combatente
    expect(await posicao(a2)).toEqual({ militar_id: militar.D, guarnicao_id: null, funcao_id: null });
    expect(await posicao(a1)).toEqual({ militar_id: militar.MOT, guarnicao_id: abt, funcao_id: combatente });
  });

  it('voluntário PJES faltando: 409 com o nome e a regra', async () => {
    const a1 = await alocar('JES1', 'JES', 'a', dia(25), null);
    // o B não é voluntário PJES (gravado direto, como veio de antes do cadastro)
    const a2 = await alocar('E', 'JES', 'a', dia(26), null);
    const r = await registrar(a1, a2);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Não dá para registrar: SD E não tem o cadastro de voluntário PJES, que o serviço JES exige.');
    expect(await donoDe(a1)).toBe(militar.JES1);
  });

  it('dias vizinhos: o serviço que ele deixa não conta como choque', async () => {
    const a1 = await alocar('F', 'Pronto', 'a', dia(27));
    const a2 = await alocar('G', 'Pronto', 'b', dia(27));
    const r = await registrar(a1, a2, { comoGestor: 'autorizar' });
    expect(r.status).toBe(201);
    expect(await donoDe(a1)).toBe(militar.G);
    expect(await donoDe(a2)).toBe(militar.F);
  });

  it('alocação com acúmulo: 409 "Tire os acúmulos na escala antes de permutar."', async () => {
    const a1 = await alocar('H', 'Pronto', 'a', dia(29));
    const a2 = await alocar('A', 'Pronto', 'a', dia(30));
    await api.banco.query('insert into alocacao_acumulo (alocacao_id, guarnicao_id, funcao_id) values ($1, $2, $3)', [a1, abt, motorista]);
    const r = await registrar(a1, a2);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Tire os acúmulos na escala antes de permutar.');
  });

  it('a mesma alocação em duas permutas: 409 "Este serviço já está numa permuta."', async () => {
    const a1 = await alocar('B', 'Pronto', 'a', dia(31));
    const a2 = await alocar('C', 'Pronto', 'b', dia(31));
    const a3 = await alocar('D', 'Pronto', 'b', dia(30));
    const primeira = await registrar(a1, a2, { comoGestor: 'so-registrar' });
    expect(primeira.status, JSON.stringify(await primeira.clone().json())).toBe(201);
    const r = await registrar(a1, a3, { comoGestor: 'so-registrar' });
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Este serviço já está numa permuta.');
  });

  it('a conferência não grava nada e devolve o resumo e os avisos', async () => {
    const a1 = await alocar('A', 'Pronto', 'a', dia(1));
    const a2 = await alocar('B', 'Pronto', 'b', dia(1));
    const antes = (await api.banco.query<{ n: number }>('select count(*)::int as n from permuta')).rows[0]!.n;
    const r = await api.pedir('escalante', 'POST', '/api/permutas/conferir', { alocacaoA: a1, alocacaoB: a2 });
    expect(r.status).toBe(200);
    const c = (await r.json()) as ConferenciaDaPermuta;
    expect(c).toMatchObject({ pode: true, recusa: null, resumo: 'Mesmo mês, mesmo serviço (Pronto) e mesma duração (12 h).' });
    expect(await donoDe(a1)).toBe(militar.A);
    expect(await donoDe(a2)).toBe(militar.B);
    expect((await api.banco.query<{ n: number }>('select count(*)::int as n from permuta')).rows[0]!.n).toBe(antes);
    // a recusa também vem na conferência, sem erro
    const x = await alocar('C', 'JES', 'a', dia(1), null);
    const y = await alocar('D', 'JES', 'a', dia(2), null);
    const c2 = (await (await api.pedir('escalante', 'POST', '/api/permutas/conferir', { alocacaoA: x, alocacaoB: y })).json()) as ConferenciaDaPermuta;
    expect(c2.pode).toBe(false);
    expect(c2.recusa).toMatch(/voluntário PJES/);
  });
});

describe('o nome de quem registrou e de quem autorizou (6.85.1)', () => {
  it('Registrou e Autorizou mostram o posto e o nome de guerra do cadastro, e não o nome da conta', async () => {
    // o nome da conta é outro: o que vale é o militar ligado a ela
    await api.banco.query("update usuario set nome = 'Nome da Conta' where id = any($1::uuid[])", [[api.usuarios.gestorGb, api.usuarios.escalante]]);
    // dois militares só deste teste, para não disputar dia com os outros
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    for (const [k, n] of ['N1', 'N2'].entries()) {
      militar[n] = await inserir(api.banco, 'militar', { matricula: `10097${k}-${k + 1}`, posto_grad_id: sd, nome_guerra: n, motorista: false, cnh: [], voluntario_pjes: false });
      await inserir(api.banco, 'rastreio', { militar_id: militar[n], unidade_id: api.ids.secao, equipe_id: alfa, jornada: 'pronto', desde: '2026-10-01' });
    }
    const a1 = await alocar('N1', 'Pronto', 'a', dia(2));
    const a2 = await alocar('N2', 'Pronto', 'a', dia(3));
    const p = (await (await registrar(a1, a2, {}, 'escalante')).json()) as Permuta;
    expect(p.registradaPor).toBe('SD ESCALANTE');
    const aut = (await (await decidir(p.id, 'autorizar')).json()) as Permuta;
    expect(aut).toMatchObject({ registradaPor: 'SD ESCALANTE', decididaPor: 'SD GESTORGB' });
    const lista = (await (await api.pedir('gestorGb', 'GET', `${secao()}/permutas?mes=2026-12`)).json()) as Permuta[];
    expect(lista.find((x) => x.id === p.id)).toMatchObject({ registradaPor: 'SD ESCALANTE', decididaPor: 'SD GESTORGB' });
  });
});

describe('depois de registrada', () => {
  it('autorizar depois de a escala mudar: 409 com a frase, e a permuta fica como estava', async () => {
    const a1 = await alocar('E', 'Pronto', 'a', dia(3));
    const a2 = await alocar('F', 'Pronto', 'a', dia(4));
    const p = (await (await registrar(a1, a2, { comoGestor: 'so-registrar' })).json()) as Permuta;
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [a1, militar.H]);
    const r = await decidir(p.id, 'autorizar');
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe(FRASE_MUDOU);
    expect((await api.banco.query<{ situacao: string }>('select situacao from permuta where id = $1', [p.id])).rows[0]!.situacao).toBe('aguardando_aprovacao');
    expect(await donoDe(a2)).toBe(militar.F);
  });

  it('desfazer devolve donos e vagas; depois de mexer num serviço, recusa', async () => {
    const a1 = await alocar('A', 'Pronto', 'a', dia(6));
    const a2 = await alocar('B', 'Pronto', 'b', dia(6));
    const p = (await (await registrar(a1, a2, { comoGestor: 'autorizar' })).json()) as Permuta;
    const d = await decidir(p.id, 'desfazer');
    expect(d.status).toBe(200);
    expect(await d.json()).toMatchObject({ situacao: 'desfeita' });
    expect(await donoDe(a1)).toBe(militar.A);
    expect(await donoDe(a2)).toBe(militar.B);
    // o serviço de uma desfeita pode entrar em outra permuta
    const b1 = await alocar('C', 'Pronto', 'a', '2027-01-10');
    const b2 = await alocar('D', 'Pronto', 'a', '2027-01-11');
    const q = (await (await registrar(b1, b2, { comoGestor: 'autorizar' })).json()) as Permuta;
    await api.banco.query('update alocacao set guarnicao_id = null, funcao_id = null where id = $1', [b1]);
    const r = await decidir(q.id, 'desfazer');
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Alguém mexeu num dos dois serviços depois da permuta. Não dá para desfazer.');
    // só vale em autorizada
    expect((await decidir(p.id, 'desfazer')).status).toBe(409);
  });

  it('remover pela Grade o serviço de uma permuta autorizada funciona; o desfazer depois recusa', async () => {
    const a1 = await alocar('E', 'Pronto', 'a', dia(12));
    const a2 = await alocar('F', 'Pronto', 'b', dia(12));
    const p = (await (await registrar(a1, a2, { comoGestor: 'autorizar' })).json()) as Permuta;
    const rem = await api.pedir('escalante', 'DELETE', `/api/alocacoes/${a1}`);
    expect(rem.status).toBe(200);
    const r = await decidir(p.id, 'desfazer');
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('Alguém mexeu num dos dois serviços depois da permuta. Não dá para desfazer.');
    const itens = (await api.banco.query<{ alocacao_id: string | null }>('select alocacao_id from permuta_item where permuta_id = $1 order by alocacao_id nulls first', [p.id])).rows;
    expect(itens[0]!.alocacao_id).toBeNull();
  });

  it('a lista do mês traz as permutas da unidade, só para quem escala', async () => {
    const r = await api.pedir('escalante', 'GET', `${secao()}/permutas?mes=2026-12`);
    expect(r.status).toBe(200);
    const lista = (await r.json()) as Permuta[];
    expect(lista.length).toBeGreaterThan(3);
    expect(lista[0]!.itens).toHaveLength(2);
    expect((await api.pedir('semPapel', 'GET', `${secao()}/permutas?mes=2026-12`)).status).toBe(403);
  });

  it('autorizar não põe a escala publicada em retificação (a permuta não retifica)', async () => {
    const a1 = await alocar('G', 'Pronto', 'a', dia(2));
    const a2 = await alocar('H', 'Pronto', 'a', dia(4));
    await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, '2026-12-01', 'publicada', false) on conflict (escala_id, unidade_id, mes) do update set estado = 'publicada', em_retificacao = false", [escala]);
    expect((await registrar(a1, a2, { comoGestor: 'autorizar' })).status).toBe(201);
    const estado = (await api.banco.query<{ estado: string; em_retificacao: boolean }>("select estado, em_retificacao from escala_estado where escala_id = $1 and mes = '2026-12-01'", [escala])).rows[0]!;
    expect(estado).toEqual({ estado: 'publicada', em_retificacao: false });
    await api.banco.query("delete from escala_estado where escala_id = $1 and mes = '2026-12-01'", [escala]);
  });

  it('turno no passado pede a justificativa', async () => {
    const a1 = await alocar('G', 'Pronto', 'a', '2026-11-03');
    const a2 = await alocar('H', 'Pronto', 'a', '2026-11-04');
    await api.banco.query("insert into escala_estado (escala_id, mes, estado, em_retificacao) values ($1, '2026-11-01', 'previa', false) on conflict (escala_id, unidade_id, mes) do nothing", [escala]);
    const sem = await registrar(a1, a2, { comoGestor: 'autorizar' });
    expect(sem.status).toBe(400);
    expect(((await sem.json()) as { campos: { justificativa: string } }).campos.justificativa).toMatch(/motivo/i);
    expect(await donoDe(a1)).toBe(militar.G);
    const com = await registrar(a1, a2, { comoGestor: 'autorizar', justificativa: 'Combinado com a chefia na semana' });
    expect(com.status).toBe(201);
    expect(await donoDe(a1)).toBe(militar.H);
  });
});

describe('a marca na Grade e no Efetivo do dia', () => {
  const blocosDe = async (nome: string) => {
    const g = (await (await api.pedir('escalante', 'GET', `${secao()}/grade/2026-12`)).json()) as GradeDoMes;
    return g.grupos.flatMap((x) => x.linhas).find((l) => l.nomeGuerra === nome)!;
  };

  it('a Grade traz a permuta autorizada no serviço; a pendente não aparece', async () => {
    const a1 = await alocar('A', 'Pronto', 'a', '2026-12-02');
    const a2 = await alocar('B', 'Pronto', 'a', '2026-12-04');
    const pendente = (await (await registrar(a1, a2, { comoGestor: 'so-registrar' })).json()) as Permuta;
    const antes = await blocosDe('A');
    expect(Object.values(antes.dias).flat().find((b) => b.alocacaoId === a1)!.permuta).toBeUndefined();
    expect((await decidir(pendente.id, 'autorizar')).status).toBe(200);
    const depois = await blocosDe('B');
    const bloco = Object.values(depois.dias).flat().find((b) => b.alocacaoId === a1)!;
    expect(bloco.permuta).toEqual({ id: pendente.id, numero: pendente.numero });
    // o outro lado também leva a marca, e um serviço sem permuta não
    expect(Object.values((await blocosDe('A')).dias).flat().find((b) => b.alocacaoId === a2)!.permuta).toEqual({ id: pendente.id, numero: pendente.numero });
    // desfeita, a marca some
    expect((await decidir(pendente.id, 'desfazer')).status).toBe(200);
    expect(Object.values((await blocosDe('A')).dias).flat().find((b) => b.alocacaoId === a1)!.permuta).toBeUndefined();
  });

  it('a Grade manda quem deixou o serviço na permuta (o painel do dia da Grade traz a permuta no serviço)', async () => {
    const a1 = await alocar('C', 'Pronto', 'a', '2026-12-18');
    const a2 = await alocar('D', 'Pronto', 'a', '2026-12-26');
    const p = (await (await registrar(a1, a2, { comoGestor: 'autorizar' })).json()) as Permuta;
    const painel = (await (await api.pedir('escalante', 'GET', `${secao()}/grade/2026-12/militares/${militar.D}/dias/2026-12-18`)).json()) as { servicos: { alocacaoId: string; permuta: { numero: string } | null }[] };
    // o serviço a1 era do C e passou ao D: o painel do D diz que o C o deixou
    expect(painel.servicos.find((x) => x.alocacaoId === a1)!.permuta).toEqual({ id: p.id, numero: p.numero, deixou: { posto: 'SD', nomeGuerra: 'C' } });
  });

  it('a escala do mês traz a permuta autorizada no ocupante (6.97): o número e quem deixou o serviço; sem permuta, o campo nem vai', async () => {
    const a1 = await alocar('G', 'Pronto', 'a', '2026-12-17');
    const a2 = await alocar('H', 'Pronto', 'a', '2026-12-19');
    const outra = await alocar('C', 'Pronto', 'a', '2026-12-21');
    const p = (await (await registrar(a1, a2, { comoGestor: 'autorizar' })).json()) as Permuta;
    const e = (await (await api.pedir('escalante', 'GET', `/api/escalas/${escala}/mes/2026-12`)).json()) as EscalaDoMes;
    const ocupantes = e.dias.flatMap((d) => d.faixas.flatMap((f) => [...f.guarnicoes.flatMap((c) => c.funcoes.flatMap((fn) => fn.ocupantes)), ...f.semPosto]));
    // o serviço a1 era do G e passou ao H
    expect(ocupantes.find((o) => o.alocacaoId === a1)).toMatchObject({ nomeGuerra: 'H', permuta: { numero: p.numero, deixou: { posto: 'SD', nomeGuerra: 'G' } } });
    expect(ocupantes.find((o) => o.alocacaoId === outra)!.permuta).toBeUndefined();
  });

  it('o efetivo traz o militar original do serviço que está numa permuta', async () => {
    const a1 = await alocar('E', 'Pronto', 'a', '2026-12-15');
    const a2 = await alocar('F', 'Pronto', 'a', '2026-12-16');
    await registrar(a1, a2, { comoGestor: 'autorizar' });
    const e = (await (await api.pedir('escalante', 'GET', `${secao()}/efetivo-do-dia/2026-12-15`)).json()) as EfetivoDoDia;
    const trecho = e.guarnicoes.flatMap((g) => g.funcoes.flatMap((f) => f.linhas.flat())).find((t) => t.ocupante?.alocacoes.some((a) => a.alocacaoId === a1))!;
    expect(trecho.ocupante).toMatchObject({ nomeGuerra: 'F', permutaDe: { posto: 'SD', nomeGuerra: 'E' } });
  });
});

// 6.109 (itens 50 e 62): o que a unidade permite é conferido de novo na autorização
describe('os parâmetros conferidos de novo na autorização (6.109)', () => {
  const parametro = async (chave: string, valor: 'true' | 'false') => expect((await api.pedir('admin', 'POST', `${secao()}/parametros`, { chave, valor, vigencia: '2026-12' })).status).toBe(201);
  const situacao = async (id: string) => (await api.banco.query<{ situacao: string }>('select situacao from permuta where id = $1', [id])).rows[0]!.situacao;

  it.each([
    ['PERMUTA_SERVICOS_DIFERENTES', ['JES1', 'Pronto', null, '2027-01-20'], ['JES2', 'JES', null, '2027-01-21'], 'Esta unidade não permite permuta entre serviços diferentes.'],
    ['PERMUTA_FUNCOES_DIFERENTES', ['D', 'Pronto', 'combatente', '2027-01-22'], ['MOT', 'Pronto', 'motorista', '2027-01-23'], 'Esta unidade não permite permuta entre funções diferentes.'],
  ] as const)('%s desligado depois do registro: a autorização recusa com a frase, e a permuta continua aguardando', async (chave, um, outro, frase) => {
    await parametro(chave, 'true');
    const funcao = (f: string | null) => (f === null ? null : f === 'motorista' ? motorista : combatente);
    const a1 = await alocar(um[0], um[1], 'a', um[3], funcao(um[2]));
    const a2 = await alocar(outro[0], outro[1], 'a', outro[3], funcao(outro[2]));
    const registrada = await registrar(a1, a2, { comoGestor: 'so-registrar' });
    expect(registrada.status, await registrada.clone().text()).toBe(201);
    const p = (await registrada.json()) as Permuta;
    await parametro(chave, 'false');
    const r = await decidir(p.id, 'autorizar');
    expect([r.status, await erro(r)]).toEqual([409, frase]);
    expect(await situacao(p.id)).toBe('aguardando_aprovacao');
    expect(await donoDe(a1)).toBe(militar[um[0]]);
  });
});

// 6.109 (item 49): o desfazer confere antes o que impede cada um de voltar, e a frase da recusa sai inteira
describe('desfazer seguro (6.109)', () => {
  const parametro = async (chave: string, valor: 'true' | 'false') => expect((await api.pedir('admin', 'POST', `${secao()}/parametros`, { chave, valor, vigencia: '2026-12' })).status).toBe(201);
  const conferirDesfazer = async (id: string, quem: Quem = 'gestorGb') => api.pedir(quem, 'POST', `/api/permutas/${id}/desfazer/conferir`, {});
  const autorizar = async (a: string, b: string) => {
    const r = await registrar(a, b, { comoGestor: 'autorizar' });
    expect(r.status, await r.clone().text()).toBe(201);
    return (await r.json()) as Permuta;
  };

  it('a frase da recusa traz o motivo inteiro', async () => {
    const a1 = await alocar('MOT', 'Pronto', 'a', '2027-02-01', motorista);
    // o E não tem a CNH do motorista (gravado direto, como veio de antes do cadastro)
    const a2 = await alocar('E', 'Pronto', 'a', '2027-02-02', motorista);
    expect(await erro(await registrar(a1, a2))).toBe('Não dá para registrar: SD E não pode assumir o serviço: sem a CNH exigida.');
  });

  it('com o militar de antes ocupado no horário, o conferir diz a frase e o desfazer recusa; nada muda', async () => {
    const a1 = await alocar('A', 'Pronto', 'a', '2027-02-10');
    const a2 = await alocar('B', 'Pronto', 'a', '2027-02-11');
    const p = await autorizar(a1, a2);
    await alocar('A', 'Bioma', 'a', '2027-02-10', null);
    const frase = 'SD A não pode voltar ao serviço: choque de horário.';
    expect(await (await conferirDesfazer(p.id)).json()).toEqual({ pode: false, motivo: frase });
    const r = await decidir(p.id, 'desfazer');
    expect([r.status, await erro(r)]).toEqual([409, frase]);
    expect([await donoDe(a1), await donoDe(a2)]).toEqual([militar.B, militar.A]);
    expect((await api.banco.query<{ situacao: string }>('select situacao from permuta where id = $1', [p.id])).rows[0]!.situacao).toBe('autorizada');
  });

  it('sem problema, o conferir deixa e não grava; o desfazer devolve cada um à função de antes', async () => {
    await parametro('PERMUTA_FUNCOES_DIFERENTES', 'true');
    const a1 = await alocar('D', 'Pronto', 'a', '2027-02-14', combatente);
    const a2 = await alocar('MOT', 'Pronto', 'a', '2027-02-15', motorista);
    const p = await autorizar(a1, a2);
    expect(await posicao(a2)).toEqual({ militar_id: militar.D, guarnicao_id: null, funcao_id: null });
    const r = await conferirDesfazer(p.id);
    expect([r.status, await r.json()]).toEqual([200, { pode: true, motivo: null }]);
    expect(await posicao(a2)).toEqual({ militar_id: militar.D, guarnicao_id: null, funcao_id: null });
    expect((await decidir(p.id, 'desfazer')).status).toBe(200);
    expect(await posicao(a1)).toEqual({ militar_id: militar.D, guarnicao_id: abt, funcao_id: combatente });
    expect(await posicao(a2)).toEqual({ militar_id: militar.MOT, guarnicao_id: abt, funcao_id: motorista });
  });

  // Review Focus 1
  it('com a vaga de antes ocupada por um terceiro, o desfazer recusa e nada muda', async () => {
    await parametro('PERMUTA_FUNCOES_DIFERENTES', 'true');
    const a1 = await alocar('D', 'Pronto', 'a', '2027-02-18', combatente);
    const a2 = await alocar('MOT', 'Pronto', 'a', '2027-02-19', motorista);
    const p = await autorizar(a1, a2);
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    militar.MOT2 = await inserir(api.banco, 'militar', { matricula: '100899-9', posto_grad_id: sd, nome_guerra: 'MOT2', motorista: true, cnh: ['D'] });
    await inserir(api.banco, 'rastreio', { militar_id: militar.MOT2, unidade_id: api.ids.secao, equipe_id: alfa, jornada: 'pronto', desde: '2026-10-01' });
    await alocar('MOT2', 'Pronto', 'a', '2027-02-19', motorista);
    const frase = 'SD MOT não pode voltar ao serviço: a vaga dele foi ocupada.';
    expect(await (await conferirDesfazer(p.id)).json()).toEqual({ pode: false, motivo: frase });
    expect(await erro(await decidir(p.id, 'desfazer'))).toBe(frase);
    expect(await posicao(a2)).toEqual({ militar_id: militar.D, guarnicao_id: null, funcao_id: null });
    expect(await donoDe(a1)).toBe(militar.MOT);
  });

  it('quem mexeu nos serviços depois: o conferir diz; só o gestor confere', async () => {
    const a1 = await alocar('F', 'Pronto', 'a', '2027-02-22');
    const a2 = await alocar('G', 'Pronto', 'a', '2027-02-23');
    const p = await autorizar(a1, a2);
    expect((await conferirDesfazer(p.id, 'escalante')).status).toBe(403);
    await api.banco.query('update alocacao set guarnicao_id = null, funcao_id = null where id = $1', [a1]);
    expect(await (await conferirDesfazer(p.id)).json()).toEqual({ pode: false, motivo: 'Alguém mexeu num dos dois serviços depois da permuta. Não dá para desfazer.' });
  });
});

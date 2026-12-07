import type { EscalaDoMes, LinhaGuarnicao, OpcoesDeTroca, Permuta, VersaoSalva } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { diferencasDeVersao } from '../src/cadastros/guarnicoes-regras.ts';
import { cabeMaisUm } from '../src/escala/alocacoes.ts';
import { vagasDoMes } from '../src/escala/ordem.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.134, item 138: a função "sem limite" (`maximo` nulo). Cenário fictício (D7), dezembro de 2026: escala Ordinário com o Pronto A (08–20) e as guarnições Expediente (Chefe 1–1 e Auxiliar 1–sem limite),
// Oito (Combatente 1–8), Reserva (Combatente 1–1) e Livre (Motorista CNH D 1–sem limite, para a permuta). Cada teste usa os seus dias.
fixarHoje();

let api: ApiDeTeste;
let escala: string;
let chefe: string;
let auxiliar: string;
let combatente: string;
let motorista: string;
let expediente: string;
let oito: string;
let reserva: string;
let livre: string;
let turnoA: string;
let pronto: string;
const militar: Record<string, string> = {};
const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const FAIXA_A = { inicio: '08:00', fim: '20:00' };
const um = { minimo: 1, maximo: 1 };

const guarnicao = async (nome: string, composicao: unknown[]): Promise<string> => {
  const r = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, { nome, vigencia: '2026-12', versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao } });
  expect(r.status, await r.clone().text()).toBe(201);
  return (await r.json()).id;
};
const escalar = (nome: string, data: string, guarnicaoId: string, funcaoId: string) =>
  api.pedir('escalante', 'POST', `/api/escalas/${escala}/alocacoes`, { militarId: militar[nome], data, turnoId: turnoA, guarnicaoId, funcaoId });
const alocar = (nome: string, data: string, guarnicaoId: string | null, funcaoId: string | null) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, servico_id: pronto, turno_id: turnoA, data, guarnicao_id: guarnicaoId, funcao_id: funcaoId, origem: 'manual' });
const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;

beforeAll(async () => {
  api = await montarApi();
  chefe = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Chefe' });
  auxiliar = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Auxiliar' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  pronto = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
  turnoA = await inserir(api.banco, 'turno', { servico_id: pronto, letra: 'A', ...FAIXA_A });
  expediente = await guarnicao('Expediente', [{ funcaoId: chefe, ...um, cnhExigida: null }, { funcaoId: auxiliar, minimo: 1, maximo: null, cnhExigida: null }]);
  oito = await guarnicao('Oito', [{ funcaoId: combatente, minimo: 1, maximo: 8, cnhExigida: null }]);
  reserva = await guarnicao('Reserva', [{ funcaoId: combatente, ...um, cnhExigida: null }]);
  livre = await guarnicao('Livre', [{ funcaoId: motorista, minimo: 1, maximo: null, cnhExigida: 'D' }]);
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [pronto] })).status).toBe(200);
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/2026-12`, { itens: [expediente, oito, reserva, livre].map((guarnicaoId) => ({ guarnicaoId, ...FAIXA_A })) })).status).toBe(200);
  const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const equipe = await inserir(api.banco, 'equipe', { unidade_id: api.ids.secao, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
  let seq = 0;
  for (const nome of ['CH', ...Array.from({ length: 10 }, (_, i) => `AUX${i + 1}`), ...Array.from({ length: 9 }, (_, i) => `CB${i + 1}`), 'RES', 'RES2', 'MOT1', 'MOT2', 'D', 'MOT3']) {
    seq++;
    const comCnh = nome.startsWith('MOT');
    militar[nome] = await inserir(api.banco, 'militar', { matricula: `10${String(3000 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: sd, nome_guerra: nome, motorista: comCnh, cnh: comCnh ? ['D'] : [] });
    await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, equipe_id: equipe, jornada: 'pronto', desde: '2026-10-01' });
  }
});
afterAll(async () => {
  await api.fechar();
});

describe('cabeMaisUm', () => {
  it('sem limite sempre cabe mais um; com limite, só enquanto há lugar', () => {
    expect([cabeMaisUm(0, null), cabeMaisUm(9, null), cabeMaisUm(500, null)]).toEqual([true, true, true]);
    expect([cabeMaisUm(0, 3), cabeMaisUm(2, 3), cabeMaisUm(3, 3), cabeMaisUm(4, 3), cabeMaisUm(0, 0)]).toEqual([true, true, false, false, false]);
  });
});

describe('o contrato e o cadastro da composição', () => {
  it('grava e lê a composição com máximo nulo; a lista da guarnição diz "sem limite" (máximo nulo) em vez de somar', async () => {
    const id = await guarnicao('Com sem limite', [{ funcaoId: chefe, ...um, cnhExigida: null }, { funcaoId: auxiliar, minimo: 2, maximo: null, cnhExigida: null }]);
    const ficha = (await (await api.pedir('escalante', 'GET', `/api/guarnicoes/${id}`)).json()) as { versoes: VersaoSalva[] };
    expect(ficha.versoes[0]!.composicao).toEqual([
      { funcaoId: chefe, funcao: 'Chefe', minimo: 1, maximo: 1, cnhExigida: null },
      { funcaoId: auxiliar, funcao: 'Auxiliar', minimo: 2, maximo: null, cnhExigida: null },
    ]);
    const lista = (await (await api.pedir('escalante', 'GET', `${secao()}/guarnicoes?mes=2026-12`)).json()) as LinhaGuarnicao[];
    expect(lista.find((g) => g.id === id)).toMatchObject({ minimo: 3, maximo: null });
    expect(lista.find((g) => g.id === oito)).toMatchObject({ minimo: 1, maximo: 8 });
  });

  it('o máximo em número continua conferido contra o mínimo; só o nulo escapa', async () => {
    const r = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, { nome: 'Errada', vigencia: '2026-12', versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: chefe, minimo: 2, maximo: 1, cnhExigida: null }] } });
    expect(r.status).toBe(400);
  });

  it('o histórico diz "máximo 4 → sem limite" e o inverso', () => {
    const versao = (maximo: number | null): VersaoSalva => ({ vigencia: '2026-12', viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: auxiliar, funcao: 'Auxiliar', minimo: 1, maximo, cnhExigida: null }] });
    expect(diferencasDeVersao(versao(4), versao(null))).toEqual(['Auxiliar: máximo 4 → sem limite']);
    expect(diferencasDeVersao(versao(null), versao(4))).toEqual(['Auxiliar: máximo sem limite → 4']);
    expect(diferencasDeVersao(versao(null), versao(null))).toEqual([]);
  });
});

describe('a pré-escala', () => {
  it('gera só as vagas do mínimo na função sem limite; as com máximo seguem até o máximo', () => {
    const vagas = vagasDoMes([
      { guarnicaoId: 'g1', guarnicao: 'Expediente', prioridade: 1, composicao: [{ funcaoId: 'f1', funcao: 'Chefe', minimo: 1, maximo: 1 }, { funcaoId: 'f2', funcao: 'Auxiliar', minimo: 2, maximo: null }] },
      { guarnicaoId: 'g2', guarnicao: 'Oito', prioridade: 2, composicao: [{ funcaoId: 'f3', funcao: 'Combatente', minimo: 1, maximo: 3 }] },
    ]);
    expect(vagas.map((v) => [v.funcao, v.vaga, v.obrigatoria])).toEqual([
      ['Chefe', 1, true], ['Auxiliar', 1, true], ['Auxiliar', 2, true], ['Combatente', 1, true], ['Combatente', 2, false], ['Combatente', 3, false],
    ]);
  });
});

// Review Focus 2: o 9º militar numa função sem limite é aceito (gravação, troca, movimento e permuta); numa de máximo 8, o 9º continua recusado
describe('a função sem limite aceita o 9º militar; a de máximo 8 recusa', () => {
  it('a gravação: nove auxiliares no Expediente (sem limite) são 201 cada; o 9º combatente na guarnição de máximo 8 é 409', async () => {
    const d = dia(10);
    expect((await escalar('CH', d, expediente, chefe)).status).toBe(201);
    for (let i = 1; i <= 9; i++) expect((await escalar(`AUX${i}`, d, expediente, auxiliar)).status, `AUX${i}`).toBe(201);
    const n = (await api.banco.query<{ n: number }>('select count(*)::int as n from alocacao where data = $1::date and funcao_id = $2', [d, auxiliar])).rows[0]!.n;
    expect(n).toBe(9);
    // a função com máximo continua com o teto
    for (let i = 1; i <= 8; i++) expect((await escalar(`CB${i}`, d, oito, combatente)).status, `CB${i}`).toBe(201);
    const nono = await escalar('CB9', d, oito, combatente);
    expect(nono.status).toBe(409);
    expect(await erro(nono)).toBe('A função Combatente já está completa nesta guarnição.');
    // e o chefe, de máximo 1, também
    expect(await erro(await escalar('AUX10', d, expediente, chefe))).toBe('A função Chefe já está completa nesta guarnição.');
  });

  it('a troca: a função sem limite aparece entre as vagas livres mesmo com nove; a completa de máximo 8 não', async () => {
    const d = dia(11);
    for (let i = 1; i <= 9; i++) await alocar(`AUX${i}`, d, expediente, auxiliar);
    for (let i = 1; i <= 8; i++) await alocar(`CB${i}`, d, oito, combatente);
    const meu = await alocar('RES', d, reserva, combatente);
    const o = (await (await api.pedir('escalante', 'GET', `/api/alocacoes/${meu}/trocas`)).json()) as OpcoesDeTroca;
    const vagas = o.vagas.map((v) => [v.guarnicao, v.funcao]);
    expect(vagas).toContainEqual(['Expediente', 'Auxiliar']);
    expect(vagas).not.toContainEqual(['Oito', 'Combatente']);
  });

  it('o movimento: pôr o 10º auxiliar na função sem limite é 200; pôr o 9º na de máximo 8 é 409 e nada muda', async () => {
    const d = dia(12);
    for (let i = 1; i <= 9; i++) await alocar(`AUX${i}`, d, expediente, auxiliar);
    for (let i = 1; i <= 8; i++) await alocar(`CB${i}`, d, oito, combatente);
    const solto = await alocar('AUX10', d, null, null);
    const cheio = await alocar('CB9', d, null, null);
    const mover = (alocacaoId: string, guarnicaoId: string, funcaoId: string) => api.pedir('escalante', 'POST', '/api/alocacoes/movimentos', { movimentos: [{ alocacaoId, de: null, para: { guarnicaoId, funcaoId } }] });
    expect((await mover(solto, expediente, auxiliar)).status).toBe(200);
    const r = await mover(cheio, oito, combatente);
    expect(r.status).toBe(409);
    expect(await erro(r)).toBe('A função Combatente já está completa nesta guarnição.');
    expect((await api.banco.query<{ guarnicao_id: string | null }>('select guarnicao_id from alocacao where id = $1', [cheio])).rows[0]!.guarnicao_id).toBeNull();
  });

  it('a permuta: desfazer devolve o motorista à função sem limite mesmo com outro já nela', async () => {
    expect((await api.pedir('admin', 'POST', `${secao()}/parametros`, { chave: 'PERMUTA_FUNCOES_DIFERENTES', valor: 'true', vigencia: '2026-12' })).status).toBe(201);
    const a1 = await alocar('D', dia(14), reserva, combatente);
    const a2 = await alocar('MOT1', dia(15), livre, motorista);
    const registrada = await api.pedir('gestorGb', 'POST', '/api/permutas', { alocacaoA: a1, alocacaoB: a2, motivo: 'Troca combinada entre os dois', comoGestor: 'autorizar' });
    expect(registrada.status, await registrada.clone().text()).toBe(201);
    const p = (await registrada.json()) as Permuta;
    // quem entrou no lugar do motorista não podia ocupá-lo (sem a CNH): a vaga dele ficou livre, e outro motorista a ocupou no mesmo dia
    await alocar('MOT2', dia(15), livre, motorista);
    const conferir = await api.pedir('gestorGb', 'POST', `/api/permutas/${p.id}/desfazer/conferir`, {});
    expect([conferir.status, await conferir.json()]).toEqual([200, { pode: true, motivo: null }]);
    expect((await api.pedir('gestorGb', 'POST', `/api/permutas/${p.id}/desfazer`, {})).status).toBe(200);
  });
});

// a revisão final: a conta da leitura da Escala do mês com a função sem limite (Review Focus 1 do lado da API)
describe('a leitura da Escala do mês com a função sem limite', () => {
  it('a guarnição está completa pelo mínimo, a função traz o máximo nulo e o resumo conta todos os ocupantes', async () => {
    const r = await api.pedir('escalante', 'GET', `/api/escalas/${escala}/mes/2026-12`);
    expect(r.status).toBe(200);
    const e = (await r.json()) as EscalaDoMes;
    const cards = e.dias.flatMap((d) => d.faixas.flatMap((f) => f.guarnicoes));
    // o dia 10 tem o chefe e nove auxiliares no Expediente (a gravação, acima): o mínimo está cumprido, e o resto é o escalante quem acrescentou
    const doDia = e.dias.find((d) => d.data === dia(10))!.faixas.flatMap((f) => f.guarnicoes).find((g) => g.guarnicaoId === expediente)!;
    const aux = doDia.funcoes.find((f) => f.funcao === 'Auxiliar')!;
    expect([aux.maximo, aux.ocupantes.length, doDia.completa, doDia.faltam]).toEqual([null, 9, true, []]);
    // a função sem limite preenche tudo o que tem: o resumo é a soma dos ocupantes, com ou sem teto
    const ocupantes = cards.reduce((n, g) => n + g.funcoes.reduce((m, f) => m + f.ocupantes.length, 0), 0);
    expect(e.resumo.preenchidas).toBe(ocupantes);
  });
});

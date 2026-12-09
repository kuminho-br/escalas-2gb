import { diasDoMes } from 'dominio';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { choqueDoLancamento } from '../src/escala/choque-do-lancamento.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 6.147 (item 90): a emenda proibida pelo parâmetro "Permitir PJES antes do Pronto ou do Saldo?" vale pelo serviço que já está lançado, na unidade e no mês dele:
//  - ao lançar, o serviço novo não conta: vale o parâmetro de cada serviço já lançado com que ele emenda;
//  - na Grade e no painel do dia (os dois já lançados), vale o do que foi lançado primeiro (a auditoria diz); sem registro de um deles, vale o do PJES.
// Cenário fictício (D7): o PJES (Bioma, 19h às 7h) da noite do último dia do mês 1 termina às 7h do dia 1 do mês 2, quando o Pronto (7h às 19h) começa. Mês 1: "Sim"; mês 2: "Não".
let api: ApiDeTeste;
let outraSecao: string;
let escalaId: string;
const servico: Record<string, { id: string; turno: string }> = {};
const doOutra: { id: string; turno: string } = { id: '', turno: '' };
const militar: Record<string, string> = {};
const secao = () => `/api/unidades/${api.ids.secao}`;
const EMENDA_PROIBIDA = 'O PJES termina na hora em que o outro serviço começa, e a unidade não permite emendar';
const proximoMes = (mes: string, n = 1) => {
  let [a, m] = mes.split('-').map(Number) as [number, number];
  for (let i = 0; i < n; i++) [a, m] = m === 12 ? [a + 1, 1] : [a, m + 1];
  return `${a}-${String(m).padStart(2, '0')}`;
};
const mes1 = proximoMes(hojeRecife().slice(0, 7));
const mes2 = proximoMes(mes1);
const ultimoDoMes1 = diasDoMes(mes1).at(-1)!;
const primeiroDoMes2 = `${mes2}-01`;

let seq = 0;
const criarMilitar = async (nome: string) => {
  seq++;
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  militar[nome] = await inserir(api.banco, 'militar', { matricula: `100${750 + seq}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: true, de_teste: true });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
};
// lançar direto no banco (a Grade lê o que está gravado, na ordem em que foi gravado: a auditoria guarda a ordem)
const alocar = (nome: string, servicoNome: 'Bioma' | 'Pronto', data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escalaId, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]!.turno, data, origem: 'manual' });
const alocarNaOutra = (nome: string, data: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: null, unidade_id: outraSecao, servico_id: doOutra.id, turno_id: doOutra.turno, data, origem: 'pre_escala' });
const escalar = (nome: string, servicoNome: 'Bioma' | 'Pronto', data: string) =>
  api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar[nome], data, turnoId: servico[servicoNome]!.turno, guarnicaoId: null, funcaoId: null });
const parametro = async (unidade: string, valor: 'true' | 'false', vigencia: string) =>
  expect((await api.pedir('admin', 'POST', `/api/unidades/${unidade}/parametros`, { chave: 'PERMITIR_PJES_ANTES_DO_PRONTO', valor, vigencia })).status).toBe(201);

type Grade = { grupos: { linhas: { militarId: string; paresDeChoque: { de: string; ate: string }[]; choques: string[] }[] }[] };
const linhaDaGrade = async (nome: string, mes: string) => {
  const g = (await (await api.pedir('escalante', 'GET', `${secao()}/grade/${mes}`)).json()) as Grade;
  return g.grupos.flatMap((x) => x.linhas).find((l) => l.militarId === militar[nome])!;
};
const temOPar = (l: { paresDeChoque: { de: string; ate: string }[] }) => l.paresDeChoque.some((p) => p.de === ultimoDoMes1 && p.ate === primeiroDoMes2);

beforeAll(async () => {
  api = await montarApi();
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  for (const [nome, tipo, inicio, fim] of [['Bioma', 'pjes', '19:00', '07:00'], ['Pronto', 'ordinario', '07:00', '19:00']] as const) {
    const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B' });
    servico[nome] = { id, turno: await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', inicio, fim }) };
  }
  doOutra.id = await inserir(api.banco, 'servico', { unidade_id: outraSecao, nome: 'Plantão', tipo: 'ordinario', cor: '#1F6F8B', sem_escala: true });
  doOutra.turno = await inserir(api.banco, 'turno', { servico_id: doOutra.id, letra: 'A', inicio: '07:00', fim: '19:00' });
  escalaId = ((await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: [servico.Bioma!.id, servico.Pronto!.id] })).status).toBe(200);
  // a cota do PJES no mês 1 (escalar PJES confere a cota)
  expect((await api.pedir('escalante', 'POST', `${secao()}/cotas`, { mes: mes1, servicoId: servico.Bioma!.id, quantidade: 50, prioridade: 1 })).status).toBe(201);
  // 1ª SB: "Sim" no mês 1 e "Não" no mês 2. 2ª SB: "Não" nos dois (o caso das duas unidades usa o mês 1)
  await parametro(api.ids.secao, 'true', mes1);
  await parametro(api.ids.secao, 'false', mes2);
  await parametro(outraSecao, 'false', mes1);
  for (const n of ['A1', 'A2', 'G1', 'G2', 'U1', 'U2', 'U3', 'U4', 'V1', 'V2']) await criarMilitar(n);
});
afterAll(async () => {
  await api.fechar();
});

describe('o parâmetro vale pelo serviço já lançado, e o serviço novo não conta (item 90, Review Focus 1)', () => {
  it('o Pronto de 01/mês 2 já lançado (mês 2: Não) e o PJES de 31/mês 1 (mês 1: Sim): lançar o PJES é recusado', async () => {
    await alocar('A1', 'Pronto', primeiroDoMes2);
    const r = await escalar('A1', 'Bioma', ultimoDoMes1);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(EMENDA_PROIBIDA);
    expect((await api.banco.query('select 1 from alocacao where militar_id = $1 and data = $2::date', [militar.A1, ultimoDoMes1])).rows).toHaveLength(0);
  });

  it('o PJES de 31/mês 1 já lançado (mês 1: Sim) e o Pronto de 01/mês 2 (mês 2: Não): lançar o Pronto é aceito', async () => {
    await alocar('A2', 'Bioma', ultimoDoMes1);
    const r = await escalar('A2', 'Pronto', primeiroDoMes2);
    expect(r.status, JSON.stringify(await r.clone().json())).toBe(201);
  });
});

describe('a Grade mostra o que o lançamento fez: vale o parâmetro do serviço lançado primeiro (item 90)', () => {
  it('o PJES lançado primeiro (mês 1: Sim): sem emenda na Grade, nos dois meses', async () => {
    await alocar('G1', 'Bioma', ultimoDoMes1);
    await alocar('G1', 'Pronto', primeiroDoMes2);
    for (const mes of [mes1, mes2]) expect(temOPar(await linhaDaGrade('G1', mes)), mes).toBe(false);
    // e o painel do dia do Pronto também não fala de emenda
    const painel = await (await api.pedir('escalante', 'GET', `${secao()}/grade/${mes2}/militares/${militar.G1}/dias/${primeiroDoMes2}`)).json();
    expect((painel as { choques: string[] }).choques).toEqual([]);
  });

  it('o Pronto lançado primeiro (mês 2: Não): a emenda aparece na Grade, nos dois meses, e no painel do dia', async () => {
    await alocar('G2', 'Pronto', primeiroDoMes2);
    await alocar('G2', 'Bioma', ultimoDoMes1);
    for (const mes of [mes1, mes2]) expect(temOPar(await linhaDaGrade('G2', mes)), mes).toBe(true);
    const painel = await (await api.pedir('escalante', 'GET', `${secao()}/grade/${mes2}/militares/${militar.G2}/dias/${primeiroDoMes2}`)).json();
    expect((painel as { choques: string[] }).choques).toEqual([expect.stringMatching(/^Emenda proibida: Bioma A .* termina quando Pronto A .* começa, e a unidade não permite emendar$/)]);
  });
});

describe('o militar escalado em duas unidades com o parâmetro diferente: pela unidade do serviço já lançado (Review Focus 2)', () => {
  // 1ª SB: Sim no mês 1; 2ª SB: Não no mês 1. O PJES (Bioma) é da 1ª SB; o Plantão (ordinário), da 2ª SB. Os dois do mesmo dia: a noite do dia 10 do mês 1 e a manhã do dia 11
  const noite = `${mes1}-10`;
  const manha = `${mes1}-11`;
  const lancamento = (nome: string, unidadeId: string, turnoId: string, data: string) => choqueDoLancamento(api.banco, { unidadeId, militarId: militar[nome]!, data, turnoId, usuarioId: api.usuarios.gestorGb, hoje: hojeRecife() });

  it('o Pronto da 2ª SB (Não) já lançado: lançar o PJES na 1ª SB (Sim) é recusado, porque vale o da 2ª SB', async () => {
    await alocarNaOutra('U1', manha);
    const choque = await lancamento('U1', api.ids.secao, servico.Bioma!.turno, noite);
    expect(choque?.motivo).toBe(EMENDA_PROIBIDA);
  });

  it('o PJES da 1ª SB (Sim) já lançado: lançar o Pronto na 2ª SB (Não) é aceito, porque vale o da 1ª SB', async () => {
    await alocar('U2', 'Bioma', noite);
    expect(await lancamento('U2', outraSecao, doOutra.turno, manha)).toBeNull();
  });

  it('a Grade da 1ª SB, com os dois lançados: vale o do que foi lançado primeiro (o PJES da 1ª SB, Sim: sem emenda; o Pronto da 2ª SB primeiro, Não: emenda)', async () => {
    await alocar('U3', 'Bioma', noite);
    await alocarNaOutra('U3', manha);
    const sem = await linhaDaGrade('U3', mes1);
    expect(sem.paresDeChoque.some((p) => p.de === noite && p.ate === manha)).toBe(false);
    await alocarNaOutra('U4', manha);
    await alocar('U4', 'Bioma', noite);
    const com = await linhaDaGrade('U4', mes1);
    expect(com.paresDeChoque.some((p) => p.de === noite && p.ate === manha)).toBe(true);
  });
});

describe('sem registro de um deles na auditoria, vale o parâmetro do PJES (item 90)', () => {
  it('um serviço lançado sem passar pelo gatilho da auditoria: vale o do PJES (mês 1: Sim, sem emenda; mês 2: Não, com emenda)', async () => {
    // a auditoria é imutável e todo lançamento a grava: para ter um sem registro, o gatilho é desligado só neste lançamento (replica)
    const semRegistro = (nome: string, servicoNome: 'Bioma' | 'Pronto', data: string) =>
      api.banco.transacao(async (tx) => {
        await tx.query("set local session_replication_role = 'replica'");
        await tx.query('insert into alocacao (militar_id, escala_id, servico_id, turno_id, data, origem, unidade_id) values ($1, $2, $3, $4, $5::date, $6, $7)', [militar[nome], escalaId, servico[servicoNome]!.id, servico[servicoNome]!.turno, data, 'manual', api.ids.secao]);
      });
    // V1: o PJES (mês 1, Sim) lançado com registro, o Pronto (mês 2) sem registro: vale o do PJES, Sim: sem emenda
    await alocar('V1', 'Bioma', ultimoDoMes1);
    await semRegistro('V1', 'Pronto', primeiroDoMes2);
    expect(temOPar(await linhaDaGrade('V1', mes1))).toBe(false);
    // V2: o Pronto (mês 2, Não) lançado com registro, e o PJES sem registro: vale o do PJES, Sim: sem emenda (o lançado primeiro, o Pronto, não decide: falta o registro do outro)
    await alocar('V2', 'Pronto', primeiroDoMes2);
    await semRegistro('V2', 'Bioma', ultimoDoMes1);
    expect(temOPar(await linhaDaGrade('V2', mes1))).toBe(false);
  });
});

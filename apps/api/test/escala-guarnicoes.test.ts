import type { EscalaDoMes } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MSG_ESCOLHA_A_GUARNICAO } from '../src/cadastros/guarnicoes-da-unidade.ts';
import { hojeRecife } from '../src/datas.ts';
import { inserir } from './banco-teste.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';

// 9.1.2: duas guarnições do mesmo modelo na mesma faixa (ABT - SEDE e ABT - QCG, do modelo ABT). Um militar posto na SEDE fecha a função só dela; a QCG continua com a vaga aberta. O acúmulo, a remoção e o "Desfazer"
// guardam a guarnição. As telas ainda não escolhem a guarnição (9.1.3 e 9.1.4): aqui a escolha vem no corpo. Cenário fictício (D7): faixa 08h às 20h; ABT com Chefe 1–1 e Motorista 1–1.
let api: ApiDeTeste;
let escalaId: string;
let abt: string;
let chefe: string;
let motorista: string;
let pronto: string;
let turnoA: string;
let posto: string;
let equipe: string;
let sede: string;
let qcg: string;
const militar: Record<string, string> = {};
const atual = hojeRecife().slice(0, 7);
const dia = (n: number) => `${atual}-${String(n).padStart(2, '0')}`;
const FAIXA = { inicio: '08:00', fim: '20:00' };
const secao = () => `/api/unidades/${api.ids.secao}`;

const escalar = (nome: string, data: string, guarnicaoId: string | undefined, funcaoId: string) =>
  api.pedir('escalante', 'POST', `/api/escalas/${escalaId}/alocacoes`, { militarId: militar[nome], data, turnoId: turnoA, modeloId: abt, ...(guarnicaoId ? { guarnicaoId } : {}), funcaoId });
const alocacaoDe = async (nome: string, data: string) => (await api.banco.query<{ id: string }>('select id from alocacao where militar_id = $1 and data = $2::date and escala_id = $3', [militar[nome], data, escalaId])).rows[0]!.id;
const guarnicaoDaAlocacao = async (nome: string, data: string) => (await api.banco.query<{ g: string | null }>('select guarnicao_id as g from alocacao where militar_id = $1 and data = $2::date and escala_id = $3', [militar[nome], data, escalaId])).rows[0]!.g;

let seq = 0;
async function criarMilitar(nome: string, cnh: string[] = []) {
  seq++;
  const id = await inserir(api.banco, 'militar', { matricula: `13${String(8000 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, motorista: cnh.length > 0, cnh });
  militar[nome] = id;
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, equipe_id: equipe, jornada: 'pronto', desde: `${atual}-01` });
}

beforeAll(async () => {
  api = await montarApi();
  chefe = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Chefe' });
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  equipe = await inserir(api.banco, 'equipe', { unidade_id: api.ids.secao, nome: 'Alfa', tipo: 'pronto', posicao_ciclo: 1 });
  posto = await inserir(api.banco, 'posto_grad', { sigla: 'SD-GU', nome: 'Soldado GU', ordem: 941 });
  const s = (await (await api.pedir('escalante', 'POST', `${secao()}/servicos`, { nome: 'Pronto', tipo: 'ordinario', operacao: null, rotuloImpressao: null, cor: '#2F8F5B' })).json()) as { id: string };
  pronto = s.id;
  turnoA = (await (await api.pedir('escalante', 'POST', `/api/servicos/${pronto}/turnos`, { letra: 'A', ...FAIXA })).json()).turnos[0].id;
  abt = (
    await (
      await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
        nome: 'ABT', vigencia: atual,
        versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: chefe, minimo: 1, maximo: 1, cnhExigida: null }, { funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: null }] },
      })
    ).json()
  ).id as string;
  escalaId = ((await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()) as { id: string }).id;
  await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/servicos`, { servicoIds: [pronto] });
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escalaId}/vinculos/${atual}`, { itens: [{ modeloId: abt, ...FAIXA }] })).status).toBe(200);
  for (const nome of ['SEDE1', 'SEDE2', 'QCG1', 'QCG2', 'UNICA', 'ACUM']) await criarMilitar(nome);
  // as duas guarnições do modelo na unidade
  sede = await inserir(api.banco, 'guarnicao', { modelo_id: abt, unidade_id: api.ids.secao, nome: 'ABT - SEDE' });
  qcg = await inserir(api.banco, 'guarnicao', { modelo_id: abt, unidade_id: api.ids.secao, nome: 'ABT - QCG' });
});
afterAll(async () => {
  await api.fechar();
});

describe('duas guarnições do mesmo modelo na mesma faixa', () => {
  it('sem dizer a guarnição, com duas ativas, escalar recusa com a frase de escolher e nada é gravado', async () => {
    const r = await escalar('SEDE1', dia(3), undefined, chefe);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe(MSG_ESCOLHA_A_GUARNICAO);
    expect((await api.banco.query('select 1 from alocacao where militar_id = $1', [militar.SEDE1])).rows).toHaveLength(0);
  });

  it('o militar posto na SEDE fecha a função só dela: a QCG continua com a vaga aberta', async () => {
    expect((await escalar('SEDE1', dia(5), sede, chefe)).status).toBe(201);
    expect(await guarnicaoDaAlocacao('SEDE1', dia(5))).toBe(sede);
    // o segundo chefe na SEDE não cabe (Chefe 1–1)…
    const cheia = await escalar('SEDE2', dia(5), sede, chefe);
    expect(cheia.status).toBe(409);
    expect((await cheia.json()).erro).toBe('A função Chefe já está completa nesta guarnição.');
    // …e na QCG cabe
    expect((await escalar('QCG1', dia(5), qcg, chefe)).status).toBe(201);
    expect(await guarnicaoDaAlocacao('QCG1', dia(5))).toBe(qcg);
    // cada uma fecha a sua: a QCG agora está completa no chefe
    expect((await escalar('QCG2', dia(5), qcg, chefe)).status).toBe(409);
  });

  it('a guarnição dada tem de ser do modelo e da unidade, e estar ativa', async () => {
    const outroModelo = await inserir(api.banco, 'modelo_guarnicao', { unidade_id: api.ids.secao, nome: 'ACO GU2' });
    const deOutroModelo = await inserir(api.banco, 'guarnicao', { modelo_id: outroModelo, unidade_id: api.ids.secao, nome: 'ACO GU2' });
    const r = await escalar('UNICA', dia(6), deOutroModelo, chefe);
    expect(r.status).toBe(409);
    expect((await r.json()).erro).toBe('Esta guarnição não é deste modelo.');
    const desativada = await inserir(api.banco, 'guarnicao', { modelo_id: abt, unidade_id: api.ids.secao, nome: 'ABT - antiga', ativa: false });
    const r2 = await escalar('UNICA', dia(6), desativada, chefe);
    expect(r2.status).toBe(409);
    expect((await r2.json()).erro).toBe('Esta guarnição está desativada.');
  });
});

describe('acúmulo, remoção e "Desfazer" guardam a guarnição', () => {
  it('quem acumula a função da QCG acumula nela; a remoção guarda a guarnição do acúmulo (inclusive no jsonb) e o "Desfazer" devolve às mesmas', async () => {
    expect((await escalar('ACUM', dia(8), sede, motorista)).status).toBe(201);
    const id = await alocacaoDe('ACUM', dia(8));
    // acumular sem dizer a guarnição, com duas ativas: recusa
    const recusa = await api.pedir('escalante', 'POST', `/api/alocacoes/${id}/acumulos`, { modeloId: abt, funcaoId: chefe });
    expect(recusa.status).toBe(409);
    expect((await recusa.json()).erro).toBe(MSG_ESCOLHA_A_GUARNICAO);
    // na QCG
    expect((await api.pedir('escalante', 'POST', `/api/alocacoes/${id}/acumulos`, { modeloId: abt, guarnicaoId: qcg, funcaoId: chefe })).status).toBe(201);
    expect((await api.banco.query<{ g: string }>('select guarnicao_id as g from alocacao_acumulo where alocacao_id = $1', [id])).rows).toEqual([{ g: qcg }]);
    // o mesmo acúmulo de novo (mesma guarnição e função) é o "já ocupa"; na SEDE é outra vaga, que a SEDE não tem livre? (o chefe dela é o militar da SEDE do dia 5: no dia 8 está livre)
    expect((await api.pedir('escalante', 'POST', `/api/alocacoes/${id}/acumulos`, { modeloId: abt, guarnicaoId: qcg, funcaoId: chefe })).status).toBe(409);

    const removida = await api.pedir('escalante', 'DELETE', `/api/alocacoes/${id}`);
    expect(removida.status).toBe(200);
    const remocao = (await api.banco.query<{ id: string; g: string; acumulos: unknown[] }>('select id, guarnicao_id as g, acumulos from remocao where militar_id = $1', [militar.ACUM])).rows[0]!;
    expect(remocao.g).toBe(sede);
    expect(remocao.acumulos).toEqual([{ modeloId: abt, guarnicaoId: qcg, funcaoId: chefe }]);
    const desfeita = await api.pedir('escalante', 'POST', `/api/remocoes/${remocao.id}/desfazer`);
    expect(desfeita.status).toBe(200);
    expect(await guarnicaoDaAlocacao('ACUM', dia(8))).toBe(sede);
    expect((await api.banco.query<{ g: string }>('select x.guarnicao_id as g from alocacao_acumulo x join alocacao a on a.id = x.alocacao_id where a.militar_id = $1', [militar.ACUM])).rows).toEqual([{ g: qcg }]);
  });

  it('o acúmulo tirado à mão guarda a guarnição no "retirado"', async () => {
    const id = await alocacaoDe('ACUM', dia(8));
    const acumulo = (await api.banco.query<{ id: string }>('select id from alocacao_acumulo where alocacao_id = $1', [id])).rows[0]!.id;
    expect((await api.pedir('escalante', 'DELETE', `/api/acumulos/${acumulo}`)).status).toBe(200);
    expect((await api.banco.query<{ g: string }>('select guarnicao_id as g from alocacao_acumulo_retirado where alocacao_id = $1', [id])).rows).toEqual([{ g: qcg }]);
  });
});

describe('a leitura do mês segue por modelo (a tela ainda não separa as guarnições)', () => {
  it('o mês abre com as duas guarnições do modelo num cartão só, com os ocupantes das duas', async () => {
    const r = await api.pedir('escalante', 'GET', `/api/escalas/${escalaId}/mes/${atual}`);
    expect(r.status).toBe(200);
    const mes: EscalaDoMes = await r.json();
    const faixa = mes.dias[4]!.faixas.find((f) => f.inicio === FAIXA.inicio)!;
    expect(faixa.guarnicoes).toHaveLength(1);
    expect(faixa.guarnicoes[0]!.funcoes.find((f) => f.funcao === 'Chefe')!.ocupantes.map((o) => o.nomeGuerra).sort()).toEqual(['QCG1', 'SEDE1']);
  });
});

describe('a meta e a função padrão gravam a guarnição', () => {
  it('a meta grava a guarnição de cada modelo; com duas ativas recusa com a frase, e desativando a QCG a SEDE vale', async () => {
    const d = dia(20);
    const recusada = await api.pedir('admin', 'PUT', `${secao()}/meta-do-dia/${d}`, { guarnicoes: [abt] });
    expect(recusada.status).toBe(409);
    expect((await recusada.json()).erro).toBe(MSG_ESCOLHA_A_GUARNICAO);
    await api.banco.query('update guarnicao set ativa = false where id = $1', [qcg]);
    try {
      const r = await api.pedir('admin', 'PUT', `${secao()}/meta-do-dia/${d}`, { guarnicoes: [abt] });
      expect(r.status).toBe(200);
      expect((await r.json()).guarnicoes).toEqual([{ modeloId: abt, nome: 'ABT', guarnicaoId: sede, guarnicaoNome: 'ABT - SEDE' }]);
      expect((await api.banco.query<{ g: string }>('select i.guarnicao_id as g from meta_dia_item i join meta_dia m on m.id = i.meta_dia_id where m.unidade_id = $1 and m.data = $2::date', [api.ids.secao, d])).rows).toEqual([{ g: sede }]);
    } finally {
      await api.banco.query('update guarnicao set ativa = true where id = $1', [qcg]);
    }
  });

  it('a função padrão grava a guarnição que veio, e recusa no militar a que não é do modelo ou a escolha que falta', async () => {
    const mes = `${atual}`;
    const rota = `/api/escalas/${escalaId}/mes/${mes}/funcoes-padrao`;
    const corpo = (extra: Record<string, unknown>) => ({ padroes: [{ militarId: militar.UNICA, modeloId: abt, funcaoId: chefe, ...extra }] });
    const semEscolha = await api.pedir('escalante', 'PUT', rota, corpo({}));
    expect(semEscolha.status).toBe(400);
    expect((await semEscolha.json()).campos[militar.UNICA!]).toBe(MSG_ESCOLHA_A_GUARNICAO);
    const ok = await api.pedir('escalante', 'PUT', rota, corpo({ guarnicaoId: qcg }));
    expect(ok.status).toBe(200);
    expect((await api.banco.query<{ g: string; m: string }>('select guarnicao_id as g, modelo_id as m from funcao_padrao where militar_id = $1', [militar.UNICA])).rows).toEqual([{ g: qcg, m: abt }]);
  });
});


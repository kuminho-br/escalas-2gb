// 6.140.2: o mural de ofertas de permuta. Quem publica escolhe entre as respostas, e o aceite dele já está dado. Cenário fictício, dezembro de 2026 (o relógio fica em 8/12).
import type { Mural, Permuta } from 'contratos';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Consulta } from '../src/banco/banco.ts';
import { escolher as escolherNoMural, muralDoMilitar } from '../src/permutas/mural.ts';
import { inserir } from './banco-teste.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { fixarHoje } from './relogio-fixo.ts';

fixarHoje('2026-12-08');

let api: ApiDeTeste;
let escala: string;
let dosOficiais: string;
let abt: string;
let combatente: string;
let peixoto: Pessoa;
let ramalho: Pessoa;
let lima: Pessoa;
const servico: Record<string, { id: string; a: string; b?: string }> = {};
const dia = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const secao = () => `/api/unidades/${api.ids.secao}`;
const erro = async (r: Response) => ((await r.json()) as { erro: string }).erro;

const servicoComTurnos = async (nome: string, tipo: string, turnos: [string, string, string][]) => {
  const id = await inserir(api.banco, 'servico', { unidade_id: api.ids.secao, nome, tipo, cor: '#2F8F5B' });
  const ids: Record<string, string> = {};
  for (const [letra, inicio, fim] of turnos) ids[letra.toLowerCase()] = await inserir(api.banco, 'turno', { servico_id: id, letra, inicio, fim });
  servico[nome] = { id, a: ids.a!, b: ids.b };
};
const alocar = (quem: Pessoa, servicoNome: string, data: string, escalaId = escala) =>
  inserir(api.banco, 'alocacao', {
    militar_id: quem.militarId, escala_id: escalaId, servico_id: servico[servicoNome]!.id, turno_id: servico[servicoNome]!.a, data,
    guarnicao_id: escalaId === escala ? abt : null, funcao_id: escalaId === escala ? combatente : null, origem: 'manual',
  });
const limpar = () => api.banco.exec('delete from resposta_a_oferta; delete from oferta_de_permuta; delete from permuta_item; delete from permuta; delete from alocacao');

const publicar = (quem: Pessoa, alocacaoId: string, motivo = 'Aniversário de casamento.') => quem.pedir('POST', '/api/minhas-permutas/mural', { alocacaoId, motivo });
const oferta = async (quem: Pessoa, alocacaoId: string): Promise<string> => {
  const r = await publicar(quem, alocacaoId);
  expect(r.status, await r.clone().text()).toBe(201);
  return ((await r.json()) as { id: string }).id;
};
const mural = async (quem: Pessoa): Promise<Mural> => (await quem.pedir('GET', '/api/minhas-permutas/mural')).json();
const responder = (quem: Pessoa, ofertaId: string, alocacaoId: string) => quem.pedir('POST', `/api/minhas-permutas/mural/${ofertaId}/responder`, { alocacaoId });
const escolher = (quem: Pessoa, ofertaId: string, respostaId: string) => quem.pedir('POST', `/api/minhas-permutas/mural/${ofertaId}/escolher`, { respostaId });
const retirar = (quem: Pessoa, ofertaId: string) => quem.pedir('POST', `/api/minhas-permutas/mural/${ofertaId}/retirar`, {});
const respostaDe = async (publicador: Pessoa, quem: Pessoa) => (await mural(publicador)).minhas[0]!.respostas.find((r) => r.militar.id === quem.militarId)!.id;

beforeAll(async () => {
  api = await montarApi();
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  await servicoComTurnos('Pronto', 'ordinario', [['A', '08:00', '20:00'], ['B', '20:00', '08:00']]);
  await servicoComTurnos('JES', 'pjes', [['A', '08:00', '20:00']]);
  const g = await api.pedir('escalante', 'POST', `${secao()}/guarnicoes`, {
    nome: 'ABT', vigencia: '2026-11', versao: { viatura: null, tipoViatura: null, prioridade: null, ativa: true, composicao: [{ funcaoId: combatente, minimo: 1, maximo: 40, cnhExigida: null }] },
  });
  abt = (await g.json()).id;
  escala = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Ordinário' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.Pronto!.id, servico.JES!.id] })).status).toBe(200);
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/2026-12`, { itens: [{ guarnicaoId: abt, inicio: '08:00', fim: '20:00' }] })).status).toBe(200);
  dosOficiais = (await (await api.pedir('escalante', 'POST', `${secao()}/escalas`, { nome: 'Dos oficiais' })).json()).id as string;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${dosOficiais}/servicos`, { servicoIds: [servico.JES!.id] })).status).toBe(200);
  await api.banco.query("update escala set distribuicao = 'rodada_de_cotas' where id = $1", [dosOficiais]);
  for (const e of [escala, dosOficiais]) await inserir(api.banco, 'escala_estado', { escala_id: e, mes: '2026-12-01', estado: 'publicada' });
  peixoto = await entrarComo(api, { matricula: '101810-1', nome: 'PEIXOTO' });
  ramalho = await entrarComo(api, { matricula: '101811-2', nome: 'RAMALHO' });
  lima = await entrarComo(api, { matricula: '101812-3', nome: 'LIMA' });
  for (const p of [peixoto, ramalho, lima]) await inserir(api.banco, 'rastreio', { militar_id: p.militarId, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-10-01' });
});
beforeEach(limpar);
afterAll(async () => {
  await api.fechar();
});

describe('publicar', () => {
  it('publicar exige motivo e um serviço seu, de hoje em diante', async () => {
    const minha = await alocar(peixoto, 'Pronto', dia(10));
    expect((await publicar(peixoto, minha, '  a ')).status).toBe(400);
    expect((await publicar(ramalho, minha)).status).toBe(403);
    // 6.325 (M3): o mural tem a própria frase para o serviço que já passou
    expect(await erro(await publicar(peixoto, await alocar(peixoto, 'Pronto', dia(7))))).toBe('Serviço que já passou não vai ao mural.');
    expect(await erro(await publicar(peixoto, await alocar(peixoto, 'JES', dia(12), dosOficiais)))).toBe('Os serviços da escala dos oficiais não entram em permuta.');
    expect((await publicar(peixoto, minha)).status).toBe(201);
    expect(await erro(await publicar(peixoto, minha))).toBe('Este serviço já tem uma oferta no mural.');
  });

  it('o serviço que está numa permuta não vai ao mural', async () => {
    const minha = await alocar(peixoto, 'Pronto', dia(10));
    const dele = await alocar(ramalho, 'Pronto', dia(14));
    expect((await peixoto.pedir('POST', '/api/minhas-permutas', { minhaAlocacao: minha, alocacaoDoColega: dele, motivo: 'Consulta' })).status).toBe(201);
    expect(await erro(await publicar(peixoto, minha))).toBe('Este serviço já está numa permuta.');
  });
});

describe('quem vê e quem responde', () => {
  it('o mural mostra a oferta só a quem tem serviço que passa, e nunca a quem publicou', async () => {
    const minha = await alocar(peixoto, 'Pronto', dia(10));
    const doRamalho = await alocar(ramalho, 'Pronto', dia(14));
    // o PEIXOTO já está no JES do dia 12, no mesmo horário: o Pronto do LIMA não serve
    await alocar(lima, 'Pronto', dia(12));
    await alocar(peixoto, 'JES', dia(12));
    const o = await oferta(peixoto, minha);
    const dele = await mural(ramalho);
    expect(dele.ofertas.map((x) => [x.id, x.de.nome, x.motivo, x.servico.data, x.meus.map((s) => s.alocacaoId)])).toEqual([[o, 'SD PEIXOTO', 'Aniversário de casamento.', dia(10), [doRamalho]]]);
    expect(dele.ofertas[0]!.servico).toMatchObject({ servico: 'Pronto', inicio: '08:00', fim: '20:00', cor: '#2F8F5B', vaga: 'Combatente da ABT' });
    expect((await mural(lima)).ofertas).toEqual([]);
    const meu = await mural(peixoto);
    expect(meu.ofertas).toEqual([]);
    expect(meu.minhas.map((x) => [x.id, x.situacao, x.respostas.length, x.alcance])).toEqual([[o, 'aberta', 0, 1]]);
  });

  it('quem só tem serviço em outra unidade não vê a oferta, não responde e não escolhe nem retira', async () => {
    // uma unidade de baixo da seção, que usa a mesma escala (o banco só deixa a dona ou uma de baixo)
    const outra = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: '9ª Seção de Bombeiros', mae_id: api.ids.secao, desde: '2026-01-01' });
    const o = await oferta(peixoto, await alocar(peixoto, 'Pronto', dia(10)));
    const longe = await inserir(api.banco, 'alocacao', { militar_id: lima.militarId, escala_id: escala, unidade_id: outra, servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.a, data: dia(14), origem: 'manual' });
    expect((await mural(lima)).ofertas).toEqual([]);
    expect((await responder(lima, o, longe)).status).toBe(409);
    expect((await retirar(lima, o)).status).toBe(403);
    expect((await escolher(lima, o, '00000000-0000-4000-8000-000000000000')).status).toBe(403);
  });

  it('responder não pede motivo; a oferta respondida sai do mural e fica em "respostas"', async () => {
    const o = await oferta(peixoto, await alocar(peixoto, 'Pronto', dia(10)));
    const doRamalho = await alocar(ramalho, 'Pronto', dia(14));
    expect((await responder(ramalho, o, doRamalho)).status).toBe(201);
    const dele = await mural(ramalho);
    expect(dele.ofertas).toEqual([]);
    expect(dele.respostas.map((r) => [r.ofertaId, r.de.nome, r.motivo, r.situacao, r.meu.alocacaoId])).toEqual([[o, 'SD PEIXOTO', 'Aniversário de casamento.', 'enviada', doRamalho]]);
    expect((await mural(peixoto)).minhas[0]!.respostas.map((r) => [r.militar.nome, r.servico.alocacaoId])).toEqual([['SD RAMALHO', doRamalho]]);
  });

  it('quem publicou não responde à própria oferta, ninguém responde duas vezes, e o serviço que não passa é recusado (Review Focus 3)', async () => {
    const minha = await alocar(peixoto, 'Pronto', dia(10));
    const o = await oferta(peixoto, minha);
    expect(await erro(await responder(peixoto, o, minha))).toBe('Você não responde à própria oferta.');
    const um = await alocar(ramalho, 'Pronto', dia(14));
    const dois = await alocar(ramalho, 'Pronto', dia(16));
    expect((await responder(ramalho, o, um)).status).toBe(201);
    expect(await erro(await responder(ramalho, o, dois))).toBe('Você já respondeu a esta oferta.');
    // o LIMA oferece um serviço num horário em que o PEIXOTO já trabalha
    const doLima = await alocar(lima, 'Pronto', dia(12));
    await alocar(peixoto, 'JES', dia(12));
    expect((await responder(lima, o, doLima)).status).toBe(409);
    expect((await responder(lima, o, um)).status).toBe(403);
  });
});

describe('escolher', () => {
  const cenario = async () => {
    const minha = await alocar(peixoto, 'Pronto', dia(10));
    const o = await oferta(peixoto, minha);
    const doRamalho = await alocar(ramalho, 'Pronto', dia(14));
    const doLima = await alocar(lima, 'Pronto', dia(16));
    expect((await responder(ramalho, o, doRamalho)).status).toBe(201);
    expect((await responder(lima, o, doLima)).status).toBe(201);
    return { o, minha, doRamalho, doLima };
  };

  it('escolher cria a permuta em aguardando_aprovacao com o aceite dado, com o motivo de quem publicou (Review Focus 4)', async () => {
    const { o, minha, doRamalho } = await cenario();
    expect((await escolher(ramalho, o, await respostaDe(peixoto, ramalho))).status).toBe(403);
    const r = await escolher(peixoto, o, await respostaDe(peixoto, ramalho));
    expect(r.status, await r.clone().text()).toBe(200);
    const permuta = (await r.json()) as Permuta;
    expect(permuta).toMatchObject({ situacao: 'aguardando_aprovacao', motivo: 'Aniversário de casamento.', registradaPor: 'SD PEIXOTO' });
    expect(permuta.itens.map((i) => i.alocacaoId).sort()).toEqual([minha, doRamalho].sort());
    const daUnidade = (await (await api.pedir('gestorGb', 'GET', `${secao()}/permutas?mes=2026-12`)).json()) as Permuta[];
    expect(daUnidade.map((p) => [p.id, p.situacao])).toEqual([[permuta.id, 'aguardando_aprovacao']]);
    const meu = (await mural(peixoto)).minhas[0]!;
    expect([meu.situacao, meu.escolhida?.militar.nome, meu.respostas]).toEqual(['fechada', 'SD RAMALHO', []]);
    expect((await mural(ramalho)).respostas.map((x) => x.situacao)).toEqual(['escolhida']);
  });

  it('as outras respostas ficam "fechada com outro militar", e ninguém responde a oferta fechada', async () => {
    const { o } = await cenario();
    expect((await escolher(peixoto, o, await respostaDe(peixoto, ramalho))).status).toBe(200);
    expect((await mural(lima)).respostas.map((x) => x.situacao)).toEqual(['fechada_com_outro']);
    expect(await erro(await responder(lima, o, await alocar(lima, 'Pronto', dia(18))))).toBe('A oferta foi fechada com outro militar.');
  });

  it('duas escolhas ao mesmo tempo: só um par fecha, e a outra recebe a frase, sem erro de banco (Review Focus 1)', async () => {
    const { o } = await cenario();
    const [a, b] = [await respostaDe(peixoto, ramalho), await respostaDe(peixoto, lima)];
    const feitas = await Promise.all([escolher(peixoto, o, a), escolher(peixoto, o, b)]);
    expect(feitas.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await erro(feitas.find((r) => r.status === 409)!)).toBe('Esta oferta já foi fechada.');
    expect((await api.banco.query('select 1 from permuta')).rows).toHaveLength(1);
  });

  it('a trava do banco (uma só escolhida por oferta) é lida como oferta já fechada, e nada é gravado (Review Focus 4)', async () => {
    const { o } = await cenario();
    // o estado que só a corrida deixaria: a oferta ainda aberta, com a resposta do LIMA já marcada como escolhida
    await api.banco.query('update resposta_a_oferta set escolhida = true where id = $1', [await respostaDe(peixoto, lima)]);
    const r = await escolher(peixoto, o, await respostaDe(peixoto, ramalho));
    expect(r.status, await r.clone().text()).toBe(409);
    expect(await erro(r)).toBe('Esta oferta já foi fechada.');
    expect((await api.banco.query('select 1 from permuta')).rows).toHaveLength(0);
    expect((await api.banco.query("select 1 from oferta_de_permuta where id = $1 and situacao = 'aberta'", [o])).rows).toHaveLength(1);
  });

  it('o serviço de quem publicou muda de dono no meio da escolha: nada é gravado (ninguém entra numa permuta sem ter aceitado)', async () => {
    const { o, minha } = await cenario();
    const resposta = await respostaDe(peixoto, ramalho);
    const feita = api.banco.transacao(async (tx) => {
      // o 'Trocar' da Grade entre a leitura da resposta e o registro
      const comTroca: Consulta = {
        exec: (sql) => tx.exec(sql),
        query: async <T>(sql: string, params?: unknown[]) => {
          const r = await tx.query<T>(sql, params);
          if (sql.includes('from resposta_a_oferta r join alocacao')) await tx.query('update alocacao set militar_id = $2 where id = $1', [minha, lima.militarId]);
          return r;
        },
      };
      return escolherNoMural(comTroca, o, resposta, peixoto.militarId, '2026-12-08', api.usuarios.admin);
    });
    await expect(feita).rejects.toThrow('A escala mudou desde a resposta. Escolha outra.');
    expect((await api.banco.query('select 1 from permuta')).rows).toHaveLength(0);
  });

  it('a resposta que deixou de passar some da lista, e escolhê-la não grava nada', async () => {
    const { o } = await cenario();
    const idDoRamalho = await respostaDe(peixoto, ramalho);
    await alocar(peixoto, 'JES', dia(14));
    expect((await mural(peixoto)).minhas[0]!.respostas.map((r) => r.militar.nome)).toEqual(['SD LIMA']);
    expect((await escolher(peixoto, o, idDoRamalho)).status).toBe(409);
    expect((await api.banco.query('select 1 from permuta')).rows).toHaveLength(0);
    expect((await mural(peixoto)).minhas[0]!.situacao).toBe('aberta');
  });
});

describe('Minhas respostas só traz o que ainda vale', () => {
  it('oferta aberta cujo serviço foi trocado pela Grade: some de Minhas respostas (Review Focus 1)', async () => {
    const minha = await alocar(peixoto, 'Pronto', dia(10));
    const o = await oferta(peixoto, minha);
    expect((await responder(ramalho, o, await alocar(ramalho, 'Pronto', dia(14)))).status).toBe(201);
    expect((await mural(ramalho)).respostas.map((x) => x.situacao)).toEqual(['enviada']);
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [minha, lima.militarId]);
    expect((await mural(ramalho)).respostas).toEqual([]);
  });

  it('minha resposta cujo serviço saiu de mim: some enquanto a oferta está aberta (Review Focus 2)', async () => {
    const o = await oferta(peixoto, await alocar(peixoto, 'Pronto', dia(10)));
    const doRamalho = await alocar(ramalho, 'Pronto', dia(14));
    expect((await responder(ramalho, o, doRamalho)).status).toBe(201);
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [doRamalho, lima.militarId]);
    expect((await mural(ramalho)).respostas).toEqual([]);
    // quem publicou também não a vê entre as que valem
    expect((await mural(peixoto)).minhas[0]!.respostas).toEqual([]);
  });

  it('oferta fechada ou retirada continua na lista, mesmo com os serviços de outro dono (Review Focus 3)', async () => {
    const minha = await alocar(peixoto, 'Pronto', dia(10));
    const o = await oferta(peixoto, minha);
    const doRamalho = await alocar(ramalho, 'Pronto', dia(14));
    const doLima = await alocar(lima, 'Pronto', dia(16));
    expect((await responder(ramalho, o, doRamalho)).status).toBe(201);
    expect((await responder(lima, o, doLima)).status).toBe(201);
    expect((await escolher(peixoto, o, await respostaDe(peixoto, ramalho))).status).toBe(200);
    // o gestor autoriza e a Grade muda de dono: o PEIXOTO fica com o do RAMALHO e o RAMALHO com o do PEIXOTO; depois o LIMA perde o seu
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [minha, ramalho.militarId]);
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [doRamalho, peixoto.militarId]);
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [doLima, peixoto.militarId]);
    expect((await mural(ramalho)).respostas.map((x) => [x.situacao, x.meu.alocacaoId])).toEqual([['escolhida', doRamalho]]);
    expect((await mural(lima)).respostas.map((x) => [x.situacao, x.meu.alocacaoId])).toEqual([['fechada_com_outro', doLima]]);
    // a retirada também: é a história do que aconteceu
    const retirada = await oferta(lima, await alocar(lima, 'Pronto', dia(18)));
    const doPeixoto = await alocar(peixoto, 'Pronto', dia(20));
    expect((await responder(peixoto, retirada, doPeixoto)).status).toBe(201);
    expect((await retirar(lima, retirada)).status).toBe(200);
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [doPeixoto, ramalho.militarId]);
    expect((await mural(peixoto)).respostas.find((x) => x.ofertaId === retirada)?.situacao).toBe('retirada');
  });

  it('a recusa do gestor deixa a oferta fechada, e quem publicou pode publicar outra oferta do mesmo serviço', async () => {
    const minha = await alocar(peixoto, 'Pronto', dia(10));
    const o = await oferta(peixoto, minha);
    expect((await responder(ramalho, o, await alocar(ramalho, 'Pronto', dia(14)))).status).toBe(201);
    const permuta = (await (await escolher(peixoto, o, await respostaDe(peixoto, ramalho))).json()) as Permuta;
    const recusa = await api.pedir('gestorGb', 'POST', `/api/permutas/${permuta.id}/recusar`, { motivo: 'Falta gente nesse dia' });
    expect(recusa.status, await recusa.clone().text()).toBe(200);
    expect((await api.banco.query<{ situacao: string; permuta_id: string | null }>('select situacao, permuta_id from oferta_de_permuta where id = $1', [o])).rows).toEqual([{ situacao: 'fechada', permuta_id: permuta.id }]);
    expect((await mural(peixoto)).minhas.map((x) => [x.id, x.situacao])).toEqual([[o, 'fechada']]);
    const outra = await publicar(peixoto, minha, 'Outra tentativa.');
    expect(outra.status, await outra.clone().text()).toBe(201);
    expect((await mural(peixoto)).minhas.map((x) => x.situacao).sort()).toEqual(['aberta', 'fechada']);
  });
});

describe('o que cada ida ao banco custa', () => {
  it('com várias ofertas da mesma unidade e mês, o que é igual vai ao banco uma vez só (no Postgres de verdade cada ida custa)', async () => {
    for (const d of [20, 21, 22]) await alocar(ramalho, 'Pronto', dia(d));
    const sd = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    for (let i = 0; i < 6; i++) {
      const militarId = await inserir(api.banco, 'militar', { matricula: `10185${i}-${i}`, posto_grad_id: sd, nome_guerra: `MURAL${i}`, motorista: false, cnh: [] });
      await inserir(api.banco, 'rastreio', { militar_id: militarId, unidade_id: api.ids.secao, jornada: 'pronto', desde: '2026-10-01' });
      const a = await inserir(api.banco, 'alocacao', { militar_id: militarId, escala_id: escala, servico_id: servico.Pronto!.id, turno_id: servico.Pronto!.a, data: dia(10 + i), guarnicao_id: abt, funcao_id: combatente, origem: 'manual' });
      await inserir(api.banco, 'oferta_de_permuta', { alocacao_id: a, motivo: 'Consulta', publicada_por: militarId });
    }
    let idas = 0;
    const contando: Consulta = { exec: (sql) => api.banco.exec(sql), query: <T>(sql: string, params?: unknown[]) => (idas++, api.banco.query<T>(sql, params)) };
    expect(await muralDoMilitar(contando, ramalho.militarId, '2026-12-08')).toHaveLength(6);
    console.log(`mural com 6 ofertas: ${idas} idas ao banco`);
    expect(idas).toBeLessThan(90);
    await api.banco.exec("delete from oferta_de_permuta; delete from alocacao");
  });

  it('com so=ofertas (a tela inicial), não calcula as ofertas nem as respostas do militar', async () => {
    await oferta(peixoto, await alocar(peixoto, 'Pronto', dia(10)));
    const r = (await (await peixoto.pedir('GET', '/api/minhas-permutas/mural?so=ofertas')).json()) as Mural;
    expect(r).toEqual({ ofertas: [], minhas: [], respostas: [] });
    expect((await mural(peixoto)).minhas).toHaveLength(1);
  });
});

describe('sumir', () => {
  it('retirar: só quem publicou; as respostas passam a "retirada" e a oferta sai do mural (Review Focus 5)', async () => {
    const o = await oferta(peixoto, await alocar(peixoto, 'Pronto', dia(10)));
    expect((await responder(ramalho, o, await alocar(ramalho, 'Pronto', dia(14)))).status).toBe(201);
    await alocar(lima, 'Pronto', dia(16));
    expect((await retirar(ramalho, o)).status).toBe(403);
    expect((await retirar(peixoto, o)).status).toBe(200);
    expect(await erro(await retirar(peixoto, o))).toBe('A oferta foi retirada.');
    expect((await mural(lima)).ofertas).toEqual([]);
    expect((await mural(ramalho)).respostas.map((x) => x.situacao)).toEqual(['retirada']);
    expect((await mural(peixoto)).minhas.map((x) => x.situacao)).toEqual(['retirada']);
  });

  it('a oferta do serviço de hoje fica no mural até o fim do dia e some no dia seguinte (Review Focus 2)', async () => {
    const o = await oferta(peixoto, await alocar(peixoto, 'Pronto', dia(8)));
    const doRamalho = await alocar(ramalho, 'Pronto', dia(14));
    vi.setSystemTime(new Date('2026-12-09T02:30:00Z')); // 23h30 do dia 8 no Recife
    try {
      expect((await mural(ramalho)).ofertas.map((x) => x.id)).toEqual([o]);
      vi.setSystemTime(new Date('2026-12-09T03:30:00Z')); // 0h30 do dia 9
      expect((await mural(ramalho)).ofertas).toEqual([]);
      expect(await erro(await responder(ramalho, o, doRamalho))).toBe('O dia deste serviço já passou.');
      expect((await mural(peixoto)).minhas.map((x) => x.situacao)).toEqual(['vencida']);
    } finally {
      vi.setSystemTime(new Date('2026-12-08T15:00:00Z'));
    }
  });

  it('o serviço que sai das mãos de quem publicou (Trocar na Grade) tira a oferta do mural', async () => {
    const minha = await alocar(peixoto, 'Pronto', dia(10));
    await oferta(peixoto, minha);
    await alocar(ramalho, 'Pronto', dia(14));
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [minha, lima.militarId]);
    expect((await mural(ramalho)).ofertas).toEqual([]);
    expect((await mural(peixoto)).minhas).toEqual([]);
  });
});

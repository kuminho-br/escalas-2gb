import type { VisaoDoVoluntariado } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { contagemDoMes, livresNaFaixa, visaoDoMes } from '../src/voluntariado/visao-do-mes.ts';
import { entrarComo, montarApi, type ApiDeTeste, type Pessoa } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';

// 6.319: a Visão do mês do voluntariado. A contagem dos livres (quem marcou a faixa inteira e não está escalado nem afastado) é feita no banco.
// Cenário fictício (D7): o 2º GB com a 1ª SB e a 2ª SB; a 8ª SB fica num ramo de fora. A 1ª SB tem um serviço que considera o voluntariado (8h às 20h e 20h às 8h), numa escala ativa:
// os blocos dela são 0h–8h, 8h–20h e 20h–24h. Dezembro de 2026. Matrículas 107xxx-x.
let api: ApiDeTeste;
let gb: string;
let sb1: string;
let sb2: string;
let sb8: string;
let vazia: string;
let posto: string;
let escala1: string;
let servico1: string;
let turnoA: string;
let turnoB: string;
let turnoParcial: string;
let consulta: Pessoa;
const militar: Record<string, string> = {};
const MES = '2026-12';
const dia = (d: number, mes = MES) => `${mes}-${String(d).padStart(2, '0')}`;
let seq = 0;

async function criar(nome: string, o: { unidade?: string; pjes?: boolean } = {}) {
  seq++;
  militar[nome] = await inserir(api.banco, 'militar', {
    matricula: `107${String(seq).padStart(3, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, voluntario_pjes: o.pjes ?? false,
  });
  await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: o.unidade ?? sb1, jornada: 'adm', desde: '2026-01-01' });
}
const marcar = (nome: string, d: string, inicio: number, fim: number) =>
  inserir(api.banco, 'disponibilidade', { militar_id: militar[nome], data: d, inicio_min: inicio, fim_min: fim, origem: 'manual' });
const alocar = (nome: string, d: string, turno: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala1, servico_id: servico1, turno_id: turno, data: d, origem: 'manual' });
const alocarNo = (nome: string, d: string, turno: string, servico: string) =>
  inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala1, servico_id: servico, turno_id: turno, data: d, origem: 'manual' });
const servicoComTurnos = async (unidade: string, nome: string, ...faixas: [string, string][]) => {
  const s = await inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo: 'pjes', cor: '#6E56A8', considera_voluntariado: true });
  const turnos: string[] = [];
  for (const [i, [inicio, fim]] of faixas.entries()) turnos.push(await inserir(api.banco, 'turno', { servico_id: s, letra: 'ABCD'[i]!, inicio, fim }));
  const e = await inserir(api.banco, 'escala', { unidade_id: unidade, nome: `Escala ${nome}`, titulo: 'X', militares_doc: 'todos', dias_doc: 'todos' });
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 1)', [e, s]);
  return { servico: s, escala: e, turnos };
};

/** O número da célula da visão: o dia e a faixa. */
function celula(v: VisaoDoVoluntariado, d: number, inicio: string, fim: string) {
  const i = v.faixas.findIndex((f) => f.inicio === inicio && f.fim === fim);
  expect(i, `a faixa ${inicio}–${fim} existe`).toBeGreaterThanOrEqual(0);
  const dd = v.dias.find((x) => x.data === dia(d));
  expect(dd, `o dia ${d} existe`).toBeDefined();
  return { livres: dd!.livres[i], livresPjes: dd!.livresPjes[i] };
}
const visao = (unidade = sb1) => visaoDoMes(api.banco, unidade, MES);
const livres = async (d: number, inicio: string, fim: string, unidade = sb1) => (await livresNaFaixa(api.banco, unidade, { data: dia(d), inicio, fim })).map((l) => l.nomeGuerra);

beforeAll(async () => {
  api = await montarApi();
  // só as escalas deste arquivo contam para os blocos
  await api.banco.query('update escala set ativa = false');
  gb = api.ids.gb;
  sb1 = api.ids.secao;
  sb2 = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [gb])).rows[0]!.id;
  const outroRamo = await inserir(api.banco, 'unidade', { tipo: 'grupamento', sigla: 'GRUPAMENTO FICTÍCIO', nome: 'Grupamento fictício', mae_id: api.ids.raiz, desde: '2020-01-01' });
  sb8 = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '8ª SB', nome: '8ª Seção de Bombeiros', mae_id: outroRamo, desde: '2020-01-01' });
  vazia = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '9ª SB', nome: '9ª Seção de Bombeiros', mae_id: gb, desde: '2020-01-01' });
  posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;

  const um = await servicoComTurnos(sb1, 'JES FICTÍCIO', ['08:00', '20:00'], ['20:00', '08:00']);
  servico1 = um.servico;
  escala1 = um.escala;
  [turnoA, turnoB] = um.turnos as [string, string];
  await servicoComTurnos(sb2, 'CURTO FICTÍCIO', ['07:00', '19:00']);
  // um serviço que NÃO considera o voluntariado (não corta os blocos), das 12h às 16h, na mesma escala: escala quem marcou o horário todo e só perde parte dele
  const parcial = await inserir(api.banco, 'servico', { unidade_id: sb1, nome: 'PARCIAL FICTÍCIO', tipo: 'pjes', cor: '#4A5562', considera_voluntariado: false });
  turnoParcial = await inserir(api.banco, 'turno', { servico_id: parcial, letra: 'A', inicio: '12:00', fim: '16:00' });
  await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 2)', [escala1, parcial]);

  for (const n of ['ALFA', 'BRAVO', 'CHARLIE', 'ECHO', 'FOXTROT', 'GOLF', 'HOTEL', 'INDIA', 'NORMAL1', 'PARTIDO']) await criar(n);
  await criar('PJES1', { pjes: true });
  await criar('CHARLIE2', { unidade: sb2 });
  await criar('EXTERNO8', { unidade: sb8 });
  await inserir(api.banco, 'vinculo_externo', { militar_id: militar.EXTERNO8, unidade_id: sb1, desde: dia(10), ate: dia(20) });

  // 1) quem marca a faixa inteira conta; quem marca só parte, não
  await marcar('ALFA', dia(5), 480, 1200);
  await marcar('BRAVO', dia(5), 480, 840);
  // 2) as marcações que se encostam (dia 6) e as que se sobrepõem (dia 7) cobrem a faixa
  await marcar('CHARLIE', dia(6), 480, 840);
  await marcar('CHARLIE', dia(6), 840, 1200);
  await marcar('CHARLIE', dia(7), 480, 720);
  await marcar('CHARLIE', dia(7), 600, 1200);
  // 3) escalado em rascunho (a escala não tem linha em escala_estado): não conta; no dia 18 sem alocação, conta
  await marcar('ECHO', dia(8), 480, 1200);
  await alocar('ECHO', dia(8), turnoA);
  await marcar('ECHO', dia(18), 480, 1200);
  // 4) o turno das 20h às 8h do dia 4 ocupa o começo do dia 5; no dia 19 não há turno, e conta
  await alocar('FOXTROT', dia(4), turnoB);
  await marcar('FOXTROT', dia(5), 0, 480);
  await marcar('FOXTROT', dia(19), 0, 480);
  // 5) o turno das 20h às 8h de 30/11 ocupa o começo do dia 1; no dia 20, conta
  await alocar('GOLF', '2026-11-30', turnoB);
  await marcar('GOLF', dia(1), 0, 480);
  await marcar('GOLF', dia(20), 0, 480);
  // 6.323: quem marcou de 0h às 8h num dia sem nada mais: pelo 2º GB (cortes em 7h) conta nos dois pedaços, 0h–7h e 7h–8h
  await marcar('PARTIDO', dia(25), 0, 480);
  // 6) afastamento de um dia só (dia 10): tira só o dia 10
  const ferias = (await api.banco.query<{ id: string }>("select id from tipo_afastamento where nome = 'Férias'")).rows[0]!.id;
  await inserir(api.banco, 'afastamento', { militar_id: militar.HOTEL, tipo_afastamento_id: ferias, inicio: dia(10), fim: dia(10) });
  await marcar('HOTEL', dia(10), 480, 1200);
  await marcar('HOTEL', dia(11), 480, 1200);
  // 7) o externo, com vínculo aberto de 10 a 20: só o dia 15 conta (os dias 2 e 28 ficam fora do vínculo)
  for (const d of [2, 15, 28]) await marcar('EXTERNO8', dia(d), 480, 1200);
  // 7b) as bordas do vínculo (10 a 20), nas 20h às 24h para não se misturar com as outras células: contam os dias 10 e 20, não os dias 9 e 21
  for (const d of [9, 10, 20, 21]) await marcar('EXTERNO8', dia(d), 1200, 1440);
  // 7c) um serviço de 12h às 16h pega só parte da faixa das 8h às 20h e tira quem marcou o horário todo; no dia 23, sem serviço, o mesmo militar conta
  await marcar('INDIA', dia(22), 480, 1200);
  await alocarNo('INDIA', dia(22), turnoParcial, parcial);
  await marcar('INDIA', dia(23), 480, 1200);
  // 8) dois livres no dia 12, um deles PJES
  await marcar('PJES1', dia(12), 480, 1200);
  await marcar('NORMAL1', dia(12), 480, 1200);

  // a conta só de consulta (a camada do oficial lê a escala em montagem), como em so-consulta.test.ts
  const qoc = (await api.banco.query<{ id: string }>("select id from quadro where sigla = 'QOC'")).rows[0]!.id;
  consulta = await entrarComo(api, { matricula: '100852-2', nome: 'SOFICIAL', posto: 'CAP' });
  await inserir(api.banco, 'rastreio', { militar_id: consulta.militarId, unidade_id: sb1, jornada: 'adm', desde: '2026-01-01', quadro_id: qoc });
  await api.banco.query("update visao_bloco set ve = true where bloco = 'escala_em_montagem' and camada = 'oficial'");
});
afterAll(async () => {
  await api.fechar();
});

describe('a Visão do mês: a contagem dos livres', () => {
  it('conta quem marcou a faixa inteira e não conta quem marcou só parte', async () => {
    const v = await visao();
    expect(celula(v, 5, '08:00', '20:00').livres).toBe(1);
    expect(await livres(5, '08:00', '20:00')).toEqual(['ALFA']);
  });

  it('as marcações que se encostam ou se sobrepõem cobrem a faixa', async () => {
    const v = await visao();
    expect(celula(v, 6, '08:00', '20:00').livres).toBe(1);
    expect(celula(v, 7, '08:00', '20:00').livres).toBe(1);
    expect(await livres(6, '08:00', '20:00')).toEqual(['CHARLIE']);
    expect(await livres(7, '08:00', '20:00')).toEqual(['CHARLIE']);
  });

  it('escalado em qualquer parte da faixa não conta, inclusive em escala em rascunho', async () => {
    expect((await api.banco.query('select 1 from escala_estado where escala_id = $1', [escala1])).rows).toHaveLength(0);
    const v = await visao();
    expect(celula(v, 8, '08:00', '20:00').livres).toBe(0);
    // sem alocação no dia 18, o mesmo militar conta
    expect(celula(v, 18, '08:00', '20:00').livres).toBe(1);
    expect(await livres(8, '08:00', '20:00')).toEqual([]);
  });

  it('o serviço que passa da meia-noite ocupa o começo do dia seguinte', async () => {
    const v = await visao();
    expect(celula(v, 5, '00:00', '08:00').livres).toBe(0);
    expect(celula(v, 19, '00:00', '08:00').livres).toBe(1);
    expect(await livres(5, '00:00', '08:00')).toEqual([]);
  });

  it('o serviço do último dia do mês anterior ocupa o dia 1', async () => {
    const v = await visao();
    expect(celula(v, 1, '00:00', '08:00').livres).toBe(0);
    expect(celula(v, 20, '00:00', '08:00').livres).toBe(1);
  });

  it('afastado no dia não conta, e o afastamento de um dia só tira só aquele dia', async () => {
    const v = await visao();
    expect(celula(v, 10, '08:00', '20:00').livres).toBe(0);
    expect(celula(v, 11, '08:00', '20:00').livres).toBe(1);
  });

  it('o externo só conta nos dias do vínculo aberto', async () => {
    const v = await visao();
    expect(celula(v, 2, '08:00', '20:00').livres).toBe(0);
    expect(celula(v, 15, '08:00', '20:00').livres).toBe(1);
    expect(celula(v, 28, '08:00', '20:00').livres).toBe(0);
    const lista = await livresNaFaixa(api.banco, sb1, { data: dia(15), inicio: '08:00', fim: '20:00' });
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ nomeGuerra: 'EXTERNO8', secao: '8ª SB', posto: 'SD', voluntarioPjes: false });
  });

  it('as bordas do vínculo contam: o externo conta nos dias 10 e 20, e não nos dias 9 e 21', async () => {
    const v = await visao();
    expect([9, 10, 20, 21].map((d) => celula(v, d, '20:00', '24:00').livres)).toEqual([0, 1, 1, 0]);
    expect(await livres(10, '20:00', '24:00')).toEqual(['EXTERNO8']);
    expect(await livres(20, '20:00', '24:00')).toEqual(['EXTERNO8']);
    expect(await livres(21, '20:00', '24:00')).toEqual([]);
  });

  it('o serviço que pega só parte da faixa tira quem marcou o horário todo', async () => {
    const v = await visao();
    // das 12h às 16h dentro das 8h às 20h: INDIA não conta no dia 22 e conta no dia 23 (o serviço não corta as colunas)
    expect(v.faixas.map((f) => `${f.inicio}-${f.fim}`)).toEqual(['00:00-08:00', '08:00-20:00', '20:00-24:00']);
    expect(celula(v, 22, '08:00', '20:00').livres).toBe(0);
    expect(celula(v, 23, '08:00', '20:00').livres).toBe(1);
    expect(await livres(22, '08:00', '20:00')).toEqual([]);
    expect(await livres(23, '08:00', '20:00')).toEqual(['INDIA']);
  });

  it('livresPjes conta só quem tem o atributo', async () => {
    const v = await visao();
    expect(celula(v, 12, '08:00', '20:00')).toEqual({ livres: 2, livresPjes: 1 });
    const lista = await livresNaFaixa(api.banco, sb1, { data: dia(12), inicio: '08:00', fim: '20:00' });
    expect(lista.map((l) => [l.nomeGuerra, l.voluntarioPjes])).toEqual([['NORMAL1', false], ['PJES1', true]]);
  });
});

describe('a Visão do mês: as faixas e os dias', () => {
  it('as faixas são o dia cortado em todo começo e fim de horário das seções da lista (a 1ª SB não muda)', async () => {
    const doGb = await visao(gb);
    expect(doGb.faixas.map((f) => `${f.inicio}-${f.fim}`)).toEqual(['00:00-07:00', '07:00-08:00', '08:00-19:00', '19:00-20:00', '20:00-24:00']);
    expect((await visao(sb1)).faixas.map((f) => `${f.inicio}-${f.fim}`)).toEqual(['00:00-08:00', '08:00-20:00', '20:00-24:00']);
  });

  it('quem marcou de 0h às 8h conta nos dois pedaços cortados, e a lista dos livres de 7h–8h o traz', async () => {
    const v = await visao(gb);
    expect(celula(v, 25, '00:00', '07:00')).toEqual({ livres: 1, livresPjes: 0 });
    expect(celula(v, 25, '07:00', '08:00')).toEqual({ livres: 1, livresPjes: 0 });
    expect(celula(v, 25, '08:00', '19:00').livres).toBe(0);
    expect(await livres(25, '07:00', '08:00', gb)).toEqual(['PARTIDO']);
    // pela 1ª SB o mesmo militar é um livre só, no bloco de 0h–8h
    expect(celula(await visao(sb1), 25, '00:00', '08:00').livres).toBe(1);
  });

  it('dias traz todos os dias do mês, com zero onde ninguém está livre', async () => {
    const v = await visao();
    expect(v.mes).toBe(MES);
    expect(v.dias).toHaveLength(31);
    expect(v.dias[0]!.data).toBe('2026-12-01');
    expect(v.dias[30]!.data).toBe('2026-12-31');
    for (const d of v.dias) {
      expect(d.livres).toHaveLength(v.faixas.length);
      expect(d.livresPjes).toHaveLength(v.faixas.length);
    }
    expect(v.dias[29]!.livres).toEqual([0, 0, 0]);
  });

  it('sem ninguém na lista, a visão vem vazia', async () => {
    expect(await visao(vazia)).toEqual({ mes: MES, faixas: [], dias: [] });
  });

  it('só com externos na lista, as colunas são os blocos da unidade lida', async () => {
    // a 10ª SB não tem lotados, só o EXTERNO8 com vínculo de 10 a 20; ela não tem serviço que considere o voluntariado: o dia é um bloco só
    const soExterno = await inserir(api.banco, 'unidade', { tipo: 'secao', sigla: '10ª SB', nome: '10ª Seção de Bombeiros', mae_id: gb, desde: '2020-01-01' });
    await inserir(api.banco, 'vinculo_externo', { militar_id: militar.EXTERNO8, unidade_id: soExterno, desde: dia(10), ate: dia(20) });
    const v = await visao(soExterno);
    expect(v.faixas).toEqual([{ inicio: '00:00', fim: '24:00' }]);
    expect(v.dias).toHaveLength(31);
  });
});

describe('as rotas da Visão do mês', () => {
  const base = () => `/api/unidades/${sb1}/voluntariado/${MES}`;
  const LIVRES = 'visao/livres?data=2026-12-05&inicio=08:00&fim=20:00';

  it('quem escala e a unidade só de consulta leem; quem não tem acesso recebe 403', async () => {
    for (const caminho of [`${base()}/visao`, `${base()}/${LIVRES}`]) {
      expect((await api.pedir('escalante', 'GET', caminho)).status, caminho).toBe(200);
      expect((await consulta.pedir('GET', caminho)).status, `consulta ${caminho}`).toBe(200);
      expect((await api.pedir('semPapel', 'GET', caminho)).status, `semPapel ${caminho}`).toBe(403);
    }
    const corpo = (await (await api.pedir('escalante', 'GET', `${base()}/visao`)).json()) as VisaoDoVoluntariado;
    expect(corpo.faixas).toHaveLength(3);
    expect(corpo.dias).toHaveLength(31);
    expect(await (await api.pedir('escalante', 'GET', `${base()}/${LIVRES}`)).json()).toMatchObject([{ nomeGuerra: 'ALFA' }]);
  });

  it('mês e faixa inválidos dão 400', async () => {
    const mesRuim = await api.pedir('escalante', 'GET', `/api/unidades/${sb1}/voluntariado/2026-13/visao`);
    expect(mesRuim.status).toBe(400);
    expect(await mesRuim.json()).toEqual({ erro: 'Mês inválido: use o formato aaaa-mm.' });
    const frase = { erro: 'Use um dia do mês e um horário válido.' };
    for (const q of [
      'data=2027-01-05&inicio=08:00&fim=20:00', // dia de outro mês
      'data=2026-12-05&inicio=20:00&fim=08:00', // fim antes do início
      'data=2026-12-05&inicio=08:00', // sem o fim
      'data=05/12/2026&inicio=08:00&fim=20:00', // data mal escrita
      'inicio=08:00&fim=20:00', // sem a data
    ]) {
      const r = await api.pedir('escalante', 'GET', `${base()}/visao/livres?${q}`);
      expect(r.status, q).toBe(400);
      expect(await r.json(), q).toEqual(frase);
    }
  });

  it('a faixa pedida não precisa ser uma das colunas da visão', async () => {
    const r = await api.pedir('escalante', 'GET', `${base()}/visao/livres?data=2026-12-05&inicio=09:00&fim=11:00`);
    expect(r.status).toBe(200);
    // das 9h às 11h, quem marcou das 8h às 14h (BRAVO) também cobre a faixa inteira
    expect(((await r.json()) as { nomeGuerra: string }[]).map((l) => l.nomeGuerra)).toEqual(['ALFA', 'BRAVO']);
  });
});

describe('o tráfego da Visão do mês: a contagem é feita no banco', () => {
  it('as consultas não crescem com os militares nem com as marcações, e a contagem é uma consulta só', async () => {
    const medir = async () => (await noPedido(() => visaoDoMes(api.banco, gb, MES))).medida;
    const antes = await medir();
    for (let i = 0; i < 200; i++) {
      await criar(`MASSA${i}`, { unidade: i % 2 ? sb1 : sb2 });
      for (let d = 1; d <= 31; d += 3) await marcar(`MASSA${i}`, dia(d), 480, 1200);
    }
    const depois = await medir();
    expect(depois.consultas).toBe(antes.consultas);
    const v = await visao(gb);
    expect(v.dias.some((d) => d.livres.some((n) => n >= 100))).toBe(true);

    const gente = { lotados: Object.values(militar), externos: [] as string[] };
    const faixas = [{ inicio: 480, fim: 1200 }, { inicio: 1200, fim: 1440 }];
    const { resultado, medida } = await noPedido(() => contagemDoMes(api.banco, gb, MES, gente, faixas));
    expect(medida.consultas).toBe(1);
    expect(medida.linhas).toBeLessThanOrEqual(31 * faixas.length);
    expect(resultado.length).toBe(medida.linhas);
  }, 120_000);
});

import type { Candidatos, VoluntariadoDoCandidato } from 'contratos';
import type { Consulta } from '../src/banco/banco.ts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { avaliarCandidatos } from '../src/escala/elegibilidade.ts';
import { opcoesDeTroca } from '../src/escala/trocar.ts';
import { voluntariadoDoMesDe } from '../src/escala/voluntariado-do-candidato.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir, situacaoDoMilitar, soAlfaNoCiclo } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.320 (item 272): cada candidato de uma vaga de PJES ou Diária leva o voluntariado do mês da vaga, em minutos: o marcado (o que ficou e o que um serviço apagou, RN-146), o que dele cai em dia vermelho
// (sábado, domingo e feriado da unidade da vaga e das de cima) e o escalado em PJES e Diárias. Uma consulta só para todos. Cenário fictício (dezembro de 2026): a seção (1ª SB) com o Pronto (08h–20h), o JES
// (PJES, 09h–17h) e o Bioma (diária, 08h–16h); a 2ª SB (irmã da 1ª SB) tem o PJES noturno (20h–08h). 1/12 é terça: sábado 5, domingo 6, terça 8 (feriado do 2º GB), quarta 9 (feriado da 2ª SB).
fixarHoje('2026-12-17');
const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const D = dia(10);
const FAIXA = { PRONTO: { inicio: '08:00', fim: '20:00' }, JES: { inicio: '09:00', fim: '17:00' }, BIOMA: { inicio: '08:00', fim: '16:00' }, NOTURNO: { inicio: '20:00', fim: '08:00' } };
const H = 60;

let api: ApiDeTeste;
let escala: string;
let abt: string;
let combatente: string;
let motorista: string;
let equipe: string;
let posto: string;
let outraSecao: string;
const servico: Record<string, { id: string; turno: string }> = {};
const militar: Record<string, string> = {};
let seq = 0;

async function criarServico(unidade: string, nome: string, tipo: string, faixa: { inicio: string; fim: string }, semEscala = false) {
  const id = await inserir(api.banco, 'servico', { unidade_id: unidade, nome, tipo, cor: '#2F8F5B', considera_voluntariado: false, ...(semEscala ? { sem_escala: true } : {}) });
  const turno = await inserir(api.banco, 'turno', { servico_id: id, letra: 'A', ...faixa });
  return { id, turno };
}
async function criarMilitar(nome: string, antiguidade: number) {
  seq++;
  const id = await inserir(api.banco, 'militar', { matricula: `10${String(7000 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, antiguidade, voluntario_pjes: true, de_teste: true });
  militar[nome] = id;
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: api.ids.secao, equipe_id: equipe, jornada: 'pronto', desde: `${MES}-01`, situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
}
/** Um militar da 2ª SB trazido para a 1ª SB pelo vínculo (desde o dia 1 do mês). */
async function criarExterno(nome: string) {
  seq++;
  const id = await inserir(api.banco, 'militar', { matricula: `10${String(7000 + seq).padStart(4, '0')}-${seq % 10}`, posto_grad_id: posto, nome_guerra: nome, antiguidade: 200, voluntario_pjes: true, de_teste: true });
  militar[nome] = id;
  await inserir(api.banco, 'rastreio', { militar_id: id, unidade_id: outraSecao, jornada: 'pronto', desde: `${MES}-01`, situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
  await api.banco.query('insert into vinculo_externo (militar_id, unidade_id, desde) values ($1, $2, $3::date)', [id, api.ids.secao, `${MES}-01`]);
}
const marcar = (nome: string, data: string, inicio: number, fim: number) => inserir(api.banco, 'disponibilidade', { militar_id: militar[nome], data, inicio_min: inicio, fim_min: fim, origem: 'manual' });
/** O que um serviço apagou (RN-146): o registro guarda os pedaços em `antes`. */
const apagada = (nome: string, data: string, pedaços: { inicio: string; fim: string }[]) =>
  inserir(api.banco, 'registro_de_alteracao', {
    tipo: 'voluntariado_apagado', unidade_id: api.ids.secao, militar_id: militar[nome], mes: `${data.slice(0, 7)}-01`, data,
    antes: JSON.stringify(pedaços.map((p) => ({ data, ...p }))), depois: JSON.stringify({ servico: 'Pronto', inicio: '20:00', fim: '08:00' }),
  });
/** `dias` do mês em serviço do `s` (na escala, ou na outra unidade sem escala). */
async function tirou(nome: string, s: { id: string; turno: string }, dias: number[], fora = false) {
  for (const d of dias) {
    await inserir(api.banco, 'alocacao', { militar_id: militar[nome], ...(fora ? { escala_id: null, unidade_id: outraSecao } : { escala_id: escala }), servico_id: s.id, turno_id: s.turno, data: dia(d), origem: 'manual' });
  }
}
const vaga = (faixa: { inicio: string; fim: string }, data = D) => ({ escalaId: escala, unidadeId: api.ids.secao, data, ...faixa, guarnicaoId: abt, funcaoId: combatente });
const doMes = async (nome: string): Promise<VoluntariadoDoCandidato> => (await voluntariadoDoMesDe(api.banco, [militar[nome]!], MES, api.ids.secao)).get(militar[nome]!)!;
const nomes = (c: Candidatos) => c.aptos.map((a) => a.nomeGuerra);

beforeAll(async () => {
  api = await montarApi();
  motorista = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Motorista' });
  combatente = await inserir(api.banco, 'funcao', { unidade_id: api.ids.secao, nome: 'Combatente' });
  await soAlfaNoCiclo(api.banco);
  equipe = await equipePadrao(api.banco, 'Alfa');
  outraSecao = (await api.banco.query<{ id: string }>("select id from unidade where sigla = '2ª SB' and mae_id = $1", [api.ids.gb])).rows[0]!.id;
  servico.Pronto = await criarServico(api.ids.secao, 'Pronto', 'ordinario', FAIXA.PRONTO);
  servico.JES = await criarServico(api.ids.secao, 'JES', 'pjes', FAIXA.JES);
  servico.Bioma = await criarServico(api.ids.secao, 'Bioma', 'diaria', FAIXA.BIOMA);
  servico.Noturno = await criarServico(outraSecao, 'PJES noturno', 'pjes', FAIXA.NOTURNO, true);
  const g = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/guarnicoes`, {
    nome: 'ABT', vigencia: MES,
    versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: null }, { funcaoId: combatente, minimo: 1, maximo: 8, cnhExigida: null }] },
  });
  abt = (await g.json()).id;
  escala = (await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Escala' })).json()).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.Pronto!.id, servico.JES!.id, servico.Bioma!.id] })).status).toBe(200);
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/${MES}`, { itens: [{ guarnicaoId: abt, ...FAIXA.JES }] })).status).toBe(200);
  posto = await inserir(api.banco, 'posto_grad', { sigla: 'SD-X', nome: 'Soldado X', ordem: 930 });
  // os feriados: o do 2º GB (acima da 1ª SB) é dia vermelho; o da 2ª SB (irmã da 1ª SB) não
  await inserir(api.banco, 'feriado', { unidade_id: api.ids.gb, data: dia(8), descricao: 'Feriado do 2º GB' });
  await inserir(api.banco, 'feriado', { unidade_id: outraSecao, data: dia(9), descricao: 'Feriado da 2ª SB' });

  for (const [i, n] of ['SOMA', 'APAGADA', 'APAGADA2', 'VERMELHO', 'MEIANOITE', 'ESC1', 'ESC2', 'ZERO', 'COSTA', 'CHOQ2', 'ACUM2', 'OA0', 'OB2', 'OC1', 'OD3'].entries()) await criarMilitar(n, i + 1);
  await criarExterno('EXTERNO');

  // soma as marcações do mês, unidas: 8h–14h e 12h–20h no dia 2 são 12h; a de novembro não conta
  await marcar('SOMA', dia(2), 8 * H, 14 * H);
  await marcar('SOMA', dia(2), 12 * H, 20 * H);
  await marcar('SOMA', '2026-11-30', 8 * H, 20 * H);
  // o que um serviço apagou: a marca 18h–22h do dia 3 e o pedaço apagado 20h–24h dão 6h (a hora que está nos dois conta uma vez); o registro de novembro não conta
  await marcar('APAGADA', dia(3), 18 * H, 22 * H);
  await apagada('APAGADA', dia(3), [{ inicio: '20:00', fim: '24:00' }]);
  await apagada('APAGADA', '2026-11-30', [{ inicio: '08:00', fim: '20:00' }]);
  // só o registro, com o pedaço do dia inteiro (fim "24:00"): 24h
  await apagada('APAGADA2', dia(3), [{ inicio: '00:00', fim: '24:00' }]);
  // dias vermelhos: 8h no sábado 5, no domingo 6 e na terça 8 (feriado do 2º GB); a quarta 9 (feriado só da 2ª SB) e a quinta 10 são dias comuns
  for (const d of [5, 6, 8, 9, 10]) await marcar('VERMELHO', dia(d), 8 * H, 16 * H);
  // a marca que passa da meia-noite é guardada por dia: 20h–24h na sexta 4 e 0h–8h no sábado 5
  await marcar('MEIANOITE', dia(4), 20 * H, 24 * H);
  await marcar('MEIANOITE', dia(5), 0, 8 * H);
  // escalado: só PJES e Diária do mês, com a duração do turno; o Pronto não entra, e o JES de novembro também não
  await tirou('ESC1', servico.JES!, [12]);
  await tirou('ESC1', servico.Bioma!, [13]);
  await tirou('ESC1', servico.Pronto!, [14]);
  await inserir(api.banco, 'alocacao', { militar_id: militar.ESC1, escala_id: escala, servico_id: servico.JES!.id, turno_id: servico.JES!.turno, data: '2026-11-30', origem: 'manual' });
  // um PJES das 20h às 8h no último dia do mês conta as 12h inteiras nesse mês (pela data da alocação)
  await tirou('ESC2', servico.Noturno!, [31], true);
  // os grupos de uma vaga de PJES: Da unidade (COSTA), Externos, Em choque (CHOQ2) e Acumulando (ACUM2), cada um com um pouco de voluntariado
  await marcar('COSTA', dia(2), 8 * H, 16 * H);
  await marcar('EXTERNO', dia(2), 8 * H, 12 * H);
  await marcar('CHOQ2', dia(2), 8 * H, 16 * H);
  await marcar('ACUM2', dia(2), 8 * H, 16 * H);
  await tirou('CHOQ2', servico.Pronto!, [10]);
  await tirou('CHOQ2', servico.JES!, [15, 16]);
  await inserir(api.banco, 'alocacao', { militar_id: militar.ACUM2, escala_id: escala, servico_id: servico.JES!.id, turno_id: servico.JES!.turno, data: D, guarnicao_id: abt, funcao_id: motorista, origem: 'manual' });
  await tirou('ACUM2', servico.JES!, [17, 18]);
  // a ordem não segue o índice: OA0 (0 PJES, índice 40), OC1 (1 PJES, índice 0), OB2 (2 PJES, índice 0,5) e OD3 (3 PJES, índice 2,7)
  for (const d of [20, 21, 22, 23, 24]) await marcar('OA0', dia(d), 8 * H, 16 * H);
  await marcar('OB2', dia(20), 8 * H, 16 * H);
  await marcar('OD3', dia(20), 8 * H, 16 * H);
  for (const d of [21, 22, 23, 24, 25, 26, 27]) await marcar('OD3', dia(d), 8 * H, 16 * H);
  await tirou('OC1', servico.JES!, [20]);
  await tirou('OB2', servico.JES!, [21, 22]);
  await tirou('OD3', servico.JES!, [23, 24, 25]);
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('o voluntariado do mês de cada candidato (6.320)', () => {
  it('soma as horas marcadas no mês, unindo as que se sobrepõem', async () => {
    expect(await doMes('SOMA')).toEqual({ marcado: 12 * H, emDiasVermelhos: 0, escalado: 0 });
  });

  it('as horas que um serviço apagou contam, e a hora que está nas duas não conta duas vezes', async () => {
    // 18h–22h que ficou + 20h–24h que um serviço apagou = 18h–24h: 6h, e não 6h + 2h
    expect((await doMes('APAGADA')).marcado).toBe(6 * H);
    // o pedaço com fim "24:00" vale o dia inteiro: 1440 minutos
    expect((await doMes('APAGADA2')).marcado).toBe(1440);
  });

  it('dias vermelhos: sábado, domingo e o feriado da unidade e das de cima; o feriado de uma unidade irmã não é', async () => {
    // 8h no sábado 5, no domingo 6 e na terça 8 (feriado do 2º GB) são vermelhas; a quarta 9 (feriado da 2ª SB) e a quinta 10 entram só no marcado
    expect(await doMes('VERMELHO')).toEqual({ marcado: 5 * 8 * H, emDiasVermelhos: 3 * 8 * H, escalado: 0 });
  });

  it('a marca que passa da meia-noite conta cada parte no seu dia', async () => {
    // 20h–24h na sexta (4h, fora do vermelho) e 0h–8h no sábado (8h, no vermelho)
    expect(await doMes('MEIANOITE')).toEqual({ marcado: 12 * H, emDiasVermelhos: 8 * H, escalado: 0 });
  });

  it('escalado: só PJES e Diárias do mês, com a duração do turno', async () => {
    // JES 8h + Bioma 8h; o Pronto e o JES de novembro não entram
    expect((await doMes('ESC1')).escalado).toBe(16 * H);
    // o PJES das 20h às 8h do dia 31 conta as 12h inteiras
    expect((await doMes('ESC2')).escalado).toBe(12 * H);
  });

  it('cada id vem no mapa, com zeros quando não há nada; lista vazia não consulta', async () => {
    expect(await doMes('ZERO')).toEqual({ marcado: 0, emDiasVermelhos: 0, escalado: 0 });
    let consultas = 0;
    const vigiado = { query: (sql: string, params?: unknown[]) => { consultas++; return api.banco.query(sql, params as never); } } as unknown as Consulta;
    expect((await voluntariadoDoMesDe(vigiado, [], MES, api.ids.secao)).size).toBe(0);
    expect(consultas).toBe(0);
    const dois = await voluntariadoDoMesDe(vigiado, [militar.ZERO!, militar.SOMA!], MES, api.ids.secao);
    expect([dois.size, consultas]).toEqual([2, 1]);
  });
});

describe('a consulta devolve só quem tem alguma coisa (6.320)', () => {
  it('quem não tem nenhum minuto fica de fora das linhas, e o mapa continua trazendo todos os ids, com zeros', async () => {
    let linhas = -1;
    const vigiado = { query: async (sql: string, params?: unknown[]) => { const r = await api.banco.query(sql, params as never); linhas = r.rows.length; return r; } } as unknown as Consulta;
    const mapa = await voluntariadoDoMesDe(vigiado, [militar.ZERO!, militar.SOMA!, militar.ESC2!], MES, api.ids.secao);
    // SOMA só tem marcação, ESC2 só tem serviço; o ZERO não tem nada e não vem do banco
    expect(linhas).toBe(2);
    expect(mapa.size).toBe(3);
    expect(mapa.get(militar.ZERO!)).toEqual({ marcado: 0, emDiasVermelhos: 0, escalado: 0 });
    expect(mapa.get(militar.SOMA!)).toEqual({ marcado: 12 * H, emDiasVermelhos: 0, escalado: 0 });
    expect(mapa.get(militar.ESC2!)).toEqual({ marcado: 0, emDiasVermelhos: 0, escalado: 12 * H });
  });
});

describe('os números nos candidatos da vaga', () => {
  it('numa vaga de PJES, os números vêm nos quatro grupos', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
    expect(r.aptos.find((a) => a.nomeGuerra === 'COSTA')!.voluntariadoDoMes).toEqual({ marcado: 8 * H, emDiasVermelhos: 0, escalado: 0 });
    expect(r.aptos.find((a) => a.nomeGuerra === 'EXTERNO')).toMatchObject({ externo: true, voluntariadoDoMes: { marcado: 4 * H, emDiasVermelhos: 0, escalado: 0 } });
    expect(r.emChoque.find((a) => a.nomeGuerra === 'CHOQ2')!.voluntariadoDoMes).toEqual({ marcado: 8 * H, emDiasVermelhos: 0, escalado: 16 * H });
    expect(r.acumular.find((a) => a.nomeGuerra === 'ACUM2')!.voluntariadoDoMes).toEqual({ marcado: 8 * H, emDiasVermelhos: 0, escalado: 24 * H });
  });

  it('numa vaga só do Pronto, ninguém leva os números', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.PRONTO));
    const todos = [...r.aptos, ...r.emChoque, ...r.acumular];
    expect(todos.length).toBeGreaterThan(0);
    expect(todos.every((x) => x.voluntariadoDoMes === undefined)).toBe(true);
  });

  it('o Trocar da Grade recebe os mesmos números (a leitura é a mesma)', async () => {
    const trocado = await inserir(api.banco, 'alocacao', { militar_id: militar.ESC2, escala_id: escala, servico_id: servico.JES!.id, turno_id: servico.JES!.turno, data: dia(19), guarnicao_id: abt, funcao_id: combatente, origem: 'manual' });
    const r = (await opcoesDeTroca(api.banco, trocado))!;
    expect(r.livres.aptos.find((a) => a.nomeGuerra === 'COSTA')!.voluntariadoDoMes).toEqual({ marcado: 8 * H, emDiasVermelhos: 0, escalado: 0 });
  });

  it('a ordem dos candidatos não muda: quem tirou menos PJES vem primeiro, qualquer que seja o índice', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
    const escolhidos = nomes(r).filter((n) => ['OA0', 'OB2', 'OC1', 'OD3'].includes(n));
    // PJES: OA0 0, OC1 1, OB2 2, OD3 3; os índices (40, 0, 0,5 e 2,7) não seguem essa ordem
    expect(escolhidos).toEqual(['OA0', 'OC1', 'OB2', 'OD3']);
    const indice = (n: string) => r.aptos.find((a) => a.nomeGuerra === n)!.voluntariadoDoMes!;
    expect([indice('OA0'), indice('OC1')].map((v) => [v.marcado, v.escalado])).toEqual([[40 * H, 0], [0, 8 * H]]);
  });

  it('o tráfego: uma consulta a mais, qualquer que seja o número de candidatos, e a vaga de Pronto não a faz', async () => {
    const contagens = async (faixa: { inicio: string; fim: string }) => {
      let n = 0;
      const vigiado = { query: (sql: string, params?: unknown[]) => { if (/with marcas as/.test(sql)) n++; return api.banco.query(sql, params as never); } } as unknown as Consulta;
      await avaliarCandidatos(vigiado, vaga(faixa));
      return n;
    };
    expect(await contagens(FAIXA.JES)).toBe(1);
    expect(await contagens(FAIXA.PRONTO)).toBe(0);
    const poucos = await noPedido(() => avaliarCandidatos(api.banco, vaga(FAIXA.JES)));
    for (let i = 0; i < 50; i++) {
      await criarMilitar(`MASSA${i}`, 300 + i);
      await marcar(`MASSA${i}`, dia(2 + (i % 20)), 8 * H, 16 * H);
      await tirou(`MASSA${i}`, servico.JES!, [11 + (i % 15)]);
    }
    const muitos = await noPedido(() => avaliarCandidatos(api.banco, vaga(FAIXA.JES)));
    expect(muitos.medida.consultas).toBe(poucos.medida.consultas);
    expect(await contagens(FAIXA.JES)).toBe(1);
  }, 120_000);
});

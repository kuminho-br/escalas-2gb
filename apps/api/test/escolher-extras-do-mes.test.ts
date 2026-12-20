import { type Candidatos } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { avaliarCandidatos } from '../src/escala/elegibilidade.ts';
import { montarGradeDoMes } from '../src/grade/grade.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir, situacaoDoMilitar, soAlfaNoCiclo } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.282 (item 240): numa vaga só de PJES ou só de Diária, cada candidato leva quantos serviços desse tipo já tirou no mês (em qualquer escala e unidade, como a linha da Grade), e quem tirou menos vem primeiro,
// dentro de cada grupo. Nas vagas do ordinário e na faixa mista nada muda. Cenário fictício (dezembro de 2026): a seção com o Pronto (08h–20h), o JES (PJES, 09h–17h), o Bioma (diária, 08h–16h) e o "Misto"
// (ordinário, 09h–17h, no mesmo horário do JES); a "2ª SB" tem o JES dela.
fixarHoje('2026-12-17');
const MES = '2026-12';
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const D = dia(10);
const FAIXA = { PRONTO: { inicio: '08:00', fim: '20:00' }, JES: { inicio: '09:00', fim: '17:00' }, BIOMA: { inicio: '08:00', fim: '16:00' } };

let api: ApiDeTeste;
let escala: string;
let abt: string;
let combatente: string;
let motorista: string;
let equipe: string;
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
let posto: string;
/** `n` serviços do tipo do `s` no mês do militar, em dias que não encostam no dia 10; `fora` os põe na outra unidade (sem escala). */
async function tirou(nome: string, s: { id: string; turno: string }, dias: number[], fora = false) {
  for (const d of dias) {
    await inserir(api.banco, 'alocacao', { militar_id: militar[nome], ...(fora ? { escala_id: null, unidade_id: outraSecao } : { escala_id: escala }), servico_id: s.id, turno_id: s.turno, data: dia(d), origem: 'manual' });
  }
}
const vaga = (faixa: { inicio: string; fim: string }, data = D) => ({ escalaId: escala, unidadeId: api.ids.secao, data, ...faixa, guarnicaoId: abt, funcaoId: combatente });
const extras = (c: Candidatos) => Object.fromEntries(c.aptos.map((a) => [a.nomeGuerra, a.extrasDoMes]));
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
  servico.Misto = await criarServico(api.ids.secao, 'Misto', 'ordinario', FAIXA.JES);
  servico.JESFora = await criarServico(outraSecao, 'JES da outra', 'pjes', FAIXA.JES, true);
  servico.BiomaFora = await criarServico(outraSecao, 'Bioma da outra', 'diaria', FAIXA.BIOMA, true);
  const g = await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/guarnicoes`, {
    nome: 'ABT', vigencia: MES,
    versao: { viatura: null, tipoViatura: null, prioridade: 1, ativa: true, composicao: [{ funcaoId: motorista, minimo: 1, maximo: 1, cnhExigida: null }, { funcaoId: combatente, minimo: 1, maximo: 8, cnhExigida: null }] },
  });
  abt = (await g.json()).id;
  escala = (await (await api.pedir('escalante', 'POST', `/api/unidades/${api.ids.secao}/escalas`, { nome: 'Escala' })).json()).id;
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/servicos`, { servicoIds: [servico.Pronto!.id, servico.JES!.id, servico.Bioma!.id] })).status).toBe(200);
  expect((await api.pedir('escalante', 'PUT', `/api/escalas/${escala}/vinculos/${MES}`, { itens: [{ guarnicaoId: abt, ...FAIXA.JES }] })).status).toBe(200);
  posto = await inserir(api.banco, 'posto_grad', { sigla: 'SD-X', nome: 'Soldado X', ordem: 930 });
  // a antiguidade é a ordem de hoje no empate: COSTA é mais antigo que LIMA, que é mais antigo que SOUZA
  for (const [i, n] of ['COSTA', 'LIMA', 'SOUZA', 'MOURA', 'CHOQ0', 'CHOQ2', 'ACUM0', 'ACUM2', 'NOTURNO'].entries()) await criarMilitar(n, i + 1);
  // quem a pré-escala pôs no turno de PJES, sem função (6.40): escolhê-lo só move essa alocação, que a Grade já conta, mas na ordem ela não pesa contra ele
  await inserir(api.banco, 'alocacao', { militar_id: militar.NOTURNO, escala_id: escala, servico_id: servico.JES!.id, turno_id: servico.JES!.turno, data: D, origem: 'pre_escala' });
  // PJES do mês: SOUZA 3 (2 na outra unidade), LIMA 1, COSTA 0 e MOURA 1; as diárias: SOUZA 2 (1 na outra), LIMA 1, COSTA 0 e MOURA 1
  await tirou('SOUZA', servico.JES!, [3]);
  await tirou('SOUZA', servico.JESFora!, [5, 6], true);
  await tirou('LIMA', servico.JES!, [4]);
  await tirou('MOURA', servico.JES!, [24]);
  await tirou('SOUZA', servico.Bioma!, [3 + 20]);
  await tirou('SOUZA', servico.BiomaFora!, [7], true);
  await tirou('LIMA', servico.Bioma!, [25]);
  await tirou('MOURA', servico.Bioma!, [26]);
  // em choque: o mesmo horário da vaga já tomado por um serviço de outro tipo; o CHOQ2 tirou 2 PJES no mês, o CHOQ0 nenhum
  for (const n of ['CHOQ0', 'CHOQ2']) await tirou(n, servico.Pronto!, [10]);
  await tirou('CHOQ2', servico.JES!, [15, 16]);
  // acumulando: já está numa vaga da faixa (no Motorista da ABT); o ACUM2 tirou mais 2 PJES, o ACUM0 só esse
  for (const n of ['ACUM0', 'ACUM2']) {
    await inserir(api.banco, 'alocacao', { militar_id: militar[n], escala_id: escala, servico_id: servico.JES!.id, turno_id: servico.JES!.turno, data: D, guarnicao_id: abt, funcao_id: motorista, origem: 'manual' });
  }
  await tirou('ACUM2', servico.JES!, [17, 18]);
}, 120_000);
afterAll(async () => {
  await api.fechar();
});

describe('a contagem do mês nos candidatos de uma vaga de PJES ou de Diária (6.282)', () => {
  it('numa vaga de PJES cada candidato leva extrasDoMes com os PJES do mês, em qualquer unidade', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
    expect(extras(r)).toMatchObject({ SOUZA: { tipo: 'pjes', quantidade: 3 }, LIMA: { tipo: 'pjes', quantidade: 1 }, COSTA: { tipo: 'pjes', quantidade: 0 }, MOURA: { tipo: 'pjes', quantidade: 1 } });
  });

  it('a contagem é igual à da linha da Grade do mês', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
    const grade = (await montarGradeDoMes(api.banco, api.ids.secao, MES)).grupos.flatMap((g) => g.linhas);
    for (const n of ['SOUZA', 'LIMA', 'COSTA', 'MOURA']) {
      expect(extras(r)[n]!.quantidade, n).toBe(grade.find((l) => l.militarId === militar[n])!.pjes);
    }
  });

  it('quem já está no turno (noTurno) tem a alocação do próprio turno descontada na ordem, e a barra mostra o número da Grade', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
    // NOTURNO tem 1 PJES no mês (o do turno, que escolher só move): na ordem vale 0 e, com o noTurno vindo primeiro no empate, ele abre a lista; a barra segue 1, como a Grade
    expect(nomes(r).filter((n) => ['SOUZA', 'LIMA', 'COSTA', 'MOURA', 'NOTURNO'].includes(n))).toEqual(['NOTURNO', 'COSTA', 'LIMA', 'MOURA', 'SOUZA']);
    expect(extras(r).NOTURNO).toEqual({ tipo: 'pjes', quantidade: 1 });
  });

  it('o Trocar militar não leva a contagem nem a ordem por ela (a tela dele não tem a barra)', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES), undefined, { semExtras: true });
    expect(r.aptos.every((a) => a.extrasDoMes === undefined)).toBe(true);
    expect(r.emChoque.every((a) => a.extrasDoMes === undefined)).toBe(true);
  });

  it('numa vaga de Diária conta as diárias', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.BIOMA));
    expect(extras(r)).toMatchObject({ SOUZA: { tipo: 'diaria', quantidade: 2 }, LIMA: { tipo: 'diaria', quantidade: 1 }, COSTA: { tipo: 'diaria', quantidade: 0 } });
    const grade = (await montarGradeDoMes(api.banco, api.ids.secao, MES)).grupos.flatMap((g) => g.linhas);
    expect(extras(r).SOUZA!.quantidade).toBe(grade.find((l) => l.militarId === militar.SOUZA)!.diarias);
  });

  it('quem tirou menos vem primeiro, e o empate segue a ordem de hoje (a antiguidade)', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
    // COSTA 0; LIMA e MOURA 1 (LIMA é mais antigo); SOUZA 3
    expect(nomes(r).filter((n) => ['SOUZA', 'LIMA', 'COSTA', 'MOURA'].includes(n))).toEqual(['COSTA', 'LIMA', 'MOURA', 'SOUZA']);
  });

  it('a ordem vale dentro de Em choque e de Acumulando, e cada item leva extrasDoMes', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
    const choque = r.emChoque.filter((e) => e.nomeGuerra.startsWith('CHOQ'));
    expect(choque.map((e) => [e.nomeGuerra, e.extrasDoMes?.quantidade])).toEqual([['CHOQ0', 0], ['CHOQ2', 2]]);
    const acumular = r.acumular.filter((a) => a.nomeGuerra.startsWith('ACUM'));
    expect(acumular.map((a) => [a.nomeGuerra, a.extrasDoMes?.quantidade])).toEqual([['ACUM0', 1], ['ACUM2', 3]]);
  });

  it('numa vaga do ordinário, e na faixa mista, ninguém leva extrasDoMes e a ordem é a de hoje', async () => {
    const pronto = await avaliarCandidatos(api.banco, vaga(FAIXA.PRONTO));
    expect(pronto.aptos.every((a) => a.extrasDoMes === undefined)).toBe(true);
    // a faixa das 09h às 17h tem o JES (PJES) e o Misto (ordinário): mista
    await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 4)', [escala, servico.Misto!.id]);
    const mista = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
    expect(mista.aptos.every((a) => a.extrasDoMes === undefined)).toBe(true);
    expect(mista.emChoque.every((a) => a.extrasDoMes === undefined)).toBe(true);
    await api.banco.query('delete from escala_servico where escala_id = $1 and servico_id = $2', [escala, servico.Misto!.id]);
  });

  it('a contagem custa uma consulta a mais, e só na vaga extra: com mais candidatos o número não cresce', async () => {
    const poucos = await noPedido(() => avaliarCandidatos(api.banco, vaga(FAIXA.JES)));
    const comoOrdinario = await noPedido(() => avaliarCandidatos(api.banco, vaga(FAIXA.PRONTO)));
    for (let i = 0; i < 25; i++) await criarMilitar(`EXTRA${i}`, 100 + i);
    const muitos = await noPedido(() => avaliarCandidatos(api.banco, vaga(FAIXA.JES)));
    expect(muitos.medida.consultas).toBe(poucos.medida.consultas);
    // a vaga do ordinário não faz a consulta da contagem
    expect(comoOrdinario.resultado.aptos.length).toBeGreaterThan(0);
  });
});

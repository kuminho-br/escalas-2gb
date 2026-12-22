import { type Candidatos } from 'contratos';
import type { Consulta } from '../src/banco/banco.ts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { avaliarCandidatos } from '../src/escala/elegibilidade.ts';
import { opcoesDeTroca } from '../src/escala/trocar.ts';
import { montarGradeDoMes } from '../src/grade/grade.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { equipePadrao, inserir, situacaoDoMilitar, soAlfaNoCiclo } from './banco-teste.ts';
import { fixarHoje } from './relogio-fixo.ts';

// 6.282 (item 240) e 6.286: cada candidato leva quantos PJES e quantas diárias já tirou no mês (em qualquer escala e unidade, como a linha da Grade) dos tipos extras que a faixa tem, e cada serviço da escolha
// leva o tipo dele (`tipoExtra`). Quem tirou menos vem primeiro só quando a faixa é toda de um tipo extra, dentro de cada grupo. Cenário fictício (dezembro de 2026): a seção com o Pronto (08h–20h), o JES (PJES, 09h–17h), o Bioma (diária, 08h–16h) e o "Misto"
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
const servicosDe = (c: Candidatos, nome: string) => c.aptos.find((a) => a.nomeGuerra === nome)!.servicos.map((x) => [x.nome, (x as { tipoExtra?: string }).tipoExtra]);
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
    expect(extras(r)).toMatchObject({ SOUZA: { pjes: 3 }, LIMA: { pjes: 1 }, COSTA: { pjes: 0 }, MOURA: { pjes: 1 } });
    expect(extras(r).SOUZA).not.toHaveProperty('diaria');
    expect(servicosDe(r, 'SOUZA')).toEqual([['JES', 'pjes']]);
  });

  it('a contagem é igual à da linha da Grade do mês', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
    const grade = (await montarGradeDoMes(api.banco, api.ids.secao, MES)).grupos.flatMap((g) => g.linhas);
    for (const n of ['SOUZA', 'LIMA', 'COSTA', 'MOURA']) {
      expect(extras(r)[n]!.pjes, n).toBe(grade.find((l) => l.militarId === militar[n])!.pjes);
    }
  });

  it('quem já está no turno (noTurno) tem a alocação do próprio turno descontada na ordem, e a barra mostra o número da Grade', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
    // NOTURNO tem 1 PJES no mês (o do turno, que escolher só move): na ordem vale 0 e, com o noTurno vindo primeiro no empate, ele abre a lista; a barra segue 1, como a Grade
    expect(nomes(r).filter((n) => ['SOUZA', 'LIMA', 'COSTA', 'MOURA', 'NOTURNO'].includes(n))).toEqual(['NOTURNO', 'COSTA', 'LIMA', 'MOURA', 'SOUZA']);
    expect(extras(r).NOTURNO).toEqual({ pjes: 1 });
  });

  it('numa vaga de Diária conta as diárias', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.BIOMA));
    expect(extras(r)).toMatchObject({ SOUZA: { diaria: 2 }, LIMA: { diaria: 1 }, COSTA: { diaria: 0 } });
    expect(servicosDe(r, 'SOUZA')).toEqual([['Bioma', 'diaria']]);
    const grade = (await montarGradeDoMes(api.banco, api.ids.secao, MES)).grupos.flatMap((g) => g.linhas);
    expect(extras(r).SOUZA!.diaria).toBe(grade.find((l) => l.militarId === militar.SOUZA)!.diarias);
  });

  it('quem tirou menos vem primeiro, e o empate segue a ordem de hoje (a antiguidade)', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
    // COSTA 0; LIMA e MOURA 1 (LIMA é mais antigo); SOUZA 3
    expect(nomes(r).filter((n) => ['SOUZA', 'LIMA', 'COSTA', 'MOURA'].includes(n))).toEqual(['COSTA', 'LIMA', 'MOURA', 'SOUZA']);
  });

  it('a ordem vale dentro de Em choque e de Acumulando, e cada item leva extrasDoMes', async () => {
    const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
    const choque = r.emChoque.filter((e) => e.nomeGuerra.startsWith('CHOQ'));
    expect(choque.map((e) => [e.nomeGuerra, e.extrasDoMes?.pjes])).toEqual([['CHOQ0', 0], ['CHOQ2', 2]]);
    expect(r.emChoque.find((e) => e.nomeGuerra === 'CHOQ2')!.servicos.map((x) => (x as { tipoExtra?: string }).tipoExtra)).toEqual(['pjes']);
    const acumular = r.acumular.filter((a) => a.nomeGuerra.startsWith('ACUM'));
    expect(acumular.map((a) => [a.nomeGuerra, a.extrasDoMes?.pjes])).toEqual([['ACUM0', 1], ['ACUM2', 3]]);
    // o acúmulo leva o tipo do turno da alocação que já tem na faixa
    expect(acumular.every((a) => a.tipoExtra === 'pjes')).toBe(true);
  });

  it('numa vaga só do ordinário ninguém leva extrasDoMes nem tipoExtra', async () => {
    const pronto = await avaliarCandidatos(api.banco, vaga(FAIXA.PRONTO));
    expect(pronto.aptos.every((a) => a.extrasDoMes === undefined && a.servicos.every((x) => (x as { tipoExtra?: string }).tipoExtra === undefined))).toBe(true);
  });

  describe('faixa mista: Misto (ordinário) e JES (PJES) no mesmo horário (6.286)', () => {
    beforeAll(async () => {
      await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 4)', [escala, servico.Misto!.id]);
    });
    afterAll(async () => {
      await api.banco.query('delete from escala_servico where escala_id = $1 and servico_id = $2', [escala, servico.Misto!.id]);
    });

    it('cada serviço leva o próprio tipo: o ordinário sem tipoExtra, o JES com pjes; a contagem de PJES vem em extrasDoMes', async () => {
      const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
      expect(servicosDe(r, 'SOUZA')).toEqual([['JES', 'pjes'], ['Misto', undefined]].sort());
      expect(extras(r).SOUZA).toEqual({ pjes: 3 });
    });

    it('a ordem é a de antes (a antiguidade), e não a de quem tirou menos', async () => {
      const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
      // por antiguidade: COSTA, LIMA, SOUZA, MOURA, mesmo com o SOUZA tendo 3 PJES e o MOURA, 1
      expect(nomes(r).filter((n) => ['SOUZA', 'LIMA', 'COSTA', 'MOURA'].includes(n))).toEqual(['COSTA', 'LIMA', 'SOUZA', 'MOURA']);
    });
  });

  describe('faixa PJES + Diária no mesmo horário (6.286)', () => {
    let plantao: { id: string; turno: string };
    beforeAll(async () => {
      plantao = await criarServico(api.ids.secao, 'Plantão extra', 'diaria', FAIXA.JES);
      await api.banco.query('insert into escala_servico (escala_id, servico_id, ordem) values ($1, $2, 5)', [escala, plantao.id]);
    });
    afterAll(async () => {
      await api.banco.query('delete from escala_servico where escala_id = $1 and servico_id = $2', [escala, plantao.id]);
    });

    it('extrasDoMes traz os dois tipos, e cada serviço o tipo dele', async () => {
      const r = await avaliarCandidatos(api.banco, vaga(FAIXA.JES));
      expect(extras(r)).toMatchObject({ SOUZA: { pjes: 3, diaria: 2 }, LIMA: { pjes: 1, diaria: 1 }, COSTA: { pjes: 0, diaria: 0 } });
      expect(servicosDe(r, 'SOUZA')).toEqual([['JES', 'pjes'], ['Plantão extra', 'diaria']]);
    });
  });

  it('a contagem é uma consulta só, com 3 e com 30 candidatos, e a faixa sem tipo extra não a faz', async () => {
    const contagens = async (faixa: { inicio: string; fim: string }) => {
      let n = 0;
      const vigiado = { query: (sql: string, params?: unknown[]) => { if (/s\.tipo = any/.test(sql)) n++; return api.banco.query(sql, params as never); } } as unknown as Consulta;
      await avaliarCandidatos(vigiado, vaga(faixa));
      return n;
    };
    expect(await contagens(FAIXA.JES)).toBe(1);
    expect(await contagens(FAIXA.PRONTO)).toBe(0);
    const poucos = await noPedido(() => avaliarCandidatos(api.banco, vaga(FAIXA.JES)));
    for (let i = 0; i < 25; i++) await criarMilitar(`EXTRA${i}`, 100 + i);
    const muitos = await noPedido(() => avaliarCandidatos(api.banco, vaga(FAIXA.JES)));
    expect(muitos.medida.consultas).toBe(poucos.medida.consultas);
    expect(await contagens(FAIXA.JES)).toBe(1);
  });
});

// 6.295 (item 257): o "Trocar militar" tem a mesma barra e a mesma ordem do "Escolher militar", pela regra da 6.286 (a barra segue o serviço da escolha; a ordem por quem tirou menos só vale numa vaga toda de um tipo
// extra). Roda por último: cria o militar que vai ser trocado e uma alocação dele em cada faixa.
describe('o Trocar militar com a barra de PJES e diárias (6.295)', () => {
  const alocacoes: Record<string, string> = {};
  beforeAll(async () => {
    await criarMilitar('TROCADO', 40);
    const alocar = (nome: string, s: { id: string; turno: string }) => inserir(api.banco, 'alocacao', { militar_id: militar.TROCADO, escala_id: escala, servico_id: s.id, turno_id: s.turno, data: D, guarnicao_id: abt, funcao_id: combatente, origem: 'manual' });
    alocacoes.JES = await alocar('JES', servico.JES!);
    alocacoes.Bioma = await alocar('Bioma', servico.Bioma!);
    alocacoes.Pronto = await alocar('Pronto', servico.Pronto!);
  });
  const trocar = async (nome: string) => (await opcoesDeTroca(api.banco, alocacoes[nome]!))!;
  const aptos = (r: Awaited<ReturnType<typeof trocar>>) => r.livres.aptos.filter((a) => ['SOUZA', 'LIMA', 'COSTA', 'MOURA'].includes(a.nomeGuerra));

  it('numa vaga de PJES, os livres levam a contagem de PJES e vêm por quem tirou menos, e quem sai não aparece', async () => {
    const r = await trocar('JES');
    expect(aptos(r).map((a) => [a.nomeGuerra, a.extrasDoMes])).toEqual([['COSTA', { pjes: 0 }], ['LIMA', { pjes: 1 }], ['MOURA', { pjes: 1 }], ['SOUZA', { pjes: 3 }]]);
    expect(aptos(r)[0]!.servicos.map((x) => (x as { tipoExtra?: string }).tipoExtra)).toEqual(['pjes']);
    expect(r.livres.aptos.some((a) => a.nomeGuerra === 'TROCADO')).toBe(false);
  });

  it('a ordem e a contagem valem também em Em choque e em Acumulando', async () => {
    const r = await trocar('JES');
    expect(r.livres.emChoque.filter((e) => e.nomeGuerra.startsWith('CHOQ')).map((e) => [e.nomeGuerra, e.extrasDoMes?.pjes])).toEqual([['CHOQ0', 0], ['CHOQ2', 2]]);
    expect(r.livres.acumular.filter((a) => a.nomeGuerra.startsWith('ACUM')).map((a) => [a.nomeGuerra, a.extrasDoMes?.pjes])).toEqual([['ACUM0', 1], ['ACUM2', 3]]);
  });

  it('numa vaga de Diária, a contagem é a de diárias', async () => {
    const r = await trocar('Bioma');
    expect(aptos(r).map((a) => [a.nomeGuerra, a.extrasDoMes])).toEqual([['COSTA', { diaria: 0 }], ['LIMA', { diaria: 1 }], ['MOURA', { diaria: 1 }], ['SOUZA', { diaria: 2 }]]);
  });

  it('numa vaga de Pronto, nenhum candidato leva contagem nem tipo, e a ordem é a de antes', async () => {
    const r = await trocar('Pronto');
    expect(r.livres.aptos.every((a) => a.extrasDoMes === undefined && a.servicos.every((x) => (x as { tipoExtra?: string }).tipoExtra === undefined))).toBe(true);
    expect(aptos(r).map((a) => a.nomeGuerra)).toEqual(['COSTA', 'LIMA', 'SOUZA', 'MOURA']);
  });

  it('o Trocar faz a mesma consulta de contagem, uma só, e a vaga de Pronto não a faz', async () => {
    const contagens = async (id: string) => {
      let n = 0;
      const vigiado = { query: (sql: string, params?: unknown[]) => { if (/s\.tipo = any/.test(sql)) n++; return api.banco.query(sql, params as never); } } as unknown as Consulta;
      await opcoesDeTroca(vigiado, id);
      return n;
    };
    expect(await contagens(alocacoes.JES!)).toBe(1);
    expect(await contagens(alocacoes.Pronto!)).toBe(0);
  });
});

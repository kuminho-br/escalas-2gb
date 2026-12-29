import { somarMeses, type EscalaDoMes, type OcupanteDaVaga } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { noPedido } from '../src/banco/medidor.ts';
import { hojeRecife } from '../src/datas.ts';
import { montarEscalaDoMes } from '../src/escala/leitura.ts';
import { antesDasPermutas } from '../src/permutas/antes-das-permutas.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';
import { diaDoMes, militarDeTeste, montarPermuta, type BaseDaPermuta, type OpcoesDaPermuta } from './cenario-da-permuta.ts';

// 6.321, Tarefa 1: a leitura da alocação de antes das permutas autorizadas e a opção da escala do mês. Cenário fictício (D7): a 1ª SB, um serviço ordinário das 8h às 16h, uma guarnição com
// Combatente e Motorista, e os militares ALFA e BRAVO (a permuta troca o dia 3 de um pelo dia 10 do outro).
let api: ApiDeTeste;
let base: BaseDaPermuta;
let abt: string;
let outraGuarnicao: string;
let turnoB: string;
const mes = somarMeses(hojeRecife().slice(0, 7), 1);

/** Uma escala com o serviço e a guarnição vinculados (a escala do mês só mostra a guarnição que a escala usa). */
async function novaEscala(nome: string): Promise<string> {
  const escala = await inserir(api.banco, 'escala', { unidade_id: base.secao, nome, titulo: nome, militares_doc: 'todos', dias_doc: 'todos' });
  await inserir(api.banco, 'escala_servico', { escala_id: escala, servico_id: base.servico, ordem: 1 }, 'escala_id');
  const versao = await inserir(api.banco, 'escala_vinculo_versao', { escala_id: escala, vigencia_desde: `${mes}-01` });
  await inserir(api.banco, 'escala_guarnicao', { versao_id: versao, guarnicao_id: abt, inicio: '08:00', fim: '16:00' });
  return escala;
}
const permutar = async (nome: string, o: OpcoesDaPermuta = {}) => {
  const escala = await novaEscala(nome);
  return { escala, ...(await montarPermuta(api, base, escala, o)) };
};
const ocupantesDo = (e: EscalaDoMes, dia: number, funcao: string): OcupanteDaVaga[] =>
  e.dias.find((d) => d.data === diaDoMes(base, dia))!.faixas.flatMap((f) => f.guarnicoes.flatMap((g) => g.funcoes.filter((fn) => fn.funcao === funcao).flatMap((fn) => fn.ocupantes)));
const doMes = (escala: string, opcoes?: { antesDasPermutas?: boolean }) => montarEscalaDoMes(api.banco, escala, mes, undefined, base.secao, opcoes);

beforeAll(async () => {
  api = await montarApi();
  const secao = api.ids.secao;
  const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
  const combatente = await inserir(api.banco, 'funcao', { unidade_id: secao, nome: 'Combatente' });
  const motorista = await inserir(api.banco, 'funcao', { unidade_id: secao, nome: 'Motorista' });
  const servico = await inserir(api.banco, 'servico', { unidade_id: secao, nome: 'Pronto de teste', tipo: 'ordinario', cor: '#2F8F5B' });
  const turno = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '16:00' });
  const composicao = [combatente, motorista].map((funcaoId) => ({ funcaoId, minimo: 1, maximo: 3, cnhExigida: null }));
  const g = await api.pedir('escalante', 'POST', `/api/unidades/${secao}/guarnicoes`, { nome: 'ABT', vigencia: mes, versao: { viatura: 'ABT 01', tipoViatura: 'Auto bomba tanque', prioridade: 1, ativa: true, composicao } });
  abt = ((await g.json()) as { id: string }).id;
  base = { secao, mes, servico, turno, guarnicao: abt, combatente, motorista, posto };
  // para as mudanças do gestor só de guarnição e só de turno (C3): uma segunda guarnição com as mesmas funções e um segundo turno do mesmo serviço
  const g2 = await api.pedir('escalante', 'POST', `/api/unidades/${secao}/guarnicoes`, { nome: 'ABT 2', vigencia: mes, versao: { viatura: 'ABT 02', tipoViatura: 'Auto bomba tanque', prioridade: 2, ativa: true, composicao } });
  outraGuarnicao = ((await g2.json()) as { id: string }).id;
  turnoB = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'B', inicio: '16:00', fim: '20:00' });
}, 600000);
afterAll(async () => {
  await api.fechar();
});

describe('antesDasPermutas: a alocação como estava antes da permuta autorizada (6.321)', () => {
  it('devolve o militar e a vaga de antes da permuta autorizada', async () => {
    const { alfa, bravo, a3, a10 } = await permutar('Devolve o original');
    const mapa = await antesDasPermutas(api.banco, [a3, a10]);
    expect([...mapa.keys()].sort()).toEqual([a3, a10].sort());
    expect(mapa.get(a3)).toMatchObject({ militarId: alfa.id, nomeGuerra: 'ALFA', matricula: alfa.matricula, posto: 'SD', guarnicaoId: abt, guarnicao: 'ABT', funcaoId: base.combatente, funcao: 'Combatente' });
    expect(mapa.get(a10)).toMatchObject({ militarId: bravo.id, nomeGuerra: 'BRAVO', matricula: bravo.matricula, guarnicaoId: abt, funcaoId: base.combatente });
  });

  it('a lista vazia não consulta', async () => {
    const { resultado, medida } = await noPedido(() => antesDasPermutas(api.banco, []));
    expect(resultado.size).toBe(0);
    expect(medida.consultas).toBe(0);
  });

  it('a pendente, a recusada e a desfeita não voltam atrás (C2)', async () => {
    // a alocação já com o militar novo em todas, para que só a situação da permuta decida: sem ela, a conferência do C3 deixaria a alocação voltar
    for (const situacao of ['aguardando_aceite', 'aguardando_aprovacao', 'recusada', 'desfeita'] as const) {
      const { a3, a10 } = await permutar(`C2 ${situacao}`, { situacao, aplicada: true });
      expect((await antesDasPermutas(api.banco, [a3, a10])).size, situacao).toBe(0);
    }
  });

  it('a permuta desfeita, com as alocações já devolvidas, também não muda nada', async () => {
    const { a3, a10 } = await permutar('Desfeita e devolvida', { situacao: 'desfeita', aplicada: false });
    expect((await antesDasPermutas(api.banco, [a3, a10])).size).toBe(0);
  });

  it('a alocação mudada pelo gestor depois da permuta vale como está, e a outra volta (C3)', async () => {
    const charlie = await militarDeTeste(api, base, 'CHARLIE');
    // o gestor trocou o militar
    const trocou = await permutar('C3 militar');
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [trocou.a3, charlie.id]);
    expect([...(await antesDasPermutas(api.banco, [trocou.a3, trocou.a10])).keys()]).toEqual([trocou.a10]);
    // o gestor mudou a vaga
    const mudou = await permutar('C3 vaga');
    await api.banco.query('update alocacao set funcao_id = $2 where id = $1', [mudou.a3, base.motorista]);
    expect([...(await antesDasPermutas(api.banco, [mudou.a3, mudou.a10])).keys()]).toEqual([mudou.a10]);
    // o gestor pôs um acúmulo
    const acumulou = await permutar('C3 acúmulo');
    await inserir(api.banco, 'alocacao_acumulo', { alocacao_id: acumulou.a3, guarnicao_id: abt, funcao_id: base.motorista });
    expect([...(await antesDasPermutas(api.banco, [acumulou.a3, acumulou.a10])).keys()]).toEqual([acumulou.a10]);
  });

  // cada condição da conferência vale sozinha: o gestor mexeu em uma só coisa da alocação, e essa alocação fica como está
  it.each([
    ['a guarnição', 'guarnicao_id', () => outraGuarnicao],
    ['o dia', 'data', () => diaDoMes(base, 5)],
    ['o turno', 'turno_id', () => turnoB],
  ] as const)('só %s mudou depois da permuta: essa alocação fica como está, e a outra volta (C3)', async (quem, coluna, valor) => {
    const { a3, a10 } = await permutar(`C3 só ${quem}`);
    await api.banco.query(`update alocacao set ${coluna} = $2 where id = $1`, [a3, valor()]);
    expect([...(await antesDasPermutas(api.banco, [a3, a10])).keys()]).toEqual([a10]);
  });

  it('a permuta recusada ou desfeita, com o item ainda vigente, não volta atrás: a situação vale sozinha (C2)', async () => {
    for (const situacao of ['recusada', 'desfeita'] as const) {
      const { a3, a10 } = await permutar(`C2 ${situacao} com item vigente`, { situacao, vigente: true, aplicada: true });
      expect((await antesDasPermutas(api.banco, [a3, a10])).size, situacao).toBe(0);
    }
  });

  it('o item que não está mais vigente numa permuta autorizada não volta atrás: o vigente vale sozinho (C2)', async () => {
    const { a3, a10 } = await permutar('C2 autorizada com item não vigente', { situacao: 'autorizada', vigente: false, aplicada: true });
    expect((await antesDasPermutas(api.banco, [a3, a10])).size).toBe(0);
  });
});

describe('a escala do mês com a opção antesDasPermutas (6.321)', () => {
  it('mostra o original na vaga original, sem a marca da permuta', async () => {
    const { escala, alfa, bravo } = await permutar('Opção ligada');
    const e = await doMes(escala, { antesDasPermutas: true });
    const dia3 = ocupantesDo(e, 3, 'Combatente');
    expect(dia3.map((o) => o.nomeGuerra)).toEqual(['ALFA']);
    expect(dia3[0]).toMatchObject({ militarId: alfa.id, matricula: alfa.matricula, posto: 'SD' });
    expect(dia3[0]!.permuta).toBeUndefined();
    const dia10 = ocupantesDo(e, 10, 'Combatente');
    expect(dia10.map((o) => o.nomeGuerra)).toEqual(['BRAVO']);
    expect(dia10[0]).toMatchObject({ militarId: bravo.id });
    expect(dia10[0]!.permuta).toBeUndefined();
  });

  it('sem a opção, a escala do mês segue com quem entrou e a marca', async () => {
    const { escala } = await permutar('Opção desligada');
    for (const e of [await doMes(escala), await doMes(escala, {}), await doMes(escala, { antesDasPermutas: false })]) {
      const dia3 = ocupantesDo(e, 3, 'Combatente');
      expect(dia3.map((o) => o.nomeGuerra)).toEqual(['BRAVO']);
      expect(dia3[0]!.permuta).toMatchObject({ deixou: { posto: 'SD', nomeGuerra: 'ALFA' } });
      expect(ocupantesDo(e, 10, 'Combatente').map((o) => o.nomeGuerra)).toEqual(['ALFA']);
    }
  });

  it('a alocação que o gestor mudou depois da permuta segue como está, com a marca; a outra volta', async () => {
    const charlie = await militarDeTeste(api, base, 'CHARLIE');
    const { escala, a3 } = await permutar('Opção com mudança do gestor');
    await api.banco.query('update alocacao set militar_id = $2 where id = $1', [a3, charlie.id]);
    const e = await doMes(escala, { antesDasPermutas: true });
    const dia3 = ocupantesDo(e, 3, 'Combatente');
    expect(dia3.map((o) => o.nomeGuerra)).toEqual(['CHARLIE']);
    // a mudada segue como está, e ainda leva a marca da permuta (quem a deixou foi o ALFA); a que voltou não leva
    expect(dia3[0]!.permuta).toMatchObject({ deixou: { posto: 'SD', nomeGuerra: 'ALFA' } });
    const dia10 = ocupantesDo(e, 10, 'Combatente');
    expect(dia10.map((o) => o.nomeGuerra)).toEqual(['BRAVO']);
    expect(dia10[0]!.permuta).toBeUndefined();
  });
});

describe('o tráfego da leitura de antes das permutas (6.321)', () => {
  // uma consulta a mais, qualquer que seja o número de alocações
  const consultasDaEscala = async (escala: string, opcoes?: { antesDasPermutas?: boolean }) => (await noPedido(() => doMes(escala, opcoes))).medida.consultas;

  it('com 2 e com 40 alocações (20 permutas), a opção custa uma consulta a mais', async () => {
    const pequena = await permutar('Tráfego com 2');
    const grande = await novaEscala('Tráfego com 40');
    for (let i = 1; i <= 20; i++) await montarPermuta(api, base, grande, { dias: [i, i] });
    const [semPequena, comPequena, semGrande, comGrande] = [
      await consultasDaEscala(pequena.escala),
      await consultasDaEscala(pequena.escala, { antesDasPermutas: true }),
      await consultasDaEscala(grande),
      await consultasDaEscala(grande, { antesDasPermutas: true }),
    ];
    expect(comPequena - semPequena).toBe(1);
    expect(comGrande - semGrande).toBe(1);
    expect(comGrande).toBe(comPequena);
    const quantas = (await montarEscalaDoMes(api.banco, grande, mes, undefined, base.secao, { antesDasPermutas: true })).dias.flatMap((d) => d.faixas.flatMap((f) => f.guarnicoes.flatMap((g) => g.funcoes.flatMap((fn) => fn.ocupantes)))).length;
    expect(quantas).toBe(40);
  });
});

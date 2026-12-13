import { somarMeses, type DiaDaEscala, type FaixaDoDia, type LetraTurno, type OcupanteDaVaga } from 'contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hojeRecife } from '../src/datas.ts';
import { resumoPorMilitar } from '../src/documentos/resumo-por-militar.ts';
import { antiguidadeDe } from '../src/enquete/quem.ts';
import { montarEscalaDoMes } from '../src/escala/leitura.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir, situacaoDoMilitar } from './banco-teste.ts';

// 6.173, Tarefa 1: as linhas do "Resumo por militar" do PDF da escala do mês. Dias montados à mão e militares fictícios; a permuta, pela leitura real da escala do mês (Review Focus 2).
type Antig = Map<string, { postoOrdem: number; antig: number | null }>;

// os militares inventados: o posto (e a ordem dele no cadastro), a antiguidade, o nome e a matrícula
const PESSOA: Record<string, { posto: string; ordem: number; antig: number | null; nome: string; matricula: string }> = {
  duarte: { posto: 'ST', ordem: 9, antig: 1, nome: 'DUARTE', matricula: '100001-1' },
  barreto: { posto: '2º SGT', ordem: 7, antig: 2, nome: 'BARRETO', matricula: '100002-2' },
  cardoso: { posto: '2º SGT', ordem: 7, antig: 5, nome: 'CARDOSO', matricula: '100003-3' },
  lima: { posto: 'CB', ordem: 4, antig: null, nome: 'LIMA', matricula: '100004-4' },
  pinto: { posto: 'SD', ordem: 2, antig: 3, nome: 'PINTO', matricula: '100005-5' },
  fora: { posto: 'SD', ordem: 2, antig: 1, nome: 'FORA', matricula: '100006-6' },
};
const antiguidade = (...quem: string[]): Antig => new Map(quem.map((q) => [q, { postoOrdem: PESSOA[q]!.ordem, antig: PESSOA[q]!.antig }]));

let n = 0;
const ocupante = (quem: string, o: Partial<OcupanteDaVaga> = {}): OcupanteDaVaga => ({
  alocacaoId: `a${++n}`, acumuloId: null, militarId: quem, posto: PESSOA[quem]!.posto, nomeGuerra: PESSOA[quem]!.nome, matricula: PESSOA[quem]!.matricula, motorista: false, cnh: [],
  servico: { id: 's1', nome: 'Pronto', cor: '#2F8F5B' }, letra: 'A', acumulaCom: [], ...o,
});
/** Uma faixa com uma guarnição de uma função por lista de ocupantes (e quem está sem posto). */
const faixa = (letra: LetraTurno, funcoes: OcupanteDaVaga[][], semPosto: OcupanteDaVaga[] = []): FaixaDoDia => ({
  inicio: letra === 'A' ? '08:00' : letra === 'B' ? '20:00' : '06:00',
  fim: letra === 'A' ? '20:00' : letra === 'B' ? '08:00' : '08:00',
  noturna: letra === 'B',
  turnos: [{ turnoId: `t${letra}`, servicoId: 's1', servico: 'Pronto', cor: '#2F8F5B', letra }],
  guarnicoes: funcoes.length
    ? [{ guarnicaoId: 'g1', nome: 'ABT', viatura: null, prioridade: 1, completa: true, faltam: [], funcoes: funcoes.map((ocupantes, i) => ({ funcaoId: `f${i}`, funcao: `Função ${i}`, minimo: 1, maximo: null, cnhExigida: null, ocupantes })) }]
    : [],
  semPosto,
  removidos: [],
});
const dia = (d: number, faixas: FaixaDoDia[]): DiaDaEscala => ({ data: `2026-12-${String(d).padStart(2, '0')}`, diaDaSemana: 1, feriado: null, faixas, obrigatoriasVazias: 0, metasAbaixo: [] });
const nomes = (linhas: { nome: string }[]) => linhas.map((l) => l.nome);

describe('as linhas do resumo por militar', () => {
  it('uma linha por militar com ao menos um serviço, com o posto, o nome de guerra e a matrícula', () => {
    const linhas = resumoPorMilitar([dia(2, [faixa('A', [[ocupante('barreto')]])])], antiguidade('barreto'));
    expect(linhas).toEqual([{ posto: '2º SGT', nome: 'BARRETO', matricula: '100002-2', servicos: [{ dia: 2, turno: '1º' }] }]);
  });

  it('a ordem é a de antiguidade, a do motor: o posto mais alto primeiro, depois o número; quem não tem número e quem não está no cadastro vão por último', () => {
    // a ordem em que aparecem na escala é de propósito a contrária: PINTO, LIMA, CARDOSO, BARRETO, DUARTE, FORA
    const dias = [dia(1, [faixa('A', [[ocupante('pinto'), ocupante('lima'), ocupante('cardoso')], [ocupante('barreto'), ocupante('duarte'), ocupante('fora')]])])];
    // FORA não está no mapa da antiguidade: o motor o põe depois de todos
    const linhas = resumoPorMilitar(dias, antiguidade('duarte', 'barreto', 'cardoso', 'lima', 'pinto'));
    expect(nomes(linhas)).toEqual(['DUARTE', 'BARRETO', 'CARDOSO', 'LIMA', 'PINTO', 'FORA']);
  });

  it('os serviços vêm por dia e, no mesmo dia, o 1º turno antes do 2º, qualquer que seja a ordem em que a escala os traz', () => {
    const dias = [
      dia(10, [faixa('B', [[ocupante('barreto')]]), faixa('A', [[ocupante('barreto')]])]),
      dia(3, [faixa('B', [[ocupante('barreto')]])]),
    ];
    const [linha] = resumoPorMilitar(dias, antiguidade('barreto'));
    expect(linha!.servicos).toEqual([{ dia: 3, turno: '2º' }, { dia: 10, turno: '1º' }, { dia: 10, turno: '2º' }]);
  });

  it('o turno vem da letra da faixa: A é o 1º, B o 2º e C o 3º', () => {
    const dias = [dia(4, [faixa('C', [[ocupante('barreto')]])])];
    expect(resumoPorMilitar(dias, antiguidade('barreto'))[0]!.servicos).toEqual([{ dia: 4, turno: '3º' }]);
  });

  it('Review Focus 1: o acúmulo no mesmo turno (a mesma alocação em duas funções) é um serviço só', () => {
    const vaga = ocupante('barreto');
    const acumulo = { ...vaga, acumuloId: 'acm1', acumulaCom: ['Função 0'] };
    const linhas = resumoPorMilitar([dia(7, [faixa('A', [[vaga], [acumulo]])])], antiguidade('barreto'));
    expect(linhas).toHaveLength(1);
    expect(linhas[0]!.servicos).toEqual([{ dia: 7, turno: '1º' }]);
  });

  it('o acúmulo não esconde outro serviço: duas alocações do mesmo militar no mesmo dia, em turnos diferentes, são dois serviços', () => {
    const dias = [dia(7, [faixa('A', [[ocupante('barreto')]]), faixa('B', [[ocupante('barreto')]])])];
    expect(resumoPorMilitar(dias, antiguidade('barreto'))[0]!.servicos).toEqual([{ dia: 7, turno: '1º' }, { dia: 7, turno: '2º' }]);
  });

  it('quem está sem posto também conta', () => {
    const linhas = resumoPorMilitar([dia(9, [faixa('A', [], [ocupante('lima')])])], antiguidade('lima'));
    expect(linhas).toEqual([{ posto: 'CB', nome: 'LIMA', matricula: '100004-4', servicos: [{ dia: 9, turno: '1º' }] }]);
  });

  it('a vaga vazia não cria linha', () => {
    const linhas = resumoPorMilitar([dia(2, [faixa('A', [[ocupante('barreto')], []])])], antiguidade('barreto'));
    expect(nomes(linhas)).toEqual(['BARRETO']);
  });

  it('sem ocupante nenhum, a lista é vazia: nem dias, nem faixas, nem vagas vazias', () => {
    expect(resumoPorMilitar([], antiguidade())).toEqual([]);
    expect(resumoPorMilitar([dia(1, []), dia(2, [faixa('A', [[]])])], antiguidade())).toEqual([]);
  });
});

// Review Focus 2, pela leitura real da escala do mês: a permuta autorizada troca o militar da alocação (permutas.ts), e o ocupante que a leitura traz é quem entrou
describe('a permuta autorizada no resumo (Review Focus 2)', () => {
  let api: ApiDeTeste;
  let escala: string;
  const mes = somarMeses(hojeRecife().slice(0, 7), 1);
  const diaDe = (d: number) => `${mes}-${String(d).padStart(2, '0')}`;
  const militar: Record<string, string> = {};

  beforeAll(async () => {
    api = await montarApi();
    const secao = api.ids.secao;
    const chefe = await inserir(api.banco, 'funcao', { unidade_id: secao, nome: 'Chefe' });
    const servico = await inserir(api.banco, 'servico', { unidade_id: secao, nome: 'Pronto', tipo: 'ordinario', cor: '#2F8F5B' });
    const turnoA = await inserir(api.banco, 'turno', { servico_id: servico, letra: 'A', inicio: '08:00', fim: '20:00' });
    const g = await api.pedir('escalante', 'POST', `/api/unidades/${secao}/guarnicoes`, {
      nome: 'ABT', vigencia: mes, versao: { viatura: 'ABT 01', tipoViatura: 'Auto bomba tanque', prioridade: 1, ativa: true, composicao: [{ funcaoId: chefe, minimo: 1, maximo: 1, cnhExigida: null }] },
    });
    const abt = ((await g.json()) as { id: string }).id;
    escala = await inserir(api.banco, 'escala', { unidade_id: secao, nome: 'Ordinária', titulo: 'Escala Ordinária', militares_doc: 'todos', dias_doc: 'todos' });
    await inserir(api.banco, 'escala_servico', { escala_id: escala, servico_id: servico, ordem: 1 }, 'escala_id');
    const v = await inserir(api.banco, 'escala_vinculo_versao', { escala_id: escala, vigencia_desde: `${mes}-01` });
    await inserir(api.banco, 'escala_guarnicao', { versao_id: v, guarnicao_id: abt, inicio: '08:00', fim: '20:00' });
    const posto = (await api.banco.query<{ id: string }>("select id from posto_grad where sigla = 'SD'")).rows[0]!.id;
    for (const [i, nome] of ['ANA', 'BIA'].entries()) {
      militar[nome] = await inserir(api.banco, 'militar', { matricula: `10170${i}-${i}`, posto_grad_id: posto, nome_guerra: nome, de_teste: true });
      await inserir(api.banco, 'rastreio', { militar_id: militar[nome], unidade_id: secao, jornada: 'pronto', desde: '2026-01-01', situacao_id: await situacaoDoMilitar(api.banco, 'Ativa') });
    }
    // a permuta já autorizada: a BIA ficou com o serviço do dia 10, e a ANA, com o do dia 20 (a alocação mudou de dono na autorização)
    const alocar = (nome: string, d: number) =>
      inserir(api.banco, 'alocacao', { militar_id: militar[nome], escala_id: escala, servico_id: servico, turno_id: turnoA, data: diaDe(d), origem: 'manual', guarnicao_id: abt, funcao_id: chefe });
    const dez = await alocar('BIA', 10);
    const vinte = await alocar('ANA', 20);
    await api.banco.transacao(async (tx) => {
      const p = await inserir(tx, 'permuta', { mes: `${mes}-01`, unidade_id: secao, numero: 71, ano: Number(mes.slice(0, 4)), motivo: 'teste', situacao: 'autorizada', registrada_como: 'gestor' });
      await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: dez, militar_original_id: militar.ANA, militar_novo_id: militar.BIA, data: diaDe(10), servico_id: servico, turno_id: turnoA });
      await inserir(tx, 'permuta_item', { permuta_id: p, alocacao_id: vinte, militar_original_id: militar.BIA, militar_novo_id: militar.ANA, data: diaDe(20), servico_id: servico, turno_id: turnoA });
    });
  });
  afterAll(async () => {
    await api.fechar();
  });

  it('o serviço conta para quem entrou: a BIA tem o do dia 10, a ANA tem o do dia 20, e nenhuma tem o que deixou', async () => {
    const e = await montarEscalaDoMes(api.banco, escala, mes, undefined, api.ids.secao);
    // a leitura traz a permuta (6.97) no ocupante: é de quem entrou
    const ocupantes = e.dias.flatMap((d) => d.faixas.flatMap((f) => f.guarnicoes.flatMap((g) => g.funcoes.flatMap((fn) => fn.ocupantes))));
    expect(ocupantes.every((o) => o.permuta)).toBe(true);
    const ordem = await antiguidadeDe(api.banco, Object.values(militar));
    const porNome = new Map(resumoPorMilitar(e.dias, ordem).map((l) => [l.nome, l]));
    expect([...porNome.keys()].sort()).toEqual(['ANA', 'BIA']);
    expect(porNome.get('BIA')!.servicos).toEqual([{ dia: 10, turno: '1º' }]);
    expect(porNome.get('ANA')!.servicos).toEqual([{ dia: 20, turno: '1º' }]);
  });
});

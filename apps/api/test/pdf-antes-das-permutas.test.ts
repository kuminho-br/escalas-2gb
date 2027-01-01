import { somarMeses } from 'contratos';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { comUsuario } from '../src/banco/banco.ts';
import { hojeRecife } from '../src/datas.ts';
import { documentoDaEscala } from '../src/documentos/escala-do-mes.ts';
import type { BlocoDaFolha, Documento, LinhaDoMes } from '../src/documentos/folha.ts';
import { TEXTOS } from '../src/documentos/textos.ts';
import { remessar } from '../src/escala/remessa.ts';
import { montarApi, type ApiDeTeste } from './apoio-api.ts';
import { inserir } from './banco-teste.ts';
import { diaDoMes, militarDeTeste, montarPermuta, type BaseDaPermuta, type OpcoesDaPermuta } from './cenario-da-permuta.ts';

// 6.321, Tarefa 2: o PDF da escala do mês (e a prévia) com quem estava alocado antes das permutas autorizadas, na vaga original; a executada segue com quem cumpriu. Cenário fictício (D7).
const desenhados: Documento[] = [];
vi.mock('../src/documentos/folha.ts', async (original) => {
  const real = await original<typeof import('../src/documentos/folha.ts')>();
  return { ...real, desenharFolhas: (d: Documento, o?: Parameters<typeof real.desenharFolhas>[1]) => (desenhados.push(d), real.desenharFolhas(d, o)) };
});

let api: ApiDeTeste;
let base: BaseDaPermuta;
let abt: string;
let usuario: string;
const mes = somarMeses(hojeRecife().slice(0, 7), 1);
// um instante depois do fim do mês: a remessa da escala executada é de um mês que já acabou
const DEPOIS = new Date(`${somarMeses(mes, 1)}-02T12:00:00Z`);

type Tabela = Extract<BlocoDaFolha, { tipo: 'tabela-do-mes' }>;
type Resumo = Extract<BlocoDaFolha, { tipo: 'resumo' }>;

/** Uma escala nova no estado pedido, com o serviço e a guarnição vinculados e o cadastro do PDF com o resumo e a coluna Serviço ligados. */
async function novaEscala(nome: string, estado: 'previa' | 'publicada' = 'publicada'): Promise<string> {
  const escala = await inserir(api.banco, 'escala', { unidade_id: base.secao, nome, titulo: nome, militares_doc: 'todos', dias_doc: 'todos', resumo_por_militar: true, servico_no_pdf: true });
  await inserir(api.banco, 'escala_servico', { escala_id: escala, servico_id: base.servico, ordem: 1 }, 'escala_id');
  const versao = await inserir(api.banco, 'escala_vinculo_versao', { escala_id: escala, vigencia_desde: `${mes}-01` });
  await inserir(api.banco, 'escala_modelo_guarnicao', { versao_id: versao, modelo_id: abt, inicio: '08:00', fim: '16:00' });
  await inserir(api.banco, 'escala_estado', { escala_id: escala, unidade_id: base.secao, mes: `${mes}-01`, estado, mudou_por: usuario });
  return escala;
}
const permutar = async (nome: string, o: OpcoesDaPermuta = {}, estado: 'previa' | 'publicada' = 'publicada') => {
  const escala = await novaEscala(nome, estado);
  return { escala, ...(await montarPermuta(api, base, escala, o)) };
};
const gerar = async (escala: string, executada = false) => {
  desenhados.length = 0;
  const d = await documentoDaEscala(api.banco, usuario, escala, mes, base.secao, DEPOIS, executada ? { remessadaEm: DEPOIS.toISOString(), por: '1º SGT FICTICIO' } : undefined);
  return { d: d!, doc: desenhados.at(-1)! };
};
const tabela = (doc: Documento) => doc.blocos.find((b) => b.tipo === 'tabela-do-mes') as Tabela;
/** As linhas com militar de um dia do mês. */
const doDia = (doc: Documento, dia: number): LinhaDoMes[] => tabela(doc).dias.find((d) => d.dia === dia)!.turnos.flatMap((t) => t.linhas).filter((l) => l.nome !== '');
const resumoDe = (doc: Documento) => (doc.blocos.find((b) => b.tipo === 'resumo') as Resumo).linhas;

beforeAll(async () => {
  api = await montarApi();
  usuario = api.usuarios.gestorGb;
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
}, 600000);
afterAll(async () => {
  await api.fechar();
});

describe('o PDF da escala do mês com a alocação de antes das permutas (6.321)', () => {
  it('o PDF da escala publicada mostra o original na vaga original, nos dois dias', async () => {
    const { escala } = await permutar('PDF publicada');
    const { doc, d } = await gerar(escala);
    expect(d.previa).toBe(false);
    expect(doDia(doc, 3)).toEqual([{ guarnicao: 'ABT', funcao: 'Combatente', posto: 'SD', nome: 'ALFA', matricula: expect.any(String), servico: 'Pronto de teste' }]);
    expect(doDia(doc, 10)).toEqual([{ guarnicao: 'ABT', funcao: 'Combatente', posto: 'SD', nome: 'BRAVO', matricula: expect.any(String), servico: 'Pronto de teste' }]);
  });

  it('o Resumo por militar não dá o serviço a quem entrou: o ALFA tem o dia 3 e o BRAVO, o dia 10', async () => {
    const { escala } = await permutar('PDF resumo');
    const resumo = resumoDe((await gerar(escala)).doc);
    expect(resumo.map((l) => [l.nome, l.servicos])).toEqual(
      expect.arrayContaining([['ALFA', [{ dia: 3, turno: '1º' }]], ['BRAVO', [{ dia: 10, turno: '1º' }]]]),
    );
    expect(resumo).toHaveLength(2);
  });

  it('a prévia também mostra o original', async () => {
    const { escala } = await permutar('PDF prévia', {}, 'previa');
    const { doc, d } = await gerar(escala);
    expect(d.previa).toBe(true);
    expect(doDia(doc, 3).map((l) => l.nome)).toEqual(['ALFA']);
    expect(doDia(doc, 10).map((l) => l.nome)).toEqual(['BRAVO']);
    expect(resumoDe(doc).map((l) => l.nome).sort()).toEqual(['ALFA', 'BRAVO']);
  });

  it('a permuta de funções diferentes: quem estava volta à função original, e quem entrou e ficou sem função não aparece (C4)', async () => {
    const { escala } = await permutar('PDF funções diferentes', { funcaoDoPrimeiro: base.motorista, bravoSemFuncao: true });
    const { doc } = await gerar(escala);
    // o ALFA era Motorista; o BRAVO entrou sem guarnição nem função: no PDF, nenhuma linha dele em "Sem posto"
    expect(doDia(doc, 3).map((l) => [l.guarnicao, l.funcao, l.nome])).toEqual([['ABT', 'Motorista', 'ALFA']]);
    expect(doDia(doc, 3).some((l) => l.guarnicao === TEXTOS.semPosto)).toBe(false);
    expect(doDia(doc, 10).map((l) => l.nome)).toEqual(['BRAVO']);
  });

  it('a vaga que ficou vazia e o gestor ocupou mostra os dois: o original e o que o gestor pôs', async () => {
    const { escala } = await permutar('PDF vaga ocupada', { funcaoDoPrimeiro: base.motorista, bravoSemFuncao: true });
    const charlie = await militarDeTeste(api, base, 'CHARLIE');
    await inserir(api.banco, 'alocacao', { militar_id: charlie.id, escala_id: escala, unidade_id: base.secao, servico_id: base.servico, turno_id: base.turno, data: diaDoMes(base, 3), modelo_id: abt, funcao_id: base.motorista, origem: 'manual' });
    const { doc } = await gerar(escala);
    expect(doDia(doc, 3).filter((l) => l.funcao === 'Motorista').map((l) => l.nome).sort()).toEqual(['ALFA', 'CHARLIE']);
    expect(doDia(doc, 3).some((l) => l.nome === 'BRAVO')).toBe(false);
  });

  it('a permuta desfeita não muda nada: o ALFA aparece no dia 3 uma vez só', async () => {
    const { escala } = await permutar('PDF desfeita', { situacao: 'desfeita', aplicada: false });
    const { doc } = await gerar(escala);
    expect(doDia(doc, 3).map((l) => l.nome)).toEqual(['ALFA']);
    expect(doDia(doc, 10).map((l) => l.nome)).toEqual(['BRAVO']);
  });

  it('a escala executada continua com quem cumpriu, e a folha final lista a permuta (C5)', async () => {
    const { escala } = await permutar('PDF executada');
    await comUsuario(api.banco, usuario, (tx) => remessar(tx, { escalaId: escala, unidadeId: base.secao, mes, usuarioId: usuario, sei: null, agora: DEPOIS }));
    const { doc } = await gerar(escala, true);
    expect(doDia(doc, 3).map((l) => l.nome)).toEqual(['BRAVO']);
    expect(doDia(doc, 10).map((l) => l.nome)).toEqual(['ALFA']);
    const folha = doc.blocos.find((b) => b.tipo === 'parte' && b.titulo === 'Permutas e alterações registradas');
    const permutas = folha?.tipo === 'parte' ? folha.tabelas[0]!.linhas : [];
    const dm = (d: number) => `${String(d).padStart(2, '0')}/${mes.slice(5, 7)}`;
    expect(permutas).toEqual([[dm(3), 'SD ALFA', 'SD BRAVO', '—'], [dm(10), 'SD BRAVO', 'SD ALFA', '—']]);
  });
});

// 6.110 (item 131): a conta do resumo do dia, feita no navegador a partir da Grade já carregada. Dados fictícios.
import type { BlocoDaGrade, GrupoDaGrade, LinhaDaGrade } from 'contratos';
import { describe, expect, it } from 'vitest';
import { gruposAbertos, passaNoFiltro, resumoDoDia } from '@/lib/resumo-do-dia';

const DIA = '2026-12-03';
const SERVICO = {
  pronto: { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' },
  saldo: { id: 's-saldo', nome: 'Saldo', cor: '#2B7BB9', tipo: 'ordinario' },
  expediente: { id: 's-expediente', nome: 'Expediente', cor: '#8A94A1', tipo: 'ordinario' },
  jes: { id: 's-jes', nome: 'JES', cor: '#6E56A8', tipo: 'pjes' },
  bioma: { id: 's-bioma', nome: 'Bioma', cor: '#C97A00', tipo: 'diaria' },
} as const;

let n = 0;
const bloco = (s: keyof typeof SERVICO, letra = 'A', inicio = '08:00', extra: Partial<BlocoDaGrade> = {}): BlocoDaGrade => ({
  alocacaoId: `a${++n}`, servico: { ...SERVICO[s] }, letra, inicio, fim: '20:00', ...extra,
});
const linha = (nome: string, dias: Record<string, BlocoDaGrade[]> = {}, extra: Partial<LinhaDaGrade> = {}): LinhaDaGrade => ({
  militarId: nome, posto: 'SD', nomeGuerra: nome, matricula: '100000-0', jornada: 'pronto', dias, choques: [], paresDeChoque: [], afastamentos: [],
  pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0, motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', ...extra,
});
const grupo = (chave: string, ...linhas: LinhaDaGrade[]): GrupoDaGrade => ({ chave, nome: chave, linhas });
const ferias = (inicio: string, fim: string) => ({ tipo: 'Férias', inicio, fim, inicioReal: inicio, fimReal: fim });

describe('a conta do resumo do dia', () => {
  it('quem tem Pronto e Saldo no mesmo dia conta 1 no total e 1 em Ordinário, e aparece nos dois serviços (Review Focus 1)', () => {
    const r = resumoDoDia([grupo('alfa', linha('PEIXOTO', { [DIA]: [bloco('pronto'), bloco('saldo')] }))], DIA, null);
    expect(r.total).toBe(1);
    expect(r.porTipo).toEqual([
      { tipo: 'ordinario', total: 1, servicos: [{ id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', total: 1 }, { id: 's-saldo', nome: 'Saldo', cor: '#2B7BB9', total: 1 }] },
    ]);
  });

  it('os tipos vêm na ordem Ordinário, PJES, Diária; cada militar uma vez em cada tipo; o Expediente é Ordinário, à parte no detalhe', () => {
    const r = resumoDoDia(
      [
        grupo('alfa', linha('A', { [DIA]: [bloco('bioma')] }), linha('B', { [DIA]: [bloco('jes'), bloco('pronto')] })),
        grupo('adm', linha('C', { [DIA]: [bloco('expediente')] }), linha('D', { [DIA]: [bloco('pronto', 'A'), bloco('pronto', 'B', '20:00')] })),
      ],
      DIA,
      null,
    );
    expect(r.total).toBe(4);
    expect(r.porTipo.map((t) => [t.tipo, t.total, t.servicos.map((s) => `${s.nome} ${s.total}`)])).toEqual([
      ['ordinario', 3, ['Expediente 1', 'Pronto 2']],
      ['pjes', 1, ['JES 1']],
      ['diaria', 1, ['Bioma 1']],
    ]);
  });

  it('o tipo sem serviço no dia não aparece, e o dia vazio dá zero', () => {
    const g = [grupo('alfa', linha('A', { [DIA]: [bloco('jes')] }))];
    expect(resumoDoDia(g, DIA, null).porTipo.map((t) => t.tipo)).toEqual(['pjes']);
    expect(resumoDoDia(g, '2026-12-04', null)).toEqual({ total: 0, porTipo: [], motoristas: [], afastados: 0 });
  });

  it('o militar com duas linhas no mês (mudou de equipe) conta uma vez', () => {
    const r = resumoDoDia([grupo('alfa', linha('A', { [DIA]: [bloco('pronto')] })), grupo('bravo', linha('A', { [DIA]: [bloco('saldo')] }))], DIA, null);
    expect(r.total).toBe(1);
    expect(r.porTipo[0]!.total).toBe(1);
  });

  it('o turno que passa da meia-noite conta só no dia em que começa', () => {
    const g = [grupo('alfa', linha('A', { [DIA]: [bloco('pronto', 'B', '20:00', { fim: '08:00' })] }))];
    expect(resumoDoDia(g, DIA, null).total).toBe(1);
    expect(resumoDoDia(g, '2026-12-04', null).total).toBe(0);
  });

  it('o serviço lançado por outra unidade não conta, nem na lista de motoristas; o mesmo militar conta só pelo daqui (Review Focus 3)', () => {
    const fora = bloco('jes', 'A', '08:00', { deOutraUnidade: { unidadeSigla: '2ª SB', emRascunho: false } });
    const motorista = { motorista: true, cnh: ['D'] };
    const r = resumoDoDia(
      [grupo('outras', linha('EXTERNO', { [DIA]: [fora, bloco('pronto', 'A', '09:00')] }, motorista), linha('SOLA', { [DIA]: [fora] }, motorista))],
      DIA,
      null,
    );
    expect(r.total).toBe(1);
    expect(r.porTipo.map((t) => t.tipo)).toEqual(['ordinario']);
    expect(r.motoristas).toEqual([{ nome: 'SD EXTERNO', cnh: 'D', servico: 'Pronto A', inicio: '09:00' }]);
  });
});

describe('motoristas e afastados', () => {
  it('motorista é quem tem a marca no cadastro e está escalado no dia: posto e nome, CNH, serviço com a letra e o início, em ordem de início', () => {
    const r = resumoDoDia(
      [
        grupo(
          'alfa',
          linha('NOITE', { [DIA]: [bloco('pronto', 'B', '20:00')] }, { motorista: true, cnh: ['A', 'D'], posto: 'CB' }),
          linha('SEM', { [DIA]: [bloco('pronto')] }),
          linha('FOLGA', {}, { motorista: true, cnh: ['D'] }),
          linha('DIA', { [DIA]: [bloco('saldo', 'A', '08:00')] }, { motorista: true, cnh: [] }),
        ),
      ],
      DIA,
      null,
    );
    expect(r.motoristas).toEqual([
      { nome: 'SD DIA', cnh: '', servico: 'Saldo A', inicio: '08:00' },
      { nome: 'CB NOITE', cnh: 'A, D', servico: 'Pronto B', inicio: '20:00' },
    ]);
  });

  it('o motorista afastado no dia não entra na lista, mesmo com o serviço na Grade', () => {
    const r = resumoDoDia([grupo('alfa', linha('A', { [DIA]: [bloco('pronto')] }, { motorista: true, cnh: ['D'], afastamentos: [ferias(DIA, DIA)] }))], DIA, null);
    expect(r.motoristas).toEqual([]);
    expect(r.total).toBe(1);
  });

  it('afastados são as linhas com afastamento que cobre o dia, cada militar uma vez', () => {
    const g = [
      grupo(
        'alfa',
        linha('COMECA', {}, { afastamentos: [ferias(DIA, '2026-12-10')] }),
        linha('TERMINA', {}, { afastamentos: [ferias('2026-12-01', DIA)] }),
        linha('ANTES', {}, { afastamentos: [ferias('2026-12-01', '2026-12-02')] }),
        linha('DEPOIS', {}, { afastamentos: [ferias('2026-12-04', '2026-12-09')] }),
      ),
      grupo('bravo', linha('COMECA', {}, { afastamentos: [ferias(DIA, DIA)] })),
    ];
    expect(resumoDoDia(g, DIA, null).afastados).toBe(2);
  });
});

describe('o filtro da legenda na conta', () => {
  const grupos = () => [
    grupo(
      'alfa',
      linha('A', { [DIA]: [bloco('pronto', 'A', '08:00', { permuta: { id: 'p1', numero: '1/2026' } })] }, { motorista: true, cnh: ['D'] }),
      linha('B', { [DIA]: [bloco('saldo'), bloco('pronto')] }),
      linha('C', {}, { afastamentos: [ferias(DIA, DIA)] }),
    ),
  ];

  it('por serviço: só os blocos dele contam, e os afastados ficam de fora', () => {
    const r = resumoDoDia(grupos(), DIA, { tipo: 'servico', servicoId: 's-saldo', nome: 'Saldo', cor: '#2B7BB9' });
    expect(r).toEqual({ total: 1, porTipo: [{ tipo: 'ordinario', total: 1, servicos: [{ id: 's-saldo', nome: 'Saldo', cor: '#2B7BB9', total: 1 }] }], motoristas: [], afastados: 0 });
  });

  it('por permuta: só os blocos com a marca da permuta', () => {
    const r = resumoDoDia(grupos(), DIA, { tipo: 'permuta' });
    expect(r.total).toBe(1);
    expect(r.motoristas).toHaveLength(1);
    expect(r.afastados).toBe(0);
  });

  it('por afastado: ninguém escalado e os afastados', () => {
    expect(resumoDoDia(grupos(), DIA, { tipo: 'afastado' })).toEqual({ total: 0, porTipo: [], motoristas: [], afastados: 1 });
  });

  it('com filtro, o bloco de outra unidade nunca passa, ainda que o serviço seja o mesmo; sem filtro, todos passam', () => {
    const deFora = bloco('pronto', 'A', '08:00', { deOutraUnidade: { unidadeSigla: '2ª SB', emRascunho: false }, permuta: { id: 'p', numero: '2/2026' } });
    expect(passaNoFiltro(deFora, { tipo: 'servico', servicoId: 's-pronto', nome: 'Pronto', cor: '#2F8F5B' })).toBe(false);
    expect(passaNoFiltro(deFora, { tipo: 'permuta' })).toBe(false);
    expect(passaNoFiltro(deFora, null)).toBe(true);
    expect(passaNoFiltro(bloco('pronto'), { tipo: 'afastado' })).toBe(false);
  });
});

describe('o que a Grade mostra', () => {
  it('o grupo recolhido some do resumo (Review Focus 2)', () => {
    const grupos = [grupo('alfa', linha('A', { [DIA]: [bloco('pronto')] })), grupo('bravo', linha('B', { [DIA]: [bloco('pronto')] }, { afastamentos: [ferias(DIA, DIA)] }))];
    expect(resumoDoDia(gruposAbertos(grupos, new Set(['bravo'])), DIA, null)).toMatchObject({ total: 1, afastados: 0 });
    expect(resumoDoDia(gruposAbertos(grupos, new Set()), DIA, null)).toMatchObject({ total: 2, afastados: 1 });
  });
});

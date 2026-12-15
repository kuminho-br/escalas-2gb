import { describe, expect, it } from 'vitest';
import { diaDeServico, horariosSeguintes, recusaDoHorario, situacaoDaGuarnicao, turnoDoMapa, ultimoHorario, validarEncerramento, type EmpenhoNaSituacao } from '../src/ocorrencias.ts';

// 6.210.1: as regras puras do registro de ocorrências. Os instantes são em UTC; Recife é UTC−3. Dados fictícios.
const em = (iso: string) => new Date(iso);

describe('o dia de serviço e o turno do Mapa', () => {
  it('o dia de serviço vai das 08h às 08h, no fuso de Recife', () => {
    expect(diaDeServico(em('2027-03-10T10:59:00Z'))).toBe('2027-03-09'); // 07:59
    expect(diaDeServico(em('2027-03-10T11:00:00Z'))).toBe('2027-03-10'); // 08:00
    expect(diaDeServico(em('2027-03-11T02:30:00Z'))).toBe('2027-03-10'); // 23:30 do dia 10
    expect(diaDeServico(em('2027-01-01T03:30:00Z'))).toBe('2026-12-31');
  });

  it('o 1º turno vai das 08h às 20h e o 2º das 20h às 08h', () => {
    expect(turnoDoMapa(em('2027-03-10T11:00:00Z'))).toBe(1);
    expect(turnoDoMapa(em('2027-03-10T22:59:00Z'))).toBe(1); // 19:59
    expect(turnoDoMapa(em('2027-03-10T23:00:00Z'))).toBe(2); // 20:00
    expect(turnoDoMapa(em('2027-03-11T10:59:00Z'))).toBe(2); // 07:59
  });
});

describe('os horários da guarnição', () => {
  const EMPENHADA = '2027-03-10T12:00:00Z';
  const t = (min: number) => new Date(Date.parse(EMPENHADA) + min * 60_000).toISOString();

  it('seguem a ordem, com o hospital opcional', () => {
    expect(horariosSeguintes({})).toEqual(['saiu_do_quartel']);
    expect(horariosSeguintes({ saiu_do_quartel: t(2) })).toEqual(['chegou_ao_local']);
    expect(horariosSeguintes({ chegou_ao_local: t(10) })).toEqual(['saiu_do_local']);
    expect(horariosSeguintes({ saiu_do_local: t(30) })).toEqual(['chegou_ao_hospital', 'chegou_no_zero']);
    expect(horariosSeguintes({ chegou_ao_hospital: t(40) })).toEqual(['saiu_do_hospital']);
    expect(horariosSeguintes({ saiu_do_hospital: t(50) })).toEqual(['chegou_no_zero']);
    expect(horariosSeguintes({ chegou_no_zero: t(60) })).toEqual([]);
    expect(ultimoHorario({ saiu_do_quartel: t(2), chegou_ao_local: t(10) })).toBe('chegou_ao_local');
    expect(ultimoHorario({})).toBeNull();
  });

  it('pula o que não foi marcado, mas não volta atrás nem repete', () => {
    expect(recusaDoHorario({}, EMPENHADA, 'chegou_ao_local', t(10))).toBeNull();
    expect(recusaDoHorario({ saiu_do_quartel: t(2) }, EMPENHADA, 'chegou_no_zero', t(60))).toBeNull();
    expect(recusaDoHorario({ chegou_ao_local: t(10) }, EMPENHADA, 'chegou_ao_local', t(11))).toBe('Este horário já foi registrado.');
    expect(recusaDoHorario({ chegou_ao_local: t(10) }, EMPENHADA, 'saiu_do_quartel', t(2))).toBe('Já há um horário posterior registrado. Desfaça o último antes.');
    expect(recusaDoHorario({ chegou_ao_local: t(10) }, EMPENHADA, 'saiu_do_local', t(9))).toBe('O horário não pode ser antes do anterior.');
    expect(recusaDoHorario({}, EMPENHADA, 'saiu_do_quartel', t(-1))).toBe('O horário não pode ser antes do anterior.');
    expect(recusaDoHorario({ saiu_do_local: t(30) }, EMPENHADA, 'saiu_do_hospital', t(40))).toBe('Registre antes a chegada ao hospital.');
  });
});

describe('o encerramento', () => {
  const base = { acionadaEm: '2027-03-10T12:00:00Z', encerradaEm: '2027-03-10T13:00:00Z', grupoId: 'g', subgrupoId: 's', outro: null, area: null, areaUnidade: null };
  const atendida = { exigeClassificacao: true };
  const trote = { exigeClassificacao: false };

  it('a Atendida exige a classificação completa (o "Outro" vale como subgrupo)', () => {
    expect(validarEncerramento({ ...base, grupoId: null, subgrupoId: null }, atendida, null)).toEqual(['Escolha o grupo.', 'Escolha o subgrupo ou escreva em "Outro".']);
    expect(validarEncerramento({ ...base, subgrupoId: null }, atendida, null)).toEqual(['Escolha o subgrupo ou escreva em "Outro".']);
    expect(validarEncerramento({ ...base, subgrupoId: null, outro: 'Poste caído' }, atendida, null)).toEqual([]);
    expect(validarEncerramento({ ...base, grupoId: null, subgrupoId: null }, trote, null)).toEqual([]);
  });

  it('o subgrupo que pede área exige a área e a unidade, na Atendida', () => {
    expect(validarEncerramento(base, atendida, { pedeArea: true })).toEqual(['Informe a área atingida.']);
    expect(validarEncerramento({ ...base, area: 120, areaUnidade: null }, atendida, { pedeArea: true })).toEqual(['Informe a área atingida.']);
    expect(validarEncerramento({ ...base, area: 120, areaUnidade: 'm2' }, atendida, { pedeArea: true })).toEqual([]);
    expect(validarEncerramento(base, trote, { pedeArea: true })).toEqual([]);
  });

  it('o encerramento não é antes do acionamento', () => {
    expect(validarEncerramento({ ...base, encerradaEm: '2027-03-10T11:59:00Z' }, trote, null)).toEqual(['O encerramento não pode ser antes do acionamento.']);
    expect(validarEncerramento({ ...base, encerradaEm: base.acionadaEm }, trote, null)).toEqual([]);
  });
});

describe('a situação da guarnição no painel', () => {
  const empenho = (extra: Partial<EmpenhoNaSituacao> = {}): EmpenhoNaSituacao => ({ ocorrenciaId: 'o1', empenhadaEm: '2027-03-10T12:00:00Z', tempos: {}, desviada: false, anulada: false, ...extra });

  it('disponível com gente e sem ocorrência; indisponível sem ninguém ou baixada', () => {
    expect(situacaoDaGuarnicao(3, [], null)).toEqual({ tipo: 'disponivel' });
    expect(situacaoDaGuarnicao(0, [], null)).toEqual({ tipo: 'indisponivel', motivo: 'Sem ninguém escalado agora.' });
    expect(situacaoDaGuarnicao(3, [], { motivo: 'Pneu furado' })).toEqual({ tipo: 'indisponivel', motivo: 'Baixada: Pneu furado' });
  });

  it('empenhada com a fase, até o "chegou no zero" do último empenho; o desviado e o anulado não contam', () => {
    expect(situacaoDaGuarnicao(3, [empenho()], null)).toEqual({ tipo: 'empenhada', ocorrenciaId: 'o1', fase: 'empenhada', desde: '2027-03-10T12:00:00Z' });
    expect(situacaoDaGuarnicao(0, [empenho({ tempos: { chegou_ao_local: '2027-03-10T12:10:00Z' } })], { motivo: 'x' })).toEqual({ tipo: 'empenhada', ocorrenciaId: 'o1', fase: 'chegou_ao_local', desde: '2027-03-10T12:10:00Z' });
    expect(situacaoDaGuarnicao(3, [empenho({ tempos: { chegou_no_zero: '2027-03-10T14:00:00Z' } })], null)).toEqual({ tipo: 'disponivel' });
    const desviada = [empenho({ desviada: true }), empenho({ ocorrenciaId: 'o2', empenhadaEm: '2027-03-10T13:00:00Z' })];
    expect(situacaoDaGuarnicao(3, desviada, null)).toMatchObject({ tipo: 'empenhada', ocorrenciaId: 'o2' });
    expect(situacaoDaGuarnicao(3, [empenho({ anulada: true })], null)).toEqual({ tipo: 'disponivel' });
  });
});

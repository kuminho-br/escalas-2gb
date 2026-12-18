import type { OpcaoDeServico } from 'contratos';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AdicionarServico } from '@/componentes/grade/AdicionarServico';

// 6.82.1: no "Adicionar serviço neste dia", a vaga escolhida fica guardada pela guarnição e pela função, e não pela posição na lista: quando a lista muda entre a escolha e o "Escalar" (outra pessoa
// ocupa uma vaga, a tela relê), o botão continua mandando para a vaga escolhida. Guarnições e funções fictícias.
const servico = (turnoId: string, nome: string) => ({ servicoId: `s-${turnoId}`, turnoId, nome, letra: 'A' as const, semVoluntariado: false });
const vaga = (guarnicaoId: string | null, guarnicao: string | null, funcaoId: string | null, funcao: string | null, servicos = [servico('t-pronto', 'Pronto')]): OpcaoDeServico => ({
  escalaId: 'e-ord', escala: 'Ordinário', inicio: '08:00', fim: '20:00', guarnicaoId, guarnicao, funcaoId, funcao, servicos, semVoluntariado: false, ordinario: true,
});
const MOTORISTA = vaga('g-abt', 'ABT', 'f-mot', 'Motorista');
const CHEFE = vaga('g-abt', 'ABT', 'f-chefe', 'Chefe', [servico('t-pronto', 'Pronto'), servico('t-saldo', 'Saldo')]);
const SOCORRISTA = vaga('g-aph', 'APH', 'f-soc', 'Socorrista');
const SEM = vaga(null, null, null, null);
const montar = (opcoes: OpcaoDeServico[], aoEscalar = vi.fn(async () => ({ ok: true as const }))) => {
  const props = (o: OpcaoDeServico[]) => ({ opcoes: o, salvando: false, aoEscalar, militar: 'CB ALMEIDA' });
  const r = render(<AdicionarServico {...props(opcoes)} />);
  return { aoEscalar, rerenderCom: (o: OpcaoDeServico[]) => r.rerender(<AdicionarServico {...props(o)} />) };
};
const escalar = () => userEvent.click(screen.getByRole('button', { name: /^Escalar/ }));
const turno = (nome = 'Pronto') => screen.getByLabelText(`Turno de ${nome}`);
const funcao = (nome = 'Pronto') => screen.getByLabelText(`Função de ${nome}`);
/** O item que o "Escalar" manda para a opção: a escala, o turno e a vaga dela. */
const item = (o: OpcaoDeServico, turnoId: string) => ({ escalaId: o.escalaId, turnoId, guarnicaoId: o.guarnicaoId, funcaoId: o.funcaoId });

describe('o "Adicionar serviço" guarda a vaga pela guarnição e pela função (6.82.1)', () => {
  it('abre em "Sem função", e a vaga escolhida entra no "Escalar"', async () => {
    const { aoEscalar } = montar([MOTORISTA, CHEFE, SOCORRISTA, SEM]);
    await userEvent.selectOptions(turno(), 't-pronto');
    expect(funcao()).toHaveDisplayValue('Sem função');
    await userEvent.selectOptions(funcao(), 'ABT · Chefe');
    await escalar();
    expect(aoEscalar).toHaveBeenCalledWith([item(CHEFE, 't-pronto')]);
  });

  it('a lista encolhe depois da escolha (a 1ª vaga é ocupada): o "Escalar" manda para a vaga escolhida, e não para a que ficou na posição dela (Review Focus 1)', async () => {
    const { aoEscalar, rerenderCom } = montar([MOTORISTA, CHEFE, SOCORRISTA, SEM]);
    await userEvent.selectOptions(turno(), 't-pronto');
    await userEvent.selectOptions(funcao(), 'ABT · Chefe');
    // outra pessoa ocupou o Motorista do ABT: a lista relida não o traz, e o Chefe passa a ser o primeiro
    rerenderCom([CHEFE, SOCORRISTA, SEM]);
    expect(funcao()).toHaveDisplayValue('ABT · Chefe');
    await escalar();
    expect(aoEscalar).toHaveBeenCalledWith([item(CHEFE, 't-pronto')]);
  });

  it('a lista cresce antes da vaga escolhida: segue na mesma vaga', async () => {
    const { aoEscalar, rerenderCom } = montar([CHEFE, SOCORRISTA, SEM]);
    await userEvent.selectOptions(turno(), 't-pronto');
    await userEvent.selectOptions(funcao(), 'APH · Socorrista');
    rerenderCom([MOTORISTA, CHEFE, SOCORRISTA, SEM]);
    expect(funcao()).toHaveDisplayValue('APH · Socorrista');
    await escalar();
    expect(aoEscalar).toHaveBeenCalledWith([item(SOCORRISTA, 't-pronto')]);
  });

  it('a vaga escolhida some da lista: volta a "Sem função", sem erro e sem tela em branco (Review Focus 2, decisão B)', async () => {
    const { aoEscalar, rerenderCom } = montar([MOTORISTA, CHEFE, SOCORRISTA, SEM]);
    await userEvent.selectOptions(turno(), 't-pronto');
    await userEvent.selectOptions(funcao(), 'ABT · Chefe');
    rerenderCom([MOTORISTA, SOCORRISTA, SEM]);
    expect(funcao()).toHaveDisplayValue('Sem função');
    await escalar();
    expect(aoEscalar).toHaveBeenCalledWith([item(SEM, 't-pronto')]);
  });

  it('a vaga escolhida some e outra passa a ocupar a posição dela: volta à primeira, e não segue a posição (turno sem "Sem função")', async () => {
    const COMBATENTE = vaga('g-abt', 'ABT', 'f-comb', 'Combatente');
    const { aoEscalar, rerenderCom } = montar([MOTORISTA, CHEFE, SOCORRISTA]);
    await userEvent.selectOptions(turno(), 't-pronto');
    await userEvent.selectOptions(funcao(), 'APH · Socorrista');
    // o Socorrista sai e o Combatente entra: na posição do Socorrista (a 3ª) fica agora o Combatente
    rerenderCom([MOTORISTA, CHEFE, COMBATENTE]);
    expect(funcao()).toHaveDisplayValue('Motorista');
    await escalar();
    expect(aoEscalar).toHaveBeenCalledWith([item(MOTORISTA, 't-pronto')]);
  });

  it('o turno sem "Sem função" abre na primeira vaga, sem a opção "Sem função" na lista', async () => {
    montar([MOTORISTA, CHEFE]);
    await userEvent.selectOptions(turno(), 't-pronto');
    expect(funcao()).toHaveDisplayValue('Motorista');
    expect(within(funcao()).queryByRole('option', { name: 'Sem função' })).toBeNull();
  });

  it('o serviço sem escala (6.106) vai com a escala nula e sem vaga, e a lista de função só tem "Sem função" (Review Focus 3)', async () => {
    const sem = { ...vaga(null, null, null, null, [servico('t-exp', 'Expediente')]), escalaId: null, escala: 'Sem escala', semEscala: true, inicio: '08:00', fim: '16:00' } as OpcaoDeServico;
    const { aoEscalar } = montar([sem]);
    await userEvent.selectOptions(turno('Expediente'), 't-exp');
    expect(within(funcao('Expediente')).getAllByRole('option').map((o) => o.textContent)).toEqual(['Sem função']);
    await escalar();
    expect(aoEscalar).toHaveBeenCalledWith([item(sem, 't-exp')]);
  });
});

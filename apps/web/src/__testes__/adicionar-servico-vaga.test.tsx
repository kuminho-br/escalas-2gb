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
const VAGA_DO_TURNO = 'Vaga de 08h–20h';

const montar = (opcoes: OpcaoDeServico[], aoEscolher = vi.fn()) => {
  const props = (o: OpcaoDeServico[]) => ({ opcoes: o, salvando: false, aoEscolher, militar: 'CB ALMEIDA' });
  const r = render(<AdicionarServico {...props(opcoes)} />);
  return { aoEscolher, rerenderCom: (o: OpcaoDeServico[]) => r.rerender(<AdicionarServico {...props(o)} />) };
};
const escalar = () => userEvent.click(screen.getByRole('button', { name: /^Escalar/ }));

describe('o "Adicionar serviço" guarda a vaga pela guarnição e pela função (6.82.1)', () => {
  it('abre em "Sem guarnição", e a vaga escolhida entra no "Escalar"', async () => {
    const { aoEscolher } = montar([MOTORISTA, CHEFE, SOCORRISTA, SEM]);
    expect(screen.getByLabelText(VAGA_DO_TURNO)).toHaveDisplayValue('Sem guarnição');
    await userEvent.selectOptions(screen.getByLabelText(VAGA_DO_TURNO), 'ABT · Chefe');
    await escalar();
    expect(aoEscolher).toHaveBeenCalledWith(CHEFE, 't-pronto');
  });

  it('a lista encolhe depois da escolha (a 1ª vaga é ocupada): o "Escalar" manda para a vaga escolhida, e não para a que ficou na posição dela (Review Focus 1)', async () => {
    const { aoEscolher, rerenderCom } = montar([MOTORISTA, CHEFE, SOCORRISTA, SEM]);
    await userEvent.selectOptions(screen.getByLabelText(VAGA_DO_TURNO), 'ABT · Chefe');
    // outra pessoa ocupou o Motorista do ABT: a lista relida não o traz, e o Chefe passa a ser o primeiro
    rerenderCom([CHEFE, SOCORRISTA, SEM]);
    expect(screen.getByLabelText(VAGA_DO_TURNO)).toHaveDisplayValue('ABT · Chefe');
    await escalar();
    expect(aoEscolher).toHaveBeenCalledWith(CHEFE, 't-pronto');
  });

  it('a lista cresce antes da vaga escolhida: segue na mesma vaga', async () => {
    const { aoEscolher, rerenderCom } = montar([CHEFE, SOCORRISTA, SEM]);
    await userEvent.selectOptions(screen.getByLabelText(VAGA_DO_TURNO), 'APH · Socorrista');
    rerenderCom([MOTORISTA, CHEFE, SOCORRISTA, SEM]);
    expect(screen.getByLabelText(VAGA_DO_TURNO)).toHaveDisplayValue('APH · Socorrista');
    await escalar();
    expect(aoEscolher).toHaveBeenCalledWith(SOCORRISTA, 't-pronto');
  });

  it('a vaga escolhida some da lista: volta a "Sem guarnição", sem erro e sem tela em branco (Review Focus 2, decisão B)', async () => {
    const { aoEscolher, rerenderCom } = montar([MOTORISTA, CHEFE, SOCORRISTA, SEM]);
    await userEvent.selectOptions(screen.getByLabelText(VAGA_DO_TURNO), 'ABT · Chefe');
    rerenderCom([MOTORISTA, SOCORRISTA, SEM]);
    expect(screen.getByLabelText(VAGA_DO_TURNO)).toHaveDisplayValue('Sem guarnição');
    await escalar();
    expect(aoEscolher).toHaveBeenCalledWith(SEM, 't-pronto');
  });

  it('a vaga escolhida some e outra passa a ocupar a posição dela: volta à primeira, e não segue a posição (turno sem "Sem guarnição")', async () => {
    const COMBATENTE = vaga('g-abt', 'ABT', 'f-comb', 'Combatente');
    const { aoEscolher, rerenderCom } = montar([MOTORISTA, CHEFE, SOCORRISTA]);
    await userEvent.selectOptions(screen.getByLabelText(VAGA_DO_TURNO), 'APH · Socorrista');
    // o Socorrista sai e o Combatente entra: na posição do Socorrista (a 3ª) fica agora o Combatente
    rerenderCom([MOTORISTA, CHEFE, COMBATENTE]);
    expect(screen.getByLabelText(VAGA_DO_TURNO)).toHaveDisplayValue('Motorista');
    await escalar();
    expect(aoEscolher).toHaveBeenCalledWith(MOTORISTA, 't-pronto');
  });

  it('o serviço escolhido fica com a vaga que continua; com a vaga que sumiu, volta ao primeiro serviço da vaga que ficou', async () => {
    const outraComDoisServicos = vaga('g-aph', 'APH', 'f-soc', 'Socorrista', [servico('t-pronto', 'Pronto'), servico('t-saldo', 'Saldo')]);
    const { aoEscolher, rerenderCom } = montar([MOTORISTA, CHEFE, outraComDoisServicos, SEM]);
    await userEvent.selectOptions(screen.getByLabelText(VAGA_DO_TURNO), 'ABT · Chefe');
    await userEvent.selectOptions(screen.getByLabelText('Serviço de 08h–20h'), 't-saldo');
    // a vaga continua (só mudou a posição): o serviço marcado continua
    rerenderCom([CHEFE, outraComDoisServicos, SEM]);
    expect(screen.getByLabelText('Serviço de 08h–20h')).toHaveValue('t-saldo');
    await escalar();
    expect(aoEscolher).toHaveBeenLastCalledWith(CHEFE, 't-saldo');
    // a vaga some: volta ao padrão, e o serviço dessa vaga é o primeiro (aqui, "Sem guarnição" só tem o Pronto)
    rerenderCom([outraComDoisServicos, SEM]);
    expect(screen.getByLabelText(VAGA_DO_TURNO)).toHaveDisplayValue('Sem guarnição');
    expect(screen.queryByLabelText('Serviço de 08h–20h')).toBeNull();
    await escalar();
    expect(aoEscolher).toHaveBeenLastCalledWith(SEM, 't-pronto');
  });

  it('o serviço que sumiu junto com a vaga não volta ao escolher outra vaga: ela abre no primeiro serviço, o que a tela mostrava (6.201)', async () => {
    const socorrista = vaga('g-aph', 'APH', 'f-soc', 'Socorrista', [servico('t-pronto', 'Pronto'), servico('t-saldo', 'Saldo')]);
    const { aoEscolher, rerenderCom } = montar([CHEFE, socorrista, SEM]);
    await userEvent.selectOptions(screen.getByLabelText(VAGA_DO_TURNO), 'ABT · Chefe');
    await userEvent.selectOptions(screen.getByLabelText('Serviço de 08h–20h'), 't-saldo');
    rerenderCom([socorrista, SEM]);
    await userEvent.selectOptions(screen.getByLabelText(VAGA_DO_TURNO), 'Socorrista');
    expect(screen.getByLabelText('Serviço de 08h–20h')).toHaveValue('t-pronto');
    await escalar();
    expect(aoEscolher).toHaveBeenCalledWith(socorrista, 't-pronto');
  });

  it('o serviço sem escala (6.106) não tem vaga para escolher, e o "Escalar" segue mandando a opção dele (Review Focus 3)', async () => {
    const sem = { ...vaga(null, null, null, null, [servico('t-exp', 'Expediente')]), escalaId: null, escala: 'Sem escala', semEscala: true, inicio: '08:00', fim: '16:00' } as OpcaoDeServico;
    const { aoEscolher } = montar([sem]);
    const linha = screen.getByRole('listitem', { name: '08h–16h' });
    expect(within(linha).queryByLabelText('Vaga de 08h–16h')).toBeNull();
    await escalar();
    expect(aoEscolher).toHaveBeenCalledWith(sem, 't-exp');
  });
});

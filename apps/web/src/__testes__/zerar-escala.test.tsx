import type { EscalaDoMes, LinhaEscala, PreviaDoZerar } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, chamadasA, EU_EXEMPLO, simularApi, trava } from './apoio';

// 6.182, Tarefa 5: a barra da Escala do mês (Funções padrão e Zerar escala) e a confirmação de zerar. Dados fictícios (D7): janeiro de 2027, a escala Ordinário e a dos oficiais.
const MES = '2027-01';
const ORDINARIO: LinhaEscala = { id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' };
const OFICIAIS: LinhaEscala = { id: 'e2', nome: 'Oficiais', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'rodada_de_cotas' };
const escala = (preEscala: EscalaDoMes['preEscala']): EscalaDoMes => ({
  escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES, dias: [], resumo: { preenchidas: 151, obrigatorias: 186, obrigatoriasVazias: 35 },
  estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false, preEscala,
});
const PODE: EscalaDoMes['preEscala'] = { gerados: 248, zerar: { pode: true } };
const PREVIA = (extra: Partial<PreviaDoZerar> = {}): PreviaDoZerar => ({ pode: true, motivo: null, saem: 248, remocoes: 12, expedienteFica: false, ficam: { total: 9, pjes: 4, diarias: 3, trocas: 2 }, ...extra });
const ROTA = `/api/escalas/e1/mes/${MES}/zerar`;

function api(preEscala: EscalaDoMes['preEscala'] = PODE, extra: Parameters<typeof simularApi>[0] = {}, lista: LinhaEscala[] = [ORDINARIO]) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: lista },
    [`GET /api/escalas/e1/mes/${MES}`]: { status: 200, corpo: escala(preEscala) },
    [`GET ${ROTA}`]: { status: 200, corpo: PREVIA() },
    ...extra,
  });
}
const barra = async () => {
  abrir(`/escala-do-mes?mes=${MES}`);
  return screen.findByRole('button', { name: 'Gerar pré-escala' });
};

describe('os botões da Escala do mês (6.182)', () => {
  it('Funções padrão e Zerar escala aparecem antes de Gerar pré-escala', async () => {
    api();
    const gerar = await barra();
    const nomes = within(gerar.parentElement as HTMLElement).getAllByRole('button').map((b) => b.textContent);
    expect(nomes).toEqual(['Funções padrão', 'Exportar para o ESE', 'Zerar escala', 'Gerar pré-escala']);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Zerar escala' })).toBeEnabled());
    expect(screen.queryByText(/Só dá para zerar|Nada para zerar/)).toBeNull();
  });

  it('o Zerar desligado mostra o motivo numa linha abaixo da barra, ligada ao botão', async () => {
    const motivo = 'Só dá para zerar em rascunho. Esta escala já tem prévia.';
    api({ gerados: 248, zerar: { pode: false, motivo } });
    await barra();
    const zerar = screen.getByRole('button', { name: 'Zerar escala' });
    expect(zerar).toBeDisabled();
    const linha = await screen.findByText(motivo);
    expect(zerar).toHaveAccessibleDescription(motivo);
    expect(linha.closest('p')).toHaveAttribute('id', zerar.getAttribute('aria-describedby'));
    // desligado não abre a confirmação
    await userEvent.click(zerar);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('numa escala dos oficiais não há Funções padrão nem Zerar (a escala não é de pré-escala)', async () => {
    // só a escala dos oficiais na lista: a tela não tem o que mostrar; com as duas, o seletor traz só a do Ordinário
    api(PODE, {}, [ORDINARIO, OFICIAIS]);
    await barra();
    expect(within(screen.getByLabelText('Escala')).queryByRole('option', { name: 'Oficiais' })).toBeNull();
  });
});

describe('Zerar escala (6.182)', () => {
  it('a confirmação diz o que sai, as remoções e o que fica; Zerar escala chama a API e avisa', async () => {
    const f = api(PODE, { [`POST ${ROTA}`]: { status: 200, corpo: { escala: escala({ gerados: 0, zerar: { pode: false, motivo: 'Nada para zerar: a pré-escala ainda não foi gerada neste mês.' } }), sairam: 248 } } });
    await barra();
    await userEvent.click(screen.getByRole('button', { name: 'Zerar escala' }));
    const d = await screen.findByRole('alertdialog', { name: 'Zerar a escala de janeiro?' });
    expect(within(d).getByText('248 serviços gerados pela pré-escala saem, inclusive os que já estão numa função. As 12 remoções do mês são esquecidas: na próxima pré-escala, quem foi removido volta.')).toBeInTheDocument();
    expect(within(d).getByText('Ficam os 9 serviços lançados à mão: 4 de PJES, 3 diárias e 2 trocas.')).toBeInTheDocument();
    expect(chamadasA(f, `POST ${ROTA}`)).toBe(0);
    await userEvent.click(within(d).getByRole('button', { name: 'Zerar escala' }));
    await waitFor(() => expect(chamadasA(f, `POST ${ROTA}`)).toBe(1));
    expect(await screen.findByText('Escala de janeiro zerada: 248 serviços saíram.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

  it('com outra escala da unidade que também gera o expediente, a confirmação diz, depois do quadro cinza, que o expediente fica (6.182.1)', async () => {
    api(PODE, { [`GET ${ROTA}`]: { status: 200, corpo: PREVIA({ expedienteFica: true }) } });
    await barra();
    await userEvent.click(screen.getByRole('button', { name: 'Zerar escala' }));
    const d = await screen.findByRole('alertdialog');
    const aviso = await within(d).findByText('O expediente fica, porque outra escala da unidade também o gera.');
    const quadro = within(d).getByText('Ficam os 9 serviços lançados à mão: 4 de PJES, 3 diárias e 2 trocas.');
    expect(quadro.compareDocumentPosition(aviso) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('sozinha, a escala não traz a frase do expediente', async () => {
    api();
    await barra();
    await userEvent.click(screen.getByRole('button', { name: 'Zerar escala' }));
    const d = await screen.findByRole('alertdialog');
    await within(d).findByText(/serviços gerados pela pré-escala saem/);
    expect(within(d).queryByText(/O expediente fica/)).toBeNull();
  });

  it('Cancelar fecha sem zerar', async () => {
    const f = api();
    await barra();
    await userEvent.click(screen.getByRole('button', { name: 'Zerar escala' }));
    const d = await screen.findByRole('alertdialog', { name: 'Zerar a escala de janeiro?' });
    await userEvent.click(within(d).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(chamadasA(f, `POST ${ROTA}`)).toBe(0);
  });

  it('sem remoções a segunda frase sai; sem nada que fique, o quadro cinza some; com uma só parte, o texto fica no singular', async () => {
    api(PODE, { [`GET ${ROTA}`]: { status: 200, corpo: PREVIA({ saem: 1, remocoes: 0, ficam: { total: 0, pjes: 0, diarias: 0, trocas: 0 } }) } });
    await barra();
    await userEvent.click(screen.getByRole('button', { name: 'Zerar escala' }));
    const d = await screen.findByRole('alertdialog');
    expect(within(d).getByText('1 serviço gerado pela pré-escala sai, inclusive se já estiver numa função.')).toBeInTheDocument();
    expect(within(d).queryByText(/remoções|Ficam/)).toBeNull();
  });

  it('as partes de zero não aparecem, e 1 remoção e 1 serviço ficam no singular', async () => {
    api(PODE, { [`GET ${ROTA}`]: { status: 200, corpo: PREVIA({ remocoes: 1, ficam: { total: 1, pjes: 0, diarias: 1, trocas: 0 } }) } });
    await barra();
    await userEvent.click(screen.getByRole('button', { name: 'Zerar escala' }));
    const d = await screen.findByRole('alertdialog');
    expect(within(d).getByText(/A remoção do mês é esquecida: na próxima pré-escala, quem foi removido volta\./)).toBeInTheDocument();
    expect(within(d).getByText('Fica 1 serviço lançado à mão: 1 diária.')).toBeInTheDocument();
  });

  it('a recusa da API (409) aparece na confirmação, que fica aberta', async () => {
    api(PODE, { [`POST ${ROTA}`]: { status: 409, corpo: { erro: 'Só dá para zerar antes de o mês começar.' } } });
    await barra();
    await userEvent.click(screen.getByRole('button', { name: 'Zerar escala' }));
    const d = await screen.findByRole('alertdialog');
    await userEvent.click(within(d).getByRole('button', { name: 'Zerar escala' }));
    expect(await within(d).findByRole('alert')).toHaveTextContent('Só dá para zerar antes de o mês começar.');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('dois cliques em Zerar escala mandam um pedido só', async () => {
    // a resposta fica presa até o fim: o segundo clique chega com o primeiro pedido ainda no ar
    const { espera, soltar } = trava();
    const f = api(PODE, { [`POST ${ROTA}`]: { status: 200, corpo: { escala: escala(PODE), sairam: 248 }, espera } });
    await barra();
    await userEvent.click(screen.getByRole('button', { name: 'Zerar escala' }));
    const d = await screen.findByRole('alertdialog');
    const zerar = within(d).getByRole('button', { name: 'Zerar escala' });
    await userEvent.click(zerar);
    await userEvent.click(zerar);
    soltar();
    await waitFor(() => expect(chamadasA(f, `POST ${ROTA}`)).toBe(1));
  });
});

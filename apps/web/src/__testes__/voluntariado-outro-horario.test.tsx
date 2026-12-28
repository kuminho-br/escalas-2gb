import type { FaixaDeDisponibilidade, MilitarDoVoluntariado, VoluntariadoDoMes, VoluntariadoDoMilitar } from 'contratos';
import { somarMeses } from 'contratos';
import { afterEach, describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { diasDoMes } from 'dominio';
import { mesAtual } from '@/lib/meses';
import { abrir, corpoEnviado, EU_EXEMPLO, responderConfirmacao, simularApi } from './apoio';

// Cenário fictício: o militar ANDRADE (m3) e os blocos de sempre (00–08, 08–16, 16–20, 20–24). O mês é o seguinte ao atual.
const MES = somarMeses(mesAtual(), 1);
// 6.247: a lista é agrupada por seção; neste cenário todos são da 1ª SB
const SECAO = { unidadeId: 'u-1sb', sigla: '1ª SB' };
const militar = (id: string, nomeGuerra: string, extra: Partial<MilitarDoVoluntariado> = {}): MilitarDoVoluntariado => ({
  militarId: id, posto: 'SD', nomeGuerra, matricula: `10002${id.slice(1)}-1`, equipe: 'Alfa', jornada: 'pronto', voluntarioPjes: true, lancado: false, dias: 0, peloMilitar: false, correcoes: 0, secao: SECAO, ...extra,
});
const LISTA: VoluntariadoDoMes = { mes: MES, secoes: [SECAO], militares: [militar('m3', 'ANDRADE')] };
const BLOCOS = [{ inicio: '00:00', fim: '08:00' }, { inicio: '08:00', fim: '16:00' }, { inicio: '16:00', fim: '20:00' }, { inicio: '20:00', fim: '24:00' }];
const doMilitar = (extra: Partial<VoluntariadoDoMilitar> = {}): VoluntariadoDoMilitar => ({ militarId: 'm3', mes: MES, faixas: [], marcacoes: [], doMesAnterior: [], blocos: BLOCOS, folgas: null, servicos: [], editavel: { de: `${MES}-01`, ate: `${MES}-31` }, podeEditar: true, motivoDaEdicao: null, militar: { posto: 'Sd', nomeGuerra: 'FICTICIO', matricula: '000000-0', lotacao: '1ª SB' }, ...extra });
const dia = (n: number) => `${MES}-${String(n).padStart(2, '0')}`;
const faixa = (data: string, inicio: string, fim: string): FaixaDeDisponibilidade => ({ data, inicio, fim });
// o corpo do PATCH: só os dias que mudaram, cada um com as faixas dele (6.186.1)
const porDia = (fs: FaixaDeDisponibilidade[]) => ({ dias: [...new Set(fs.map((f) => f.data))].map((data) => ({ data, faixas: fs.filter((f) => f.data === data).map(({ inicio, fim }) => ({ inicio, fim })) })) });

function api(extra: Parameters<typeof simularApi>[0] = {}, dados: VoluntariadoDoMilitar = doMilitar()) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [`GET /api/unidades/u-1sb/voluntariado/${MES}`]: { status: 200, corpo: LISTA },
    [`GET /api/militares/m3/voluntariado/${MES}`]: { status: 200, corpo: dados },
    [`PATCH /api/militares/m3/voluntariado/${MES}`]: { status: 200, corpo: doMilitar() },
    ...extra,
  });
}
const calendario = () => screen.getByRole('group', { name: 'Calendário do voluntariado' });
const celaDoDia = (n: number) => calendario().querySelector<HTMLElement>(`[data-linha-do-dia="${dia(n)}"]`)!;
const botaoDoDia = (n: number) => within(celaDoDia(n)).getByRole('button', { name: `Outro horário do dia ${n}` });
const bloco = (n: number, de: string, ate: string) => within(celaDoDia(n)).getByRole('button', { name: `Dia ${n}, ${de} às ${ate}` });
const salvar = () => screen.getByRole('button', { name: 'Salvar' });
const abrirOPainel = async (n: number) => {
  await userEvent.click(botaoDoDia(n));
  return within(await screen.findByRole('dialog', { name: `Horários extras do dia ${n}` }));
};
async function preencher(painel: ReturnType<typeof within>, linha: number, inicio: string, fim: string) {
  const i = painel.getByLabelText(`Início do horário ${linha}`);
  const f = painel.getByLabelText(`Fim do horário ${linha}`);
  await userEvent.clear(i);
  await userEvent.type(i, inicio);
  await userEvent.clear(f);
  await userEvent.type(f, fim);
}
const abrirOMilitar = async () => {
  abrir('/voluntariado?militar=m3');
  await screen.findByRole('heading', { name: 'SD ANDRADE' });
};

afterEach(() => {
  try {
    window.localStorage.clear();
  } catch {
    /* sem armazenamento */
  }
});

describe('o botão do dia: "Outro horário" (7.2)', () => {
  it('cada dia do mês tem o botão, depois do número do dia (do lado oposto)', async () => {
    api();
    await abrirOMilitar();
    expect(within(calendario()).getAllByRole('button', { name: /^Outro horário do dia / })).toHaveLength(diasDoMes(MES).length);
    const numero = within(celaDoDia(5)).getByRole('button', { name: /^Dia 5: / });
    expect(numero.compareDocumentPosition(botaoDoDia(5)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('abre um painel com "Adicionar horário"; cada horário tem "das" e "às" e se pode tirar', async () => {
    api();
    await abrirOMilitar();
    const painel = await abrirOPainel(5);
    expect(painel.getByText(/Nenhum horário fora dos blocos/)).toBeInTheDocument();
    await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
    expect(painel.getByLabelText('Início do horário 1')).toBeInTheDocument();
    expect(painel.getByLabelText('Fim do horário 1')).toBeInTheDocument();
    expect(painel.getByText('das')).toBeInTheDocument();
    expect(painel.getByText('às')).toBeInTheDocument();
    await userEvent.click(painel.getByRole('button', { name: 'Tirar o horário 1' }));
    expect(painel.queryByLabelText('Início do horário 1')).toBeNull();
  });

  it('o horário marcado aparece no dia como texto, o bloco que ele toca fica parcial, e o salvar manda a faixa', async () => {
    const f = api();
    await abrirOMilitar();
    const painel = await abrirOPainel(5);
    await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
    await preencher(painel, 1, '09:30', '11:00');
    expect(within(celaDoDia(5)).getByText('9h30 às 11h')).toBeInTheDocument();
    expect(bloco(5, '8h', '16h')).toHaveAttribute('data-estado', 'parcial');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(salvar());
    await responderConfirmacao('Alterar');
    await waitFor(() => expect(corpoEnviado(f, `PATCH /api/militares/m3/voluntariado/${MES}`)).toEqual(porDia([faixa(dia(5), '09:30', '11:00')])));
  });

  it('Review Focus 2: a faixa fora dos blocos já gravada aparece no dia e não some ao salvar outra mudança', async () => {
    const f = api({}, doMilitar({ faixas: [faixa(dia(12), '09:30', '11:00')] }));
    await abrirOMilitar();
    expect(within(celaDoDia(12)).getByText('9h30 às 11h')).toBeInTheDocument();
    await userEvent.click(bloco(5, '20h', '24h'));
    await userEvent.click(salvar());
    await responderConfirmacao('Alterar');
    await waitFor(() => expect(corpoEnviado(f, `PATCH /api/militares/m3/voluntariado/${MES}`)).toEqual(porDia([faixa(dia(5), '20:00', '24:00')])));
  });

  it('um horário que é exatamente um bloco vira o bloco marcado, sem linha de texto repetida', async () => {
    api();
    await abrirOMilitar();
    const painel = await abrirOPainel(5);
    await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
    await preencher(painel, 1, '08:00', '16:00');
    expect(bloco(5, '8h', '16h')).toHaveAttribute('data-estado', 'cheio');
    // a linha de texto repetida não existe (a dica do bloco, de passar o mouse, também diz "8h às 16h": ela é um tooltip)
    expect(within(celaDoDia(5)).queryAllByText('8h às 16h').filter((e) => e.getAttribute('role') !== 'tooltip')).toHaveLength(0);
  });

  it('Review Focus 3: um horário que encosta ou cobre um bloco marcado não duplica: o dia mostra a união e o salvar manda uma faixa só', async () => {
    const f = api();
    await abrirOMilitar();
    await userEvent.click(bloco(5, '8h', '16h'));
    const painel = await abrirOPainel(5);
    await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
    // 07:00 às 09:00 pega o começo do bloco marcado; 15:00 às 18:00 pega o fim e passa dele
    await preencher(painel, 1, '07:00', '09:00');
    expect(within(celaDoDia(5)).getByText('7h às 16h')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(salvar());
    await responderConfirmacao('Alterar');
    await waitFor(() => expect(corpoEnviado(f, `PATCH /api/militares/m3/voluntariado/${MES}`)).toEqual(porDia([faixa(dia(5), '07:00', '16:00')])));
  });

  describe('Review Focus 4: horário inválido', () => {
    it('o fim antes do começo mostra o erro no campo e o salvar não sai', async () => {
      const f = api();
      await abrirOMilitar();
      const painel = await abrirOPainel(5);
      await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
      await preencher(painel, 1, '10:00', '09:00');
      expect(painel.getByRole('alert')).toHaveTextContent('O fim precisa ser depois do início.');
      expect(painel.getByLabelText('Fim do horário 1')).toHaveAttribute('aria-invalid', 'true');
      await userEvent.keyboard('{Escape}');
      // 6.256: sem nenhuma mudança que valha, o "Salvar" fica desligado (não há mais o "ir para o próximo", que seguia adiante mesmo assim)
      expect(salvar()).toBeDisabled();
      expect(f.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
    });

    it('com uma mudança válida e um horário com erro, o Salvar avisa "Corrija os horários" e nada é enviado', async () => {
      const f = api();
      await abrirOMilitar();
      await userEvent.click(bloco(8, '8h', '16h'));
      const painel = await abrirOPainel(5);
      await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
      await preencher(painel, 1, '10:00', '09:00');
      await userEvent.keyboard('{Escape}');
      await userEvent.click(salvar());
      expect(await screen.findByText(/Corrija os horários/)).toBeInTheDocument();
      expect(f.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
    });

    it('uma hora que não existe (25:00) também: o erro diz como escrever, e corrigir libera o salvar', async () => {
      const f = api();
      await abrirOMilitar();
      const painel = await abrirOPainel(5);
      await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
      await preencher(painel, 1, '25:00', '11:00');
      expect(painel.getByRole('alert')).toHaveTextContent('Use a hora no formato HH:MM.');
      await preencher(painel, 1, '09:00', '11:00');
      expect(painel.queryByRole('alert')).toBeNull();
      await userEvent.keyboard('{Escape}');
      await userEvent.click(salvar());
      await responderConfirmacao('Alterar');
      await waitFor(() => expect(corpoEnviado(f, `PATCH /api/militares/m3/voluntariado/${MES}`)).toEqual(porDia([faixa(dia(5), '09:00', '11:00')])));
    });
  });

  it('tirar o horário no painel tira o texto do dia', async () => {
    api({}, doMilitar({ faixas: [faixa(dia(12), '09:30', '11:00')] }));
    await abrirOMilitar();
    const painel = await abrirOPainel(12);
    await userEvent.click(painel.getByRole('button', { name: 'Tirar o horário 1' }));
    expect(within(celaDoDia(12)).queryByText('9h30 às 11h')).toBeNull();
  });
});

describe('achados da revisão da 7.2', () => {
  it('C1: editar o "outro horário" depois de ele ter encostado num bloco marcado não desmarca o bloco', async () => {
    api();
    await abrirOMilitar();
    await userEvent.click(bloco(5, '8h', '16h'));
    const painel = await abrirOPainel(5);
    await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
    await preencher(painel, 1, '07:00', '09:00');
    expect(within(celaDoDia(5)).getByText('7h às 16h')).toBeInTheDocument();
    // corrigir o fim passa por um estado inválido ("09:0"): o bloco continua marcado em todo o caminho
    const fim = painel.getByLabelText('Fim do horário 1');
    await userEvent.clear(fim);
    await userEvent.type(fim, '0930');
    expect(bloco(5, '8h', '16h')).toHaveAttribute('data-estado', 'cheio');
    expect(within(celaDoDia(5)).getByText('7h às 16h')).toBeInTheDocument();
    // tirar o horário devolve o dia ao que o bloco marcava
    await userEvent.click(painel.getByRole('button', { name: 'Tirar o horário 1' }));
    expect(bloco(5, '8h', '16h')).toHaveAttribute('data-estado', 'cheio');
    expect(celaDoDia(5).querySelector('[data-outras]')).toBeNull();
  });

  it('C2: no celular só se digitam números: "0930" vira 09:30 sozinho, e o horário vale', async () => {
    const f = api();
    await abrirOMilitar();
    const painel = await abrirOPainel(5);
    await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
    await userEvent.type(painel.getByLabelText('Início do horário 1'), '0930');
    await userEvent.type(painel.getByLabelText('Fim do horário 1'), '1100');
    expect(painel.getByLabelText('Início do horário 1')).toHaveValue('09:30');
    expect(painel.getByLabelText('Fim do horário 1')).toHaveValue('11:00');
    expect(painel.queryByRole('alert')).toBeNull();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(salvar());
    await responderConfirmacao('Alterar');
    await waitFor(() => expect(corpoEnviado(f, `PATCH /api/militares/m3/voluntariado/${MES}`)).toEqual(porDia([faixa(dia(5), '09:30', '11:00')])));
  });

  it('I1: Enter dentro do painel não salva o mês', async () => {
    const f = api();
    await abrirOMilitar();
    const painel = await abrirOPainel(5);
    await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
    await userEvent.type(painel.getByLabelText('Início do horário 1'), '0930{Enter}');
    await userEvent.type(painel.getByLabelText('Fim do horário 1'), '1100{Enter}');
    expect(f.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
    // e o Enter no botão do relógio abre o painel, em vez de salvar
    await userEvent.keyboard('{Escape}');
    botaoDoDia(6).focus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: 'Horários extras do dia 6' })).toBeInTheDocument();
    expect(f.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
  });

  it('I2: "Limpar" desfaz também os outros horários e o erro que ficou num painel: o salvar sai e o painel reabre vazio', async () => {
    const f = api({}, doMilitar({ faixas: [faixa(dia(12), '09:30', '11:00')] }));
    await abrirOMilitar();
    const painel = await abrirOPainel(12);
    await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
    await userEvent.type(painel.getByLabelText('Início do horário 2'), '13');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(within(celaDoDia(12)).queryByText('9h30 às 11h')).toBeNull();
    await userEvent.click(salvar());
    await responderConfirmacao('Alterar');
    await waitFor(() => expect(corpoEnviado(f, `PATCH /api/militares/m3/voluntariado/${MES}`)).toEqual({ dias: [{ data: dia(12), faixas: [] }] }));
    const reaberto = await abrirOPainel(12);
    expect(reaberto.queryByLabelText('Início do horário 1')).toBeNull();
  });

  it('uma faixa gravada que mistura blocos e horário solto (07:00 às 16:00) abre separada: o bloco 08–16 marcado e o "outro horário" 07:00 às 08:00 no painel', async () => {
    api({}, doMilitar({ faixas: [faixa(dia(5), '07:00', '16:00')] }));
    await abrirOMilitar();
    expect(within(celaDoDia(5)).getByText('7h às 16h')).toBeInTheDocument();
    expect(bloco(5, '8h', '16h')).toHaveAttribute('data-estado', 'cheio');
    const painel = await abrirOPainel(5);
    expect(painel.getByLabelText('Início do horário 1')).toHaveValue('07:00');
    expect(painel.getByLabelText('Fim do horário 1')).toHaveValue('08:00');
  });
});

describe('achados do pool (6.53, item 20): o fim "00:00" e a linha só com o início', () => {
  it('fechar o painel com a linha só com o início: ao abrir de novo, o erro está no campo do fim (e o botão do dia continua marcado com erro)', async () => {
    api();
    await abrirOMilitar();
    const painel = await abrirOPainel(5);
    await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
    await userEvent.type(painel.getByLabelText('Início do horário 1'), '0930');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Horários extras do dia 5' })).toBeNull());
    const reaberto = await abrirOPainel(5);
    expect(await reaberto.findByRole('alert')).toHaveTextContent('Falta a hora do fim.');
    expect(reaberto.getByLabelText('Fim do horário 1')).toHaveAttribute('aria-invalid', 'true');
  });

  it('Review Focus 4: o fim 00:00 vale 24:00 (20:00 às 00:00 é aceito e vai como 24:00); início e fim iguais continuam recusados, também 00:00 e 00:00', async () => {
    const f = api();
    await abrirOMilitar();
    const painel = await abrirOPainel(5);
    await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
    await preencher(painel, 1, '20:00', '00:00');
    expect(painel.queryByRole('alert')).toBeNull();
    await preencher(painel, 1, '10:00', '10:00');
    expect(painel.getByRole('alert')).toHaveTextContent('O fim precisa ser depois do início.');
    await preencher(painel, 1, '00:00', '00:00');
    expect(painel.getByRole('alert')).toHaveTextContent('O fim precisa ser depois do início.');
    await preencher(painel, 1, '20:00', '00:00');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(salvar());
    await responderConfirmacao('Alterar');
    await waitFor(() => expect(corpoEnviado(f, `PATCH /api/militares/m3/voluntariado/${MES}`)).toEqual(porDia([faixa(dia(5), '20:00', '24:00')])));
  });

  it('a linha só com o início (o fim vazio) mostra o erro no campo do fim ao sair do início, e o painel não deixa a pessoa achar que está tudo certo', async () => {
    api();
    await abrirOMilitar();
    const painel = await abrirOPainel(5);
    await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
    await userEvent.type(painel.getByLabelText('Início do horário 1'), '0930');
    await userEvent.tab();
    // o foco foi para o fim, que ainda está vazio: sem erro enquanto a pessoa vai digitar
    expect(painel.queryByRole('alert')).toBeNull();
    // saiu do fim sem preencher: o erro aparece no campo
    await userEvent.tab();
    expect(await painel.findByRole('alert')).toHaveTextContent('Falta a hora do fim.');
    expect(painel.getByLabelText('Fim do horário 1')).toHaveAttribute('aria-invalid', 'true');
  });

  it('(pool 30 e) com o fim digitado e o início vazio: "Falta a hora do início.", no campo do início; uma hora mal escrita continua dizendo o formato', async () => {
    api();
    await abrirOMilitar();
    const painel = await abrirOPainel(5);
    await userEvent.click(painel.getByRole('button', { name: 'Adicionar horário' }));
    await userEvent.type(painel.getByLabelText('Fim do horário 1'), '1130');
    // sai do fim sem nenhum aviso (o início ainda não foi visitado) e passa pelo início vazio
    await userEvent.tab();
    expect(painel.queryByRole('alert')).toBeNull();
    await userEvent.click(painel.getByLabelText('Início do horário 1'));
    await userEvent.tab();
    expect(await painel.findByRole('alert')).toHaveTextContent('Falta a hora do início.');
    expect(painel.getByLabelText('Início do horário 1')).toHaveAttribute('aria-invalid', 'true');
    expect(painel.getByLabelText('Fim do horário 1')).not.toHaveAttribute('aria-invalid', 'true');
    await userEvent.type(painel.getByLabelText('Início do horário 1'), '9');
    await userEvent.tab();
    expect(await painel.findByRole('alert')).toHaveTextContent('Use a hora no formato HH:MM.');
  });
});

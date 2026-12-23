import { mesPorExtenso, nomeDoMes, somarMeses, type Cota, type ItemDaCopiaDeCotas, type Servico } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi, trava } from './apoio';

// 6.297, task 6 (item 264, API da 6.296): "Copiar cotas de <mês>" abre a janela com o que vai entrar; cada linha tem a quantidade (0 vale) e uma caixa para tirar a cota da cópia.
// Serviços e números fictícios.
const mes = mesAtual();
const anterior = somarMeses(mes, -1);
const COPIAR = '/api/unidades/u-1sb/cotas/copiar';
const item = (i: Partial<ItemDaCopiaDeCotas>): ItemDaCopiaDeCotas => ({ servicoId: 'sv-jes', servico: 'JES', cor: '#6E56A8', quantidade: 30, prioridade: 1, acumula: true, situacao: 'entra', ...i });
const LEITURA: ItemDaCopiaDeCotas[] = [
  item({}),
  item({ servicoId: 'sv-pe', servico: 'PE Seguro', cor: '#3C5F9C', quantidade: 10, prioridade: 2 }),
  item({ servicoId: 'sv-verao', servico: 'Operação Verão', cor: '#178A80', quantidade: 6, prioridade: 3 }),
  item({ servicoId: 'sv-velho', servico: 'Diária antiga', cor: '#8C4A7A', quantidade: 4, prioridade: 4, situacao: 'desativado' }),
  item({ servicoId: 'sv-def', servico: 'Defensoria', cor: '#B55A30', quantidade: 8, prioridade: 5, situacao: 'ja_existe' }),
];
const servico = (s: Partial<Servico>): Servico => ({ id: 'x', nome: 'X', tipo: 'diaria', operacao: null, rotuloImpressao: null, cor: '#000000', tiraDoExpediente: false, semEscala: false, consideraVoluntariado: true, ativo: true, fixo: false, turnos: [], ...s });
const doMes: Cota = { id: 'c1', mes, servicoId: 'sv-def', quantidade: 8, prioridade: 5, servico: 'Defensoria', cor: '#B55A30', distribuidas: 0, usadaPeloSeguinte: 0, dias: [], acumula: true, sobra: null, disponivel: 8 };

function api(extra: Parameters<typeof simularApi>[0] = {}, leitura: ItemDaCopiaDeCotas[] = LEITURA, cotas: Cota[] = [doMes]) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/cotas': { status: 200, corpo: cotas },
    'GET /api/unidades/u-1sb/cotas/abaixo': { status: 200, corpo: [] },
    'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: [servico({ id: 'sv-jes', nome: 'JES', tipo: 'pjes' })] },
    [`GET ${COPIAR}`]: { status: 200, corpo: leitura },
    ...extra,
  });
}
const abrirJanela = async () => {
  await userEvent.click(await screen.findByRole('button', { name: `Copiar cotas de ${nomeDoMes(anterior)}` }));
  return screen.findByRole('dialog', { name: `Copiar cotas de ${nomeDoMes(anterior)} para ${nomeDoMes(mes)}` });
};
const botaoDeCopiar = (janela: HTMLElement) => within(janela).getByRole('button', { name: /^(Copiar \d+ cotas?|Nada para copiar)$/ });
const caixa = (janela: HTMLElement, servico: string) => within(janela).getByRole('checkbox', { name: `Copiar a cota de ${servico}` });
const quantidade = (janela: HTMLElement, servico: string) => within(janela).getByRole('spinbutton', { name: `Quantidade de ${servico} em ${mesPorExtenso(mes)}` });

afterEach(() => vi.restoreAllMocks());

describe('a janela "Copiar cotas de <mês>" (6.297, task 6)', () => {
  it('o botão do alto abre a janela com o título, a orientação e uma linha por cota, sem copiar nada ainda', async () => {
    const f = api();
    abrir('/cotas');
    const janela = await abrirJanela();
    expect(within(janela).getByText(`Confira as quantidades de ${nomeDoMes(mes)}. Desmarque o que não deve entrar. Zero também vale: a cota fica só com a sobra.`)).toBeInTheDocument();
    expect(await within(janela).findByText('PE Seguro')).toBeInTheDocument();
    expect(f.mock.calls.some(([e]) => String(e).includes(`${COPIAR}?de=${anterior}&para=${mes}`))).toBe(true);
    expect(chamadasA(f, `POST ${COPIAR}`)).toBe(0);
    expect(quantidade(janela, 'JES')).toHaveValue(30);
    expect(quantidade(janela, 'PE Seguro')).toHaveValue(10);
    expect(caixa(janela, 'JES')).toBeChecked();
  });

  it('o serviço desativado aparece apagado, com o motivo, e não tem caixa; o que já existe aparece apagado, com "já existe em <mês>"', async () => {
    api();
    abrir('/cotas');
    const janela = await abrirJanela();
    await within(janela).findByText('Diária antiga');
    expect(within(janela).getByText('Serviço desativado: reative em Turnos para copiar.')).toBeInTheDocument();
    expect(within(janela).queryByRole('checkbox', { name: 'Copiar a cota de Diária antiga' })).toBeNull();
    expect(within(janela).queryByRole('spinbutton', { name: /Diária antiga/ })).toBeNull();
    expect(within(janela).getByText(`já existe em ${mesPorExtenso(mes)}`)).toBeInTheDocument();
    expect(within(janela).queryByRole('checkbox', { name: 'Copiar a cota de Defensoria' })).toBeNull();
    // o botão conta só as que entram
    expect(botaoDeCopiar(janela)).toHaveTextContent('Copiar 3 cotas');
  });

  it('mudar a quantidade (zero inclusive) e desmarcar uma cota manda só o que ficou, e a janela fecha com o aviso', async () => {
    const f = api({ [`POST ${COPIAR}`]: { status: 200, corpo: { copiados: 2, puladas: 0 } } });
    abrir('/cotas');
    const janela = await abrirJanela();
    await within(janela).findByText('PE Seguro');
    await userEvent.clear(quantidade(janela, 'JES'));
    await userEvent.type(quantidade(janela, 'JES'), '25');
    await userEvent.clear(quantidade(janela, 'Operação Verão'));
    await userEvent.type(quantidade(janela, 'Operação Verão'), '0');
    await userEvent.click(caixa(janela, 'PE Seguro'));
    expect(botaoDeCopiar(janela)).toHaveTextContent('Copiar 2 cotas');
    await userEvent.click(botaoDeCopiar(janela));
    await waitFor(() =>
      expect(corpoEnviado(f, `POST ${COPIAR}`)).toEqual({ de: anterior, para: mes, itens: [{ servicoId: 'sv-jes', quantidade: 25 }, { servicoId: 'sv-verao', quantidade: 0 }] }),
    );
    expect(await screen.findByText(`2 cotas copiadas de ${mesPorExtenso(anterior)}. 1 de serviço desativado ficou de fora.`)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('a cota desmarcada fica sem a quantidade para editar; com uma só, o botão fala no singular; sem nenhuma, "Nada para copiar" e desligado', async () => {
    api();
    abrir('/cotas');
    const janela = await abrirJanela();
    await within(janela).findByText('PE Seguro');
    await userEvent.click(caixa(janela, 'PE Seguro'));
    expect(quantidade(janela, 'PE Seguro')).toBeDisabled();
    await userEvent.click(caixa(janela, 'Operação Verão'));
    expect(botaoDeCopiar(janela)).toHaveTextContent('Copiar 1 cota');
    await userEvent.click(caixa(janela, 'JES'));
    expect(botaoDeCopiar(janela)).toHaveTextContent('Nada para copiar');
    expect(botaoDeCopiar(janela)).toBeDisabled();
  });

  it('quantidade vazia ou negativa de uma cota marcada desliga o botão', async () => {
    api();
    abrir('/cotas');
    const janela = await abrirJanela();
    await within(janela).findByText('PE Seguro');
    await userEvent.clear(quantidade(janela, 'JES'));
    expect(quantidade(janela, 'JES')).toBeInvalid();
    expect(botaoDeCopiar(janela)).toBeDisabled();
    await userEvent.type(quantidade(janela, 'JES'), '0');
    expect(botaoDeCopiar(janela)).toBeEnabled();
    fireEvent.change(quantidade(janela, 'JES'), { target: { value: '-3' } });
    expect(botaoDeCopiar(janela)).toBeDisabled();
    // se a cota sai da cópia, a quantidade dela não segura o botão
    await userEvent.click(caixa(janela, 'JES'));
    expect(botaoDeCopiar(janela)).toBeEnabled();
  });

  it('"Cancelar" fecha sem copiar', async () => {
    const f = api();
    abrir('/cotas');
    const janela = await abrirJanela();
    await within(janela).findByText('PE Seguro');
    await userEvent.click(within(janela).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chamadasA(f, `POST ${COPIAR}`)).toBe(0);
  });

  it('dois cliques seguidos em "Copiar N cotas" mandam um pedido só', async () => {
    const { espera, soltar } = trava();
    const f = api({ [`POST ${COPIAR}`]: { status: 200, corpo: { copiados: 3, puladas: 0 }, espera } });
    abrir('/cotas');
    const janela = await abrirJanela();
    await within(janela).findByText('PE Seguro');
    const botao = botaoDeCopiar(janela);
    fireEvent.click(botao);
    fireEvent.click(botao);
    expect(botao).toBeDisabled();
    soltar();
    expect(await screen.findByText(/3 cotas copiadas de/)).toBeInTheDocument();
    expect(chamadasA(f, `POST ${COPIAR}`)).toBe(1);
  });

  it('erro da API fica na janela, que continua aberta com o que foi escolhido', async () => {
    api({ [`POST ${COPIAR}`]: { status: 400, corpo: { erro: 'Alguma cota já existe no mês de destino.' } } });
    abrir('/cotas');
    const janela = await abrirJanela();
    await within(janela).findByText('PE Seguro');
    await userEvent.click(caixa(janela, 'PE Seguro'));
    await userEvent.click(botaoDeCopiar(janela));
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Alguma cota já existe no mês de destino.');
    expect(caixa(janela, 'PE Seguro')).not.toBeChecked();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('o mês de origem sem cotas diz isso e não oferece copiar', async () => {
    api({}, []);
    abrir('/cotas');
    const janela = await abrirJanela();
    expect(await within(janela).findByText(`${mesPorExtenso(anterior)} não tem cotas.`)).toBeInTheDocument();
    expect(botaoDeCopiar(janela)).toBeDisabled();
  });

  it('se a leitura prévia falha, a janela diz o motivo e o botão fica desligado', async () => {
    api({ [`GET ${COPIAR}`]: { status: 500, corpo: { erro: 'Não deu para ler as cotas do mês.' } } });
    abrir('/cotas');
    const janela = await abrirJanela();
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Não deu para ler as cotas do mês.');
    // com a leitura falha o botão não finge que sabe o que há para copiar
    expect(within(janela).getByRole('button', { name: 'Copiar' })).toBeDisabled();
  });

  it('abrir de novo lê de novo: o que mudou no meio aparece', async () => {
    const f = api();
    abrir('/cotas');
    let janela = await abrirJanela();
    await within(janela).findByText('PE Seguro');
    await userEvent.click(within(janela).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    janela = await abrirJanela();
    await within(janela).findByText('PE Seguro');
    expect(chamadasA(f, `GET ${COPIAR}`)).toBe(2);
  });

  it('no mês sem cotas, o "Copiar cotas" do aviso abre a mesma janela', async () => {
    api({}, LEITURA, []);
    abrir('/cotas');
    const vazio = await screen.findByText(/Nenhuma cota em/);
    await userEvent.click(within(vazio.parentElement!).getByRole('button', { name: `Copiar cotas de ${nomeDoMes(anterior)}` }));
    expect(await screen.findByRole('dialog', { name: `Copiar cotas de ${nomeDoMes(anterior)} para ${nomeDoMes(mes)}` })).toBeInTheDocument();
  });

  it('quem só consulta não tem o botão', async () => {
    const eu = { ...EU_EXEMPLO, papeis: [], unidades: [], unidadesSoConsulta: EU_EXEMPLO.unidades };
    api({ '/api/eu': { status: 200, corpo: eu } });
    abrir('/cotas');
    await screen.findByRole('button', { name: /^Defensoria, prioridade/ });
    expect(screen.queryByRole('button', { name: /^Copiar cotas de/ })).toBeNull();
  });
});

describe('a janela "Adicionar cota" aceita quantidade 0 (6.297, task 6)', () => {
  it('o campo vai de 0 a 10000 e a cota com 0 é enviada', async () => {
    const f = api({ 'POST /api/unidades/u-1sb/cotas': { status: 200, corpo: { ...doMes, id: 'c9', quantidade: 0 } } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar cota' }));
    const campo = await screen.findByLabelText('Quantidade');
    expect(campo).toHaveAttribute('min', '0');
    await userEvent.type(campo, '0');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/cotas')).toMatchObject({ mes, servicoId: 'sv-jes', quantidade: 0 }));
  });
});

describe('o aviso depois de copiar (6.297, task 6)', () => {
  it('com vários serviços desativados de fora, o texto vai para o plural', async () => {
    api({ [`POST ${COPIAR}`]: { status: 200, corpo: { copiados: 1, puladas: 0 } } }, [item({}), item({ servicoId: 'sv-a', servico: 'Antiga A', situacao: 'desativado' }), item({ servicoId: 'sv-b', servico: 'Antiga B', situacao: 'desativado' })]);
    abrir('/cotas');
    const janela = await abrirJanela();
    await within(janela).findByText('Antiga A');
    await userEvent.click(botaoDeCopiar(janela));
    expect(await screen.findByText(`1 cota copiada de ${mesPorExtenso(anterior)}. 2 de serviço desativado ficaram de fora.`)).toBeInTheDocument();
  });

  it('sem nenhuma cota gravada (o destino ganhou a mesma cota no meio), o aviso diz que não houve cota nova', async () => {
    api({ [`POST ${COPIAR}`]: { status: 200, corpo: { copiados: 0, puladas: 0 } } });
    abrir('/cotas');
    const janela = await abrirJanela();
    await within(janela).findByText('PE Seguro');
    await userEvent.click(botaoDeCopiar(janela));
    expect(await screen.findByText(`Nenhuma cota nova: ${mesPorExtenso(anterior)} não tem cotas, ou elas já estão em ${mesPorExtenso(mes)}.`)).toBeInTheDocument();
  });
});

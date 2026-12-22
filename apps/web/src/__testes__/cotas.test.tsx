import { mesPorExtenso, nomeDoMes, somarMeses, type Cota, type DiaDaCota, type Servico } from 'contratos';
import { corLegivel } from '@/lib/cores';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { restantesPorServico } from '@/lib/cotas';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi, trava, responderConfirmacao } from './apoio';

const hexParaRgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const mes = mesAtual();
const anterior = somarMeses(mes, -1);
const cota = (c: Partial<Cota>): Cota => ({
  id: 'c1', mes, servicoId: 'sv-jes', quantidade: 30, prioridade: 1, servico: 'JES', cor: '#6E56A8', distribuidas: 12, usadaPeloSeguinte: 0, dias: [], acumula: true, sobra: null, disponivel: c.quantidade ?? 30, ...c,
});
const COTAS: Cota[] = [
  cota({}),
  cota({ id: 'c2', servicoId: 'sv-pe', servico: 'PE Seguro', cor: '#3C5F9C', quantidade: 10, prioridade: 2, distribuidas: 13 }),
];
const servico = (s: Partial<Servico>): Servico => ({ id: 'x', nome: 'X', tipo: 'diaria', operacao: null, rotuloImpressao: null, cor: '#000000', tiraDoExpediente: false, semEscala: false, consideraVoluntariado: true, ativo: true, fixo: false, turnos: [], ...s });
const SERVICOS = [
  servico({ id: 'sv-jes', nome: 'JES', tipo: 'pjes' }),
  servico({ id: 'sv-pe', nome: 'PE Seguro', tipo: 'diaria' }),
  servico({ id: 'sv-pronto', nome: 'Pronto', tipo: 'ordinario' }),
  servico({ id: 'sv-velho', nome: 'Diária antiga', tipo: 'diaria', ativo: false }),
];

function api(extra: Parameters<typeof simularApi>[0] = {}, cotas: Cota[] = COTAS) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/cotas': { status: 200, corpo: cotas },
    'GET /api/unidades/u-1sb/cotas/abaixo': { status: 200, corpo: [] },
    'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: SERVICOS },
    ...extra,
  });
}
// a cota na lista da esquerda (6.297): o botão tem o nome do serviço, a prioridade e a régua dita em palavras
const itemDe = (nome: string) => screen.findByRole('button', { name: new RegExp(`^${nome}, prioridade`) });

afterEach(() => vi.restoreAllMocks());

describe('cotas', () => {
  it('lista as cotas do mês com serviço e prioridade, sem a coluna Origem (6.72)', async () => {
    api();
    abrir('/cotas');
    const jes = await itemDe('JES');
    expect(jes).toHaveTextContent(/^1/);
    await itemDe('PE Seguro');
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Origem' })).toBeNull();
    expect(screen.queryByText('Interna')).toBeNull();
    expect(screen.queryByText('Externa')).toBeNull();
    expect(screen.queryByText('não conta para a meta')).toBeNull();
  });

  // 6.227: o quadrado e a barra da cota mostram a mesma cor das células da Grade (a cor ajustada para contraste); a salva não muda
  it('o quadrado e a barra do serviço usam a cor ajustada, a mesma das células', async () => {
    api({}, [cota({ cor: '#3C78D8' })]);
    abrir('/cotas');
    const jes = await itemDe('JES');
    const ajustada = corLegivel('#3C78D8').fundo;
    expect(ajustada).not.toBe('#3C78D8');
    const quadrado = jes.querySelector('span[aria-hidden].size-3') as HTMLElement;
    expect(quadrado.style.backgroundColor).toBe(hexParaRgb(ajustada));
    const preenchido = jes.querySelector('[data-regua-cheio]') as HTMLElement;
    expect(preenchido.style.backgroundColor).toBe(hexParaRgb(ajustada));
  });

  it('a régua da cota diz quantos foram escalados do disponível', async () => {
    api();
    abrir('/cotas');
    const jes = await itemDe('JES');
    expect(jes).toHaveAccessibleName('JES, prioridade 1, 12 de 30 escalados, só o total, qualquer dia');
    expect(jes).toHaveTextContent('12 de 30 escalados');
    expect((jes.querySelector('[data-regua-cheio]') as HTMLElement).style.width).toBe('40%');
  });

  it('distribuídas acima da cota enchem a régua e avisam', async () => {
    api();
    abrir('/cotas');
    const pe = await itemDe('PE Seguro');
    expect(pe).toHaveAccessibleName('PE Seguro, prioridade 2, 13 de 10 escalados, só o total, qualquer dia, passou da cota');
    expect((pe.querySelector('[data-regua-cheio]') as HTMLElement).style.width).toBe('100%');
  });

  it('mês sem cotas mostra o convite para adicionar ou copiar', async () => {
    api({}, []);
    abrir('/cotas');
    expect(await screen.findByText(/Nenhuma cota em/)).toBeInTheDocument();
  });

  it('copiar do mês anterior envia de e para e mostra quantas entraram', async () => {
    const f = api({ 'POST /api/unidades/u-1sb/cotas/copiar': { status: 200, corpo: { copiados: 2, puladas: 0 } } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Copiar do mês anterior' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/cotas/copiar')).toEqual({ de: anterior, para: mes }));
    expect(await screen.findByText(`2 cotas copiadas de ${mesPorExtenso(anterior)}.`)).toBeInTheDocument();
  });

  it('dois cliques seguidos em "Copiar do mês anterior" mandam um pedido só; o botão fica desabilitado enquanto copia', async () => {
    const { espera, soltar } = trava();
    const f = api({ 'POST /api/unidades/u-1sb/cotas/copiar': { status: 200, corpo: { copiados: 1, puladas: 0 }, espera } });
    abrir('/cotas');
    const botao = await screen.findByRole('button', { name: 'Copiar do mês anterior' });
    fireEvent.click(botao);
    fireEvent.click(botao);
    expect(botao).toBeDisabled();
    soltar();
    expect(await screen.findByText(`1 cota copiada de ${mesPorExtenso(anterior)}.`)).toBeInTheDocument();
    expect(chamadasA(f, 'POST /api/unidades/u-1sb/cotas/copiar')).toBe(1);
    await waitFor(() => expect(botao).toBeEnabled());
  });

  it('copiar sem nada novo explica o motivo', async () => {
    api({ 'POST /api/unidades/u-1sb/cotas/copiar': { status: 200, corpo: { copiados: 0, puladas: 0 } } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Copiar do mês anterior' }));
    expect(await screen.findByText(`Nenhuma cota nova: ${mesPorExtenso(anterior)} não tem cotas, ou elas já estão em ${mesPorExtenso(mes)}.`)).toBeInTheDocument();
  });

  it('copiar com cota de serviço desativado diz quantas ficaram de fora', async () => {
    api({ 'POST /api/unidades/u-1sb/cotas/copiar': { status: 200, corpo: { copiados: 1, puladas: 1 } } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Copiar do mês anterior' }));
    expect(await screen.findByText(`1 cota copiada de ${mesPorExtenso(anterior)}. 1 de serviço desativado ficou de fora.`)).toBeInTheDocument();
  });

  it('com várias de fora o texto vai para o plural', async () => {
    api({ 'POST /api/unidades/u-1sb/cotas/copiar': { status: 200, corpo: { copiados: 2, puladas: 2 } } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Copiar do mês anterior' }));
    expect(await screen.findByText(`2 cotas copiadas de ${mesPorExtenso(anterior)}. 2 de serviço desativado ficaram de fora.`)).toBeInTheDocument();
  });

  // o texto vale mesmo quando o mês tem outras cotas que o destino já tinha (copiar uma segunda vez): só diz o que ficou de fora
  it('copiar quando as que faltam são de serviço desativado explica o motivo e o que fazer', async () => {
    api({ 'POST /api/unidades/u-1sb/cotas/copiar': { status: 200, corpo: { copiados: 0, puladas: 2 } } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Copiar do mês anterior' }));
    expect(await screen.findByText('Nenhuma cota copiada: 2 de serviço desativado ficaram de fora. Reative o serviço na tela de Turnos para copiá-las.')).toBeInTheDocument();
    expect(screen.queryByText(/Nenhuma cota nova/)).toBeNull();
  });

  it('sem serviço PJES ou diária para a cota, o aviso manda para a tela de Turnos', async () => {
    simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      'GET /api/unidades/u-1sb/cotas': { status: 200, corpo: [] },
      'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: [servico({ id: 'sv-pronto', nome: 'Pronto', tipo: 'ordinario' })] },
    });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar cota' }));
    expect(await screen.findByText('Cadastre um serviço PJES ou diária na tela de Turnos.')).toBeInTheDocument();
  });

  it('com uma só de serviço desativado, o texto fica no singular', async () => {
    api({ 'POST /api/unidades/u-1sb/cotas/copiar': { status: 200, corpo: { copiados: 0, puladas: 1 } } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Copiar do mês anterior' }));
    expect(await screen.findByText('Nenhuma cota copiada: 1 de serviço desativado ficou de fora. Reative o serviço na tela de Turnos para copiá-la.')).toBeInTheDocument();
  });

  // 6.178: a sobra do mês anterior
  it('a cota com sobra mostra o total disponível ("34 de 46") e, embaixo, a separação ("40 do mês + 6 de novembro"); sem sobra, só "34 de 40"', async () => {
    api({}, [
      cota({ quantidade: 40, distribuidas: 34, sobra: { quantidade: 6, mes: '2026-11' }, disponivel: 46 }),
      cota({ id: 'c2', servicoId: 'sv-pe', servico: 'PE Seguro', quantidade: 40, distribuidas: 34, prioridade: 2 }),
    ]);
    abrir('/cotas');
    const jes = await itemDe('JES');
    expect(jes).toHaveTextContent('34 de 46 escalados');
    expect(within(jes).getByText('40 do mês + 6 de novembro')).toBeInTheDocument();
    expect(jes.querySelector('[data-regua-sobra]')).not.toBeNull();
    const pe = await itemDe('PE Seguro');
    expect(pe).toHaveTextContent('34 de 40 escalados');
    expect(within(pe).queryByText(/do mês \+/)).toBeNull();
    expect(pe.querySelector('[data-regua-sobra]')).toBeNull();
  });

  it('passar do total disponível (e não só da quantidade do mês) enche a régua e avisa', async () => {
    api({}, [cota({ quantidade: 40, distribuidas: 44, sobra: { quantidade: 6, mes: '2026-11' }, disponivel: 46 }), cota({ id: 'c2', servicoId: 'sv-pe', servico: 'PE Seguro', quantidade: 40, distribuidas: 47, disponivel: 46, prioridade: 2 })]);
    abrir('/cotas');
    // 44 de 46: ainda cabe; passar da quantidade de 40 não avisa, porque a sobra vale
    expect(await itemDe('JES')).not.toHaveAccessibleName(/passou da cota/);
    expect(await itemDe('PE Seguro')).toHaveAccessibleName(/47 de 46 escalados.*passou da cota/);
  });

  it('6.200: o que o mês seguinte já usou da sobra conta na régua, e o detalhe explica (nunca vira "passou da cota" por causa disso)', async () => {
    const [aqui, seguinte] = [nomeDoMes(mes), nomeDoMes(somarMeses(mes, 1))];
    api({}, [
      cota({ quantidade: 166, distribuidas: 165, usadaPeloSeguinte: 1 }),
      cota({ id: 'c2', servicoId: 'sv-pe', servico: 'PE Seguro', quantidade: 10, distribuidas: 5, usadaPeloSeguinte: 2, prioridade: 2 }),
    ]);
    abrir('/cotas');
    const jes = await itemDe('JES');
    expect(jes).toHaveTextContent('166 de 166 escalados');
    expect(jes).not.toHaveAccessibleName(/passou da cota/);
    // o JES está aberto: o detalhe explica de onde vêm os 166
    const detalhe = await screen.findByRole('region', { name: 'A cota de JES' });
    expect(within(detalhe).getByText(`165 em ${aqui} + 1 usada em ${seguinte}`)).toBeInTheDocument();
    const pe = await itemDe('PE Seguro');
    expect(pe).toHaveTextContent('7 de 10 escalados');
    expect(pe).not.toHaveAccessibleName(/passou da cota/);
    await userEvent.click(pe);
    expect(within(await screen.findByRole('region', { name: 'A cota de PE Seguro' })).getByText(`5 em ${aqui} + 2 usadas em ${seguinte}`)).toBeInTheDocument();
  });

  it('a linha só da sobra (sem cota no mês) mostra o selo "só a sobra" e "0 do mês + 6 de dezembro"; o detalhe é só para ler: sem editar, remover nem os dias', async () => {
    api({}, [cota({ id: null, quantidade: 0, distribuidas: 2, acumula: false, sobra: { quantidade: 6, mes: '2026-12' }, disponivel: 6 })]);
    abrir('/cotas');
    const linha = await itemDe('JES');
    expect(linha).toHaveTextContent('2 de 6 escalados');
    expect(within(linha).getByText('0 do mês + 6 de dezembro')).toBeInTheDocument();
    expect(within(linha).getByText('só a sobra')).toBeInTheDocument();
    const detalhe = await screen.findByRole('region', { name: 'A cota de JES' });
    expect(within(detalhe).queryByRole('button', { name: /Editar cota|Remover cota/ })).toBeNull();
    expect(within(detalhe).queryByRole('button', { name: /dias/i })).toBeNull();
    expect(within(detalhe).getByText(/Só a sobra de dezembro/)).toBeInTheDocument();
  });

  it('adicionar cota vem com "Acumula para o mês seguinte" marcada e manda acumula: true; desmarcada, manda false', async () => {
    const f = api({ 'POST /api/unidades/u-1sb/cotas': { status: 201, corpo: cota({ id: 'c3' }) } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar cota' }));
    const dialogo = await screen.findByRole('dialog');
    const caixa = within(dialogo).getByRole('checkbox', { name: 'Acumula para o mês seguinte' });
    expect(caixa).toBeChecked();
    expect(within(dialogo).getByText('O que faltar escalar neste mês entra no mês seguinte.')).toBeInTheDocument();
    fireEvent.change(await within(dialogo).findByLabelText('Serviço'), { target: { value: 'sv-pe' } });
    await userEvent.type(within(dialogo).getByLabelText('Quantidade'), '8');
    await userEvent.click(caixa);
    expect(caixa).not.toBeChecked();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/cotas')).toMatchObject({ servicoId: 'sv-pe', quantidade: 8, acumula: false }));
  });

  it('editar uma cota com a opção desligada abre a caixa desmarcada, e religar manda acumula: true', async () => {
    const f = api({ 'PATCH /api/cotas/c1': { status: 200, corpo: cota({}) } }, [cota({ acumula: false })]);
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Editar cota de JES' }));
    const dialogo = await screen.findByRole('dialog');
    const caixa = within(dialogo).getByRole('checkbox', { name: 'Acumula para o mês seguinte' });
    expect(caixa).not.toBeChecked();
    await userEvent.click(caixa);
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/cotas/c1')).toEqual({ servicoId: 'sv-jes', quantidade: 30, prioridade: 1, acumula: true }));
  });

  it('adicionar cota envia o mês, o serviço, a quantidade e a prioridade (sem origem)', async () => {
    const f = api({ 'POST /api/unidades/u-1sb/cotas': { status: 201, corpo: cota({ id: 'c3' }) } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar cota' }));
    const dialogo = await screen.findByRole('dialog');
    fireEvent.change(await within(dialogo).findByLabelText('Serviço'), { target: { value: 'sv-pe' } });
    await userEvent.type(within(dialogo).getByLabelText('Quantidade'), '8');
    expect(within(dialogo).getByLabelText('Prioridade')).toHaveValue(3); // a seguinte às que já existem
    expect(within(dialogo).queryByLabelText('Conta para a meta de ativação')).toBeNull();
    expect(within(dialogo).queryByText('Origem')).toBeNull();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Salvar' }));
    await waitFor(() =>
      expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/cotas')).toEqual({ mes, servicoId: 'sv-pe', quantidade: 8, prioridade: 3, acumula: true }),
    );
  });

  it('o serviço da cota só pode ser PJES ou diária, e ativo', async () => {
    api();
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar cota' }));
    const opcoes = (await within(await screen.findByRole('dialog')).findAllByRole('option')).map((o) => o.textContent);
    expect(opcoes).toEqual(['JES', 'PE Seguro']);
  });

  it('a mensagem da API aparece no diálogo', async () => {
    api({ 'POST /api/unidades/u-1sb/cotas': { status: 409, corpo: { erro: `Já existe uma cota de JES em ${mesPorExtenso(mes)}.` } } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar cota' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(within(dialogo).getByLabelText('Quantidade'), '8');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent(`Já existe uma cota de JES em ${mesPorExtenso(mes)}.`);
  });

  it('a mensagem do campo que a API recusou aparece no diálogo', async () => {
    api({ 'POST /api/unidades/u-1sb/cotas': { status: 400, corpo: { erro: 'Confira os campos destacados.', campos: { servicoId: 'Use um serviço cadastrado nesta seção.' } } } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar cota' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(within(dialogo).getByLabelText('Quantidade'), '8');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Confira os campos destacados. Use um serviço cadastrado nesta seção.');
  });

  it('editar a cota envia só o que a tela mostra', async () => {
    const f = api({ 'PATCH /api/cotas/c1': { status: 200, corpo: cota({ quantidade: 40 }) } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Editar cota de JES' }));
    const dialogo = await screen.findByRole('dialog');
    const qtd = within(dialogo).getByLabelText('Quantidade');
    expect(qtd).toHaveValue(30);
    await userEvent.clear(qtd);
    await userEvent.type(qtd, '40');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Salvar' }));
    await waitFor(() =>
      expect(corpoEnviado(f, 'PATCH /api/cotas/c1')).toEqual({ servicoId: 'sv-jes', quantidade: 40, prioridade: 1, acumula: true }),
    );
  });

  it('remover pergunta antes e apaga a cota', async () => {
    const f = api({ 'DELETE /api/cotas/c1': { status: 204 } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Remover cota de JES' }));
    expect(await screen.findByRole('dialog', { name: 'Remover a cota?' })).toHaveTextContent(`Cota de JES de ${mesPorExtenso(mes)}.`);
    await responderConfirmacao('Remover');
    await waitFor(() => expect(f.mock.calls.some(([e, i]) => String(e).includes('/api/cotas/c1') && i?.method === 'DELETE')).toBe(true));
  });

  it('desistir da pergunta não apaga', async () => {
    const f = api();
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Remover cota de JES' }));
    await responderConfirmacao('Cancelar');
    expect(f.mock.calls.some(([, i]) => i?.method === 'DELETE')).toBe(false);
  });

  it('trocar o mês busca as cotas do mês escolhido', async () => {
    const f = api();
    abrir('/cotas');
    const campo = await screen.findByLabelText('Mês');
    expect(campo).toHaveValue(mes);
    const outro = somarMeses(mes, 2);
    fireEvent.change(campo, { target: { value: outro } });
    await waitFor(() => expect(f.mock.calls.some(([e]) => String(e).includes(`mes=${outro}`))).toBe(true));
  });

  it('"Mês anterior" e "Próximo mês" trocam o mês e buscam as cotas dele', async () => {
    const f = api();
    abrir('/cotas');
    await screen.findByLabelText('Mês');
    await userEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
    await waitFor(() => expect(f.mock.calls.some(([e]) => String(e).includes(`mes=${anterior}`))).toBe(true));
    expect(screen.getByLabelText('Mês')).toHaveValue(anterior);
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    await waitFor(() => expect(screen.getByLabelText('Mês')).toHaveValue(mes));
  });

  it('em navegador que mostra o campo como texto, digitar um mês pela metade não volta ao mês de antes', async () => {
    api();
    abrir('/cotas');
    const campo = await screen.findByLabelText('Mês');
    // como o Firefox de computador, que não tem o campo de mês e o mostra como texto (o React reaplica type="month" a cada renderização: trava a propriedade)
    campo.setAttribute('type', 'text');
    Object.defineProperty(campo, 'type', { get: () => 'text', set: () => {}, configurable: true });
    fireEvent.change(campo, { target: { value: `${anterior.slice(0, 4)}-0` } });
    expect(campo).toHaveValue(`${anterior.slice(0, 4)}-0`);
    fireEvent.change(campo, { target: { value: anterior } });
    await waitFor(() => expect(campo).toHaveValue(anterior));
  });

  it('a tela traz o botão de importar da planilha', async () => {
    api();
    abrir('/cotas');
    expect(await screen.findByRole('button', { name: 'Importar' })).toBeInTheDocument();
  });
});

// 6.297: a lista e o detalhe lado a lado; o endereço guarda o mês e a cota (?mes=aaaa-mm&cota=<servicoId>)
describe('a lista e o detalhe da cota (6.297)', () => {
  const buscaDe = (router: ReturnType<typeof abrir>) => router.state.location.search as { mes?: string; cota?: string };

  it('sem cota no endereço, a primeira da lista abre no detalhe, e ela é a marcada com aria-current', async () => {
    api();
    abrir('/cotas');
    expect(await screen.findByRole('region', { name: 'A cota de JES' })).toBeInTheDocument();
    expect(await itemDe('JES')).toHaveAttribute('aria-current', 'true');
    expect(await itemDe('PE Seguro')).not.toHaveAttribute('aria-current');
  });

  it('escolher uma cota na lista muda o endereço para cota=<servicoId> e abre o detalhe dela', async () => {
    api();
    const router = abrir('/cotas');
    await userEvent.click(await itemDe('PE Seguro'));
    expect(await screen.findByRole('region', { name: 'A cota de PE Seguro' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'A cota de JES' })).toBeNull();
    expect(buscaDe(router).cota).toBe('sv-pe');
    expect(await itemDe('PE Seguro')).toHaveAttribute('aria-current', 'true');
    expect(await itemDe('JES')).not.toHaveAttribute('aria-current');
  });

  it('abrir o endereço com a cota abre aquela cota', async () => {
    api();
    abrir('/cotas?cota=sv-pe');
    expect(await screen.findByRole('region', { name: 'A cota de PE Seguro' })).toBeInTheDocument();
  });

  it('o endereço com uma cota que não existe no mês abre a primeira da lista, e nada quebra', async () => {
    api();
    abrir('/cotas?cota=sv-que-nao-existe');
    expect(await screen.findByRole('region', { name: 'A cota de JES' })).toBeInTheDocument();
    expect(await itemDe('JES')).toHaveAttribute('aria-current', 'true');
  });

  it('o detalhe tem o título, a prioridade, os números da cota e os botões de editar e remover', async () => {
    api({}, [cota({ quantidade: 40, distribuidas: 34, sobra: { quantidade: 6, mes: '2026-11' }, disponivel: 46, acumula: false })]);
    abrir('/cotas');
    const detalhe = await screen.findByRole('region', { name: 'A cota de JES' });
    expect(within(detalhe).getByRole('heading', { name: 'JES' })).toBeInTheDocument();
    expect(within(detalhe).getByText('prioridade 1')).toBeInTheDocument();
    expect(within(detalhe).getByRole('img', { name: '34 de 46 escalados, 40 do mês + 6 de novembro, só o total, qualquer dia' })).toBeInTheDocument();
    expect(within(detalhe).getByText('Do mês').nextElementSibling).toHaveTextContent('40');
    expect(within(detalhe).getByText('Sobra de novembro').nextElementSibling).toHaveTextContent('6');
    expect(within(detalhe).getByText('Escalados').nextElementSibling).toHaveTextContent('34 de 46');
    expect(within(detalhe).getByText('Para o mês seguinte').nextElementSibling).toHaveTextContent('não acumula');
    expect(within(detalhe).getByRole('button', { name: 'Editar cota de JES' })).toBeInTheDocument();
    expect(within(detalhe).getByRole('button', { name: 'Remover cota de JES' })).toBeInTheDocument();
  });

  it('trocar o mês grava o mês no endereço e mantém a mesma cota quando ela existe no outro mês', async () => {
    api();
    const router = abrir('/cotas?cota=sv-pe');
    await screen.findByRole('region', { name: 'A cota de PE Seguro' });
    await userEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
    await waitFor(() => expect(buscaDe(router).mes).toBe(anterior));
    expect(buscaDe(router).cota).toBe('sv-pe');
    expect(await screen.findByRole('region', { name: 'A cota de PE Seguro' })).toBeInTheDocument();
  });

  it('quem só consulta vê a lista e o detalhe, sem editar nem remover', async () => {
    const eu = { ...EU_EXEMPLO, papeis: [], unidades: [], unidadesSoConsulta: EU_EXEMPLO.unidades };
    api({ '/api/eu': { status: 200, corpo: eu } });
    abrir('/cotas');
    const detalhe = await screen.findByRole('region', { name: 'A cota de JES' });
    expect(within(detalhe).queryByRole('button', { name: /^(Editar|Remover) cota de/ })).toBeNull();
    expect(await itemDe('PE Seguro')).toBeInTheDocument();
  });
});

describe('os dias da cota (6.72)', () => {
  const COM_DIAS: Cota[] = [cota({ dias: [{ data: `${mes}-05`, minimo: 3, maximo: 6 }] }), COTAS[1]!];

  it('a régua diz se vale só o total ou quantos dias têm meta', async () => {
    api({}, COM_DIAS);
    abrir('/cotas');
    expect(within(await itemDe('JES')).getByText('metas 3 em 1 dia')).toBeInTheDocument();
    expect(within(await itemDe('PE Seguro')).getByText('só o total, qualquer dia')).toBeInTheDocument();
  });
});

// 6.81: "Dias da cota" é um calendário pequeno e flutuante do mês. Abril de 2027 fixo: o dia 3 é sábado, o 5 é segunda e o 21 (Tiradentes) é feriado da unidade.
describe('os dias da cota em calendário (6.81)', () => {
  const ABR = '2027-04';
  const FERIADOS = [{ id: 'f1', data: `${ABR}-21`, descricao: 'Tiradentes', fixo: true, unidadeSigla: '1ª SB' }];
  const JES = (dias: DiaDaCota[] = [], extra: Partial<Cota> = {}) => cota({ mes: ABR, quantidade: 10, dias, ...extra });
  const dia = (calendario: HTMLElement, n: number) => within(calendario).getByRole('button', { name: new RegExp(`^Dia ${n},`) });
  async function abrirCalendario(dias: DiaDaCota[] = [], extra: Parameters<typeof simularApi>[0] = {}, daCota: Partial<Cota> = {}) {
    const f = api({ 'GET /api/unidades/u-1sb/feriados': { status: 200, corpo: FERIADOS }, ...extra }, [JES(dias, daCota), COTAS[1]!]);
    const router = abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Dias da cota de JES' }));
    const calendario = await screen.findByRole('dialog', { name: 'Dias da cota de JES' });
    // os feriados chegam depois de abrir
    await waitFor(() => expect(dia(calendario, 21)).toHaveAttribute('aria-label', expect.stringContaining('feriado: Tiradentes')));
    return { f, calendario, router };
  }
  const fechar = () => userEvent.keyboard('{Escape}');

  it('o calendário mostra o mês com fim de semana e feriado marcados, e o número da meta no dia', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 3, maximo: null }]);
    expect(within(calendario).getAllByRole('button', { name: /^Dia \d+,/ })).toHaveLength(30);
    expect(dia(calendario, 3)).toHaveAccessibleName(/sábado/);
    expect(dia(calendario, 3)).toHaveClass('bg-passa');
    expect(dia(calendario, 4)).toHaveClass('bg-passa');
    expect(dia(calendario, 5)).not.toHaveClass('bg-passa');
    expect(dia(calendario, 21)).toHaveClass('bg-alerta-fundo');
    expect(dia(calendario, 7)).toHaveAccessibleName(/meta 3/);
    expect(dia(calendario, 7)).toHaveTextContent('3');
    expect(dia(calendario, 8)).not.toHaveAccessibleName(/meta/);
    // a semana começa na segunda
    expect(within(calendario).getAllByText(/^(seg|ter|qua|qui|sex|sáb|dom)$/).map((e) => e.textContent)).toEqual(['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']);
  });

  it('clicar no dia abre "− n +" ali mesmo; "+" põe a meta; "−" até zero tira a meta e o máximo', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 2, maximo: 4 }]);
    expect(within(calendario).queryByRole('group', { name: /^Meta do dia/ })).toBeNull();
    await userEvent.click(dia(calendario, 8));
    const controle = within(calendario).getByRole('group', { name: 'Meta do dia 8' });
    expect(controle).toHaveTextContent('0');
    expect(within(calendario).getByLabelText('Máximo do dia 8')).toBeDisabled();
    await userEvent.click(within(controle).getByRole('button', { name: 'Aumentar meta do dia 8' }));
    await userEvent.click(within(controle).getByRole('button', { name: 'Aumentar meta do dia 8' }));
    expect(controle).toHaveTextContent('2');
    expect(dia(calendario, 8)).toHaveAccessibleName(/meta 2/);
    const maximo = within(calendario).getByLabelText('Máximo do dia 8');
    expect(maximo).toBeEnabled();
    fireEvent.change(maximo, { target: { value: '5' } });
    expect(maximo).toHaveValue(5);
    // o dia que já tinha meta e máximo mostra os dois
    await userEvent.click(dia(calendario, 7));
    expect(within(calendario).getByLabelText('Máximo do dia 7')).toHaveValue(4);
    // até zero tira a meta e o máximo
    const do7 = within(calendario).getByRole('group', { name: 'Meta do dia 7' });
    await userEvent.click(within(do7).getByRole('button', { name: 'Diminuir meta do dia 7' }));
    await userEvent.click(within(do7).getByRole('button', { name: 'Diminuir meta do dia 7' }));
    expect(dia(calendario, 7)).not.toHaveAccessibleName(/meta/);
    expect(within(calendario).getByLabelText('Máximo do dia 7')).toBeDisabled();
    expect(within(calendario).getByLabelText('Máximo do dia 7')).toHaveValue(null);
  });

  it('"Metas: 3 de 10" acompanha as mudanças, e o "+" desliga quando a soma chega à cota, com a dica (6.207)', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 3, maximo: null }]);
    expect(within(calendario).getByText('Metas: 3 de 10')).not.toHaveClass('text-pendencia');
    await userEvent.click(dia(calendario, 8));
    const mais = within(calendario).getByRole('button', { name: 'Aumentar meta do dia 8' });
    await userEvent.click(mais);
    expect(within(calendario).getByText('Metas: 4 de 10')).toBeInTheDocument();
    expect(within(calendario).queryByText('A soma das metas chegou à cota do mês.')).toBeNull();
    for (let i = 0; i < 6; i++) await userEvent.click(mais);
    expect(within(calendario).getByText('Metas: 10 de 10')).not.toHaveClass('text-pendencia');
    expect(mais).toBeDisabled();
    expect(within(calendario).getByText('A soma das metas chegou à cota do mês.')).toBeInTheDocument();
    // o "−" continua, e devolve o "+"; o máximo do dia sobe junto com a meta
    fireEvent.change(within(calendario).getByLabelText('Máximo do dia 8'), { target: { value: '7' } });
    await userEvent.click(within(calendario).getByRole('button', { name: 'Diminuir meta do dia 8' }));
    expect(mais).toBeEnabled();
    await userEvent.click(mais);
    expect(within(calendario).getByLabelText('Máximo do dia 8')).toHaveValue(7);
  });

  // 6.259 (item 208): as metas cabem na cota disponível, a recebida mais a sobra do mês anterior
  it('com sobra, "Metas: 8 de 10" vai até o disponível, com a separação "(6 do mês + 4 de março)", e o "+" só para nos 10', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 8, maximo: null }], {}, { quantidade: 6, sobra: { quantidade: 4, mes: '2027-03' }, disponivel: 10 });
    expect(within(calendario).getByText('Metas: 8 de 10 (6 do mês + 4 de março)')).not.toHaveClass('text-pendencia');
    await userEvent.click(dia(calendario, 8));
    const mais = within(calendario).getByRole('button', { name: 'Aumentar meta do dia 8' });
    await userEvent.click(mais);
    await userEvent.click(mais);
    expect(within(calendario).getByText('Metas: 10 de 10 (6 do mês + 4 de março)')).not.toHaveClass('text-pendencia');
    expect(mais).toBeDisabled();
    expect(within(calendario).getByText('A soma das metas chegou à cota do mês.')).toBeInTheDocument();
  });

  it('a sobra que encolheu depois: metas de 11 com disponível 10 ficam âmbar, com o "+" desligado', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 11, maximo: null }], {}, { quantidade: 8, sobra: { quantidade: 2, mes: '2027-03' }, disponivel: 10 });
    expect(within(calendario).getByText('Metas: 11 de 10 (8 do mês + 2 de março)')).toHaveClass('text-pendencia');
    await userEvent.click(dia(calendario, 7));
    expect(within(calendario).getByRole('button', { name: 'Aumentar meta do dia 7' })).toBeDisabled();
  });

  it('a soma que já passou da cota fica âmbar, com o "+" desligado e o "−" livre', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 11, maximo: null }]);
    expect(within(calendario).getByText('Metas: 11 de 10')).toHaveClass('text-pendencia');
    await userEvent.click(dia(calendario, 7));
    expect(within(calendario).getByRole('button', { name: 'Aumentar meta do dia 7' })).toBeDisabled();
    expect(within(calendario).getByRole('button', { name: 'Diminuir meta do dia 7' })).toBeEnabled();
  });

  it('Copiar do mês anterior traz os dias que existem no mês, ignora os que não existem e diz quantos', async () => {
    const f = api(
      { 'GET /api/unidades/u-1sb/feriados': { status: 200, corpo: FERIADOS } },
      [JES([{ data: `${ABR}-07`, minimo: 1, maximo: null }]), COTAS[1]!],
    );
    // o mês anterior (março) tem o dia 10, o 31 (abril só tem 30 dias) e o 7, que o calendário já tem
    const marco: Cota[] = [cota({ id: 'c-marco', mes: '2027-03', dias: [{ data: '2027-03-07', minimo: 5, maximo: null }, { data: '2027-03-10', minimo: 2, maximo: 3 }, { data: '2027-03-31', minimo: 1, maximo: null }] })];
    const resposta = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      return url.includes('/cotas?mes=2027-03') ? new Response(JSON.stringify(marco), { status: 200, headers: { 'Content-Type': 'application/json' } }) : resposta(entrada, init);
    });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Dias da cota de JES' }));
    const calendario = await screen.findByRole('dialog', { name: 'Dias da cota de JES' });
    await userEvent.click(within(calendario).getByRole('button', { name: 'Copiar do mês anterior' }));
    expect(await within(calendario).findByRole('status')).toHaveTextContent('1 dia copiado de março de 2027. 1 ficou de fora: o dia não existe em abril de 2027.');
    expect(dia(calendario, 10)).toHaveAccessibleName(/meta 2/);
    // o dia que já tinha meta não é trocado
    expect(dia(calendario, 7)).toHaveAccessibleName(/meta 1/);
    expect(within(calendario).getByText('Metas: 3 de 10')).toBeInTheDocument();
  });

  // 6.220: o Esc do menu do celular fecha só a camada de cima: com uma janela aberta por cima, o Esc a fecha e o menu fica como estava
  it('Esc com uma janela aberta por cima fecha a janela, e não o menu do celular', async () => {
    api();
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir menu' }));
    const menu = () => screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(menu().className).not.toContain('-translate-x-full');
    await userEvent.click(await screen.findByRole('button', { name: 'Adicionar cota' }));
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(menu().className).not.toContain('-translate-x-full');
    // e, sem janela, o Esc volta a fechar o menu
    await userEvent.keyboard('{Escape}');
    expect(menu().className).toContain('-translate-x-full');
  });

  // 6.218: a cota do mês anterior se acha pela chave (o JES de cima e o próprio são o mesmo serviço para a cota, 6.211), e não só pelo id do serviço
  const copiarComMesAnterior = async (esta: Cota, doMes: Cota[]) => {
    const f = api({ 'GET /api/unidades/u-1sb/feriados': { status: 200, corpo: FERIADOS } }, [esta, COTAS[1]!]);
    const resposta = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      return url.includes('/cotas?mes=2027-03') ? new Response(JSON.stringify(doMes), { status: 200, headers: { 'Content-Type': 'application/json' } }) : resposta(entrada, init);
    });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: 'Dias da cota de JES' }));
    const calendario = await screen.findByRole('dialog', { name: 'Dias da cota de JES' });
    await userEvent.click(within(calendario).getByRole('button', { name: 'Copiar do mês anterior' }));
    return { f, calendario };
  };
  const DIAS_DE_MARCO: DiaDaCota[] = [{ data: '2027-03-10', minimo: 2, maximo: null }];

  it('Copiar do mês anterior acha a cota que estava no JES de cima (a deste mês é do JES próprio)', async () => {
    const esta = { ...JES([]), servicoId: 'sv-jes', equivalentes: ['sv-jes', 'sv-jes-de-cima'] };
    const doMesAnterior = cota({ id: 'c-marco', mes: '2027-03', servicoId: 'sv-jes-de-cima', equivalentes: ['sv-jes-de-cima', 'sv-jes'], dias: DIAS_DE_MARCO });
    const { calendario } = await copiarComMesAnterior(esta, [doMesAnterior]);
    expect(await within(calendario).findByRole('status')).toHaveTextContent('1 dia copiado de março de 2027.');
    expect(dia(calendario, 10)).toHaveAccessibleName(/meta 2/);
  });

  it('e ao contrário: a deste mês é do JES de cima e a do mês anterior estava no JES próprio', async () => {
    const esta = { ...JES([]), servicoId: 'sv-jes-de-cima', equivalentes: ['sv-jes-de-cima', 'sv-jes'] };
    const doMesAnterior = cota({ id: 'c-marco', mes: '2027-03', servicoId: 'sv-jes', equivalentes: ['sv-jes', 'sv-jes-de-cima'], dias: DIAS_DE_MARCO });
    const { calendario } = await copiarComMesAnterior(esta, [doMesAnterior]);
    expect(await within(calendario).findByRole('status')).toHaveTextContent('1 dia copiado de março de 2027.');
  });

  it('com duas cotas na mesma chave no mês anterior (dado de antes da 6.211), a do próprio serviço vence a equivalente', async () => {
    const esta = { ...JES([]), servicoId: 'sv-jes', equivalentes: ['sv-jes', 'sv-jes-de-cima'] };
    const deCima = cota({ id: 'c-cima', mes: '2027-03', servicoId: 'sv-jes-de-cima', equivalentes: ['sv-jes-de-cima', 'sv-jes'], prioridade: 1, dias: [] });
    const propria = cota({ id: 'c-propria', mes: '2027-03', servicoId: 'sv-jes', equivalentes: ['sv-jes', 'sv-jes-de-cima'], prioridade: 2, dias: DIAS_DE_MARCO });
    const { calendario } = await copiarComMesAnterior(esta, [deCima, propria]);
    expect(await within(calendario).findByRole('status')).toHaveTextContent('1 dia copiado de março de 2027.');
  });

  it('o serviço que não é equivalente (outro serviço, ou um JES de fora da cadeia) não entra: nenhum dia para copiar', async () => {
    const esta = { ...JES([]), equivalentes: ['sv-jes'] };
    const deOutro = cota({ id: 'c-marco', mes: '2027-03', servicoId: 'sv-jes-da-1sb', equivalentes: ['sv-jes-da-1sb'], dias: DIAS_DE_MARCO });
    const { calendario } = await copiarComMesAnterior(esta, [deOutro]);
    expect(await within(calendario).findByRole('status')).toHaveTextContent('Nenhum dia para copiar');
  });

  it('Copiar do mês anterior sem cota nem dias no mês anterior diz isso', async () => {
    const { calendario } = await abrirCalendario();
    await userEvent.click(within(calendario).getByRole('button', { name: 'Copiar do mês anterior' }));
    expect(await within(calendario).findByRole('status')).toHaveTextContent('Nenhum dia para copiar');
  });

  const aberto = () => screen.queryByRole('dialog', { name: 'Dias da cota de JES' });
  const porMeta = async (calendario: HTMLElement, n: number) => {
    await userEvent.click(dia(calendario, n));
    await userEvent.click(within(calendario).getByRole('button', { name: `Aumentar meta do dia ${n}` }));
  };
  const salvar = (calendario: HTMLElement) => within(calendario).getByRole('button', { name: 'Salvar' });

  it('mexer nas metas não grava; "Salvar" grava, avisa e fecha (6.207)', async () => {
    const { f, calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 2, maximo: null }], { 'PUT /api/cotas/c1/dias': { status: 200, corpo: JES() } });
    expect(salvar(calendario)).toBeDisabled();
    await porMeta(calendario, 2);
    expect(chamadasA(f, 'PUT /api/cotas/c1/dias')).toBe(0);
    await userEvent.click(salvar(calendario));
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/cotas/c1/dias')).toEqual({ dias: [{ data: `${ABR}-02`, minimo: 1, maximo: null }, { data: `${ABR}-07`, minimo: 2, maximo: null }] }));
    expect(await screen.findByText('Dias da cota de JES salvos.')).toBeInTheDocument();
    await waitFor(() => expect(aberto()).toBeNull());
  });

  it('"Cancelar" desfaz e fecha, sem gravar; reabrir mostra os dias como estavam', async () => {
    const { f, calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 2, maximo: null }]);
    await porMeta(calendario, 2);
    await userEvent.click(within(calendario).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(aberto()).toBeNull());
    expect(chamadasA(f, 'PUT /api/cotas/c1/dias')).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Dias da cota de JES' }));
    expect(dia(await screen.findByRole('dialog', { name: 'Dias da cota de JES' }), 2)).not.toHaveAccessibleName(/meta/);
  });

  it('fechar sem mudar fecha direto; com mudança pergunta se descarta (Esc e clique fora)', async () => {
    const { f, calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 2, maximo: null }]);
    await fechar();
    await waitFor(() => expect(aberto()).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: 'Dias da cota de JES' }));
    const outra = await screen.findByRole('dialog', { name: 'Dias da cota de JES' });
    await porMeta(outra, 2);
    // o Esc pergunta; "Continuar editando" volta ao que estava
    await fechar();
    expect(await within(outra).findByText('Descartar as mudanças dos dias?')).toBeInTheDocument();
    await userEvent.click(within(outra).getByRole('button', { name: 'Continuar editando' }));
    expect(within(outra).queryByText('Descartar as mudanças dos dias?')).toBeNull();
    expect(dia(outra, 2)).toHaveAccessibleName(/meta 1/);
    // o clique fora também pergunta; "Descartar" fecha sem gravar
    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);
    await userEvent.click(await within(outra).findByRole('button', { name: 'Descartar' }));
    await waitFor(() => expect(aberto()).toBeNull());
    expect(chamadasA(f, 'PUT /api/cotas/c1/dias')).toBe(0);
    void calendario;
  });

  it('o clique fora não chega à página: a seta do mês e o resto não respondem, e o rascunho não se perde', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 2, maximo: null }]);
    await porMeta(calendario, 2);
    expect(document.body.style.pointerEvents).toBe('none');
    await expect(userEvent.click(screen.getByRole('button', { name: 'Próximo mês', hidden: true }))).rejects.toThrow(/pointer-events/);
    expect(dia(calendario, 2)).toHaveAccessibleName(/meta 1/);
  });

  it('erro ao gravar deixa o calendário aberto com a frase do servidor, com o que foi digitado; "Cancelar" sai sem gravar mais', async () => {
    const { f, calendario } = await abrirCalendario([], { 'PUT /api/cotas/c1/dias': { status: 400, corpo: { erro: 'O máximo não pode ser menor que a meta.' } } });
    await porMeta(calendario, 9);
    await userEvent.click(salvar(calendario));
    expect(await within(calendario).findByRole('alert')).toHaveTextContent('O máximo não pode ser menor que a meta.');
    expect(aberto()).toBeInTheDocument();
    expect(dia(calendario, 9)).toHaveAccessibleName(/meta 1/);
    expect(screen.queryByText('Dias da cota de JES salvos.')).toBeNull();
    await userEvent.click(within(calendario).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(aberto()).toBeNull());
    expect(chamadasA(f, 'PUT /api/cotas/c1/dias')).toBe(1);
  });

  it('o máximo que fica abaixo da meta volta a ser a meta ao sair do campo', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 3, maximo: null }]);
    await userEvent.click(dia(calendario, 7));
    const maximo = within(calendario).getByLabelText('Máximo do dia 7');
    fireEvent.change(maximo, { target: { value: '1' } });
    expect(maximo).toHaveValue(1);
    fireEvent.blur(maximo);
    expect(maximo).toHaveValue(3);
  });

  it('a lista da tela que muda com o calendário aberto (outro escalante) não é desfeita ao fechar sem mexer', async () => {
    const { f, calendario, router } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 2, maximo: null }], { 'PUT /api/cotas/c1/dias': { status: 200, corpo: JES() } });
    // com o calendário aberto, a lista da tela chega com um dia a mais (alguém gravou)
    const resposta = f.getMockImplementation()!;
    const chamadasAntes = chamadasA(f, 'GET /api/unidades/u-1sb/cotas');
    f.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      return new URL(url, 'http://localhost').pathname === '/api/unidades/u-1sb/cotas'
        ? new Response(JSON.stringify([JES([{ data: `${ABR}-07`, minimo: 2, maximo: null }, { data: `${ABR}-10`, minimo: 1, maximo: null }]), COTAS[1]!]), { status: 200, headers: { 'Content-Type': 'application/json' } })
        : resposta(entrada, init);
    });
    // a nova leitura vem por uma invalidação (6.213: voltar à aba não busca mais; uma gravação de outra tela invalida)
    await router.options.context.queryClient.invalidateQueries({ queryKey: ['cotas'] });
    await waitFor(() => expect(chamadasA(f, 'GET /api/unidades/u-1sb/cotas')).toBeGreaterThan(chamadasAntes));
    await fechar();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Dias da cota de JES' })).toBeNull());
    expect(chamadasA(f, 'PUT /api/cotas/c1/dias')).toBe(0);
  });
});

describe('restantesPorServico', () => {
  const jes = (c: Partial<Cota>) => cota({ servicoId: 'sv-jes', servico: 'JES', ...c });

  it('junta no mesmo serviço o que vier de mais de uma cota (desde a 6.72 há uma só por serviço)', () => {
    const r = restantesPorServico([jes({ id: 'a', quantidade: 30, distribuidas: 5 }), jes({ id: 'b', quantidade: 10, distribuidas: 0 })]);
    expect(r).toEqual([{ servicoId: 'sv-jes', servico: 'JES', cor: '#6E56A8', quantidade: 40, usadas: 5 }]);
  });

  it('6.200: o que o mês seguinte usou entra nas usadas', () => {
    expect(restantesPorServico([jes({ id: 'a', quantidade: 166, distribuidas: 165, usadaPeloSeguinte: 1 })])[0]).toMatchObject({ quantidade: 166, usadas: 166 });
  });

  it('mantém os serviços na ordem das cotas e filtra pelos serviços pedidos', () => {
    const todas = [jes({ id: 'a' }), cota({ id: 'b', servicoId: 'sv-pe', servico: 'PE Seguro', quantidade: 10, distribuidas: 3 })];
    expect(restantesPorServico(todas).map((r) => r.servico)).toEqual(['JES', 'PE Seguro']);
    expect(restantesPorServico(todas, ['sv-pe']).map((r) => r.servico)).toEqual(['PE Seguro']);
    expect(restantesPorServico(todas, [])).toEqual([]);
  });
});

// 6.202 (item 202): a unidade de cima vê, abaixo das dela, as cotas de cada unidade de baixo, só para ver
describe('as cotas das unidades de baixo (6.202)', () => {
  const ABAIXO = [
    { unidadeId: 'u-a', sigla: '1º PEL', cotas: [cota({ id: 'a1', servicoId: 'sv-jes', quantidade: 12, distribuidas: 5 })] },
    { unidadeId: 'u-b', sigla: '2º PEL', cotas: [cota({ id: 'b1', servicoId: 'sv-pe', servico: 'PE Seguro', quantidade: 8, distribuidas: 8 })] },
  ];
  const com = () => api({ 'GET /api/unidades/u-1sb/cotas/abaixo': { status: 200, corpo: ABAIXO } });

  it('um bloco por unidade, com a sigla, o que se faz para alterar e sem botões de alterar', async () => {
    com();
    abrir('/cotas');
    const primeiro = await screen.findByRole('region', { name: '1º PEL' });
    expect(within(primeiro).getByText('Para alterar, entre na 1º PEL.')).toBeInTheDocument();
    expect(primeiro).toHaveTextContent('5 de 12 escalados');
    expect(within(primeiro).queryByRole('button')).toBeNull();
    expect(screen.getByRole('region', { name: '2º PEL' })).toHaveTextContent('8 de 8 escalados');
    // as da própria unidade seguem com os botões
    expect(screen.getAllByRole('button', { name: /^Editar cota de/ }).length).toBeGreaterThan(0);
  });

  it('na unidade só de consulta, as de baixo não são pedidas nem dão erro', async () => {
    const eu = { ...EU_EXEMPLO, papeis: [], unidades: [], unidadesSoConsulta: EU_EXEMPLO.unidades };
    const f = api({ '/api/eu': { status: 200, corpo: eu }, 'GET /api/unidades/u-1sb/cotas/abaixo': { status: 403, corpo: { erro: 'Você não tem nível de acesso nesta unidade.' } } });
    abrir('/cotas');
    await itemDe('JES');
    expect(chamadasA(f, 'GET /api/unidades/u-1sb/cotas/abaixo')).toBe(0);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Adicionar cota' })).toBeNull();
  });

  it('a unidade sem unidades abaixo mostra a tela como hoje', async () => {
    api();
    abrir('/cotas');
    await itemDe('JES');
    expect(screen.queryByRole('region', { name: /PEL/ })).toBeNull();
    expect(screen.queryByText(/Para alterar, entre na/)).toBeNull();
  });
});

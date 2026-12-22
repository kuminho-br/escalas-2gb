import { mesPorExtenso, nomeDoMes, somarMeses, type Cota, type Servico } from 'contratos';
import { corLegivel } from '@/lib/cores';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { restantesPorServico } from '@/lib/cotas';
import { mesAtual } from '@/lib/meses';
import { ASSUNTOS_DA_CONFIGURACAO } from 'contratos';
import type { EuDaApi } from '@/api/eu';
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

  it('"Copiar cotas de <mês anterior>" envia de e para e mostra quantas entraram', async () => {
    const f = api({ 'POST /api/unidades/u-1sb/cotas/copiar': { status: 200, corpo: { copiados: 2, puladas: 0 } } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: `Copiar cotas de ${nomeDoMes(anterior)}` }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/cotas/copiar')).toEqual({ de: anterior, para: mes }));
    expect(await screen.findByText(`2 cotas copiadas de ${mesPorExtenso(anterior)}.`)).toBeInTheDocument();
  });

  // 6.297: os dois "copiar" têm nome próprio: o do alto leva as cotas inteiras, o do calendário leva os dias de uma cota
  it('o topo tem "Copiar cotas de <mês anterior>", e o calendário da cota tem "Copiar dias de <mês anterior>", por extenso e em minúsculas', async () => {
    api();
    abrir('/cotas');
    expect(await screen.findByRole('button', { name: `Copiar cotas de ${nomeDoMes(anterior)}` })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copiar do mês anterior' })).toBeNull();
    const calendario = await screen.findByRole('region', { name: 'Dias da cota de JES' });
    expect(within(calendario).getByRole('button', { name: `Copiar dias de ${nomeDoMes(anterior)}` })).toBeInTheDocument();
  });

  it('quem só consulta não vê nenhum dos dois "copiar"', async () => {
    const eu = { ...EU_EXEMPLO, papeis: [], unidades: [], unidadesSoConsulta: EU_EXEMPLO.unidades };
    api({ '/api/eu': { status: 200, corpo: eu } });
    abrir('/cotas');
    await itemDe('JES');
    expect(screen.queryByRole('button', { name: /^Copiar (cotas|dias) de/ })).toBeNull();
  });

  it('dois cliques seguidos em "Copiar cotas de <mês anterior>" mandam um pedido só; o botão fica desabilitado enquanto copia', async () => {
    const { espera, soltar } = trava();
    const f = api({ 'POST /api/unidades/u-1sb/cotas/copiar': { status: 200, corpo: { copiados: 1, puladas: 0 }, espera } });
    abrir('/cotas');
    const botao = await screen.findByRole('button', { name: `Copiar cotas de ${nomeDoMes(anterior)}` });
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
    await userEvent.click(await screen.findByRole('button', { name: `Copiar cotas de ${nomeDoMes(anterior)}` }));
    expect(await screen.findByText(`Nenhuma cota nova: ${mesPorExtenso(anterior)} não tem cotas, ou elas já estão em ${mesPorExtenso(mes)}.`)).toBeInTheDocument();
  });

  it('copiar com cota de serviço desativado diz quantas ficaram de fora', async () => {
    api({ 'POST /api/unidades/u-1sb/cotas/copiar': { status: 200, corpo: { copiados: 1, puladas: 1 } } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: `Copiar cotas de ${nomeDoMes(anterior)}` }));
    expect(await screen.findByText(`1 cota copiada de ${mesPorExtenso(anterior)}. 1 de serviço desativado ficou de fora.`)).toBeInTheDocument();
  });

  it('com várias de fora o texto vai para o plural', async () => {
    api({ 'POST /api/unidades/u-1sb/cotas/copiar': { status: 200, corpo: { copiados: 2, puladas: 2 } } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: `Copiar cotas de ${nomeDoMes(anterior)}` }));
    expect(await screen.findByText(`2 cotas copiadas de ${mesPorExtenso(anterior)}. 2 de serviço desativado ficaram de fora.`)).toBeInTheDocument();
  });

  // o texto vale mesmo quando o mês tem outras cotas que o destino já tinha (copiar uma segunda vez): só diz o que ficou de fora
  it('copiar quando as que faltam são de serviço desativado explica o motivo e o que fazer', async () => {
    api({ 'POST /api/unidades/u-1sb/cotas/copiar': { status: 200, corpo: { copiados: 0, puladas: 2 } } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: `Copiar cotas de ${nomeDoMes(anterior)}` }));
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
    await userEvent.click((await screen.findAllByRole('button', { name: 'Adicionar cota' }))[0]!);
    expect(await screen.findByText('Cadastre um serviço PJES ou diária na tela de Turnos.')).toBeInTheDocument();
  });

  it('com uma só de serviço desativado, o texto fica no singular', async () => {
    api({ 'POST /api/unidades/u-1sb/cotas/copiar': { status: 200, corpo: { copiados: 0, puladas: 1 } } });
    abrir('/cotas');
    await userEvent.click(await screen.findByRole('button', { name: `Copiar cotas de ${nomeDoMes(anterior)}` }));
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

  it('a régua diz se vale só o total ou quantos dias têm reserva', async () => {
    api({}, COM_DIAS);
    abrir('/cotas');
    expect(within(await itemDe('JES')).getByText('reserva de 3 em 1 dia')).toBeInTheDocument();
    expect(within(await itemDe('PE Seguro')).getByText('só o total, qualquer dia')).toBeInTheDocument();
  });
});

// 6.297: os outros estados da tela (#estados da prancha): o mês sem cotas, a carga que falhou, a unidade travada por cima e as cotas das unidades de baixo
describe('os outros estados da tela (6.297)', () => {
  const vazio = () => document.querySelector<HTMLElement>('[data-vazio]')!;

  it('o mês sem cotas mostra "Copiar cotas de <mês anterior>" e "Adicionar cota" no próprio aviso, além dos do alto', async () => {
    api({}, []);
    abrir('/cotas');
    expect(await screen.findByText(`Nenhuma cota em ${mesPorExtenso(mes)}`)).toBeInTheDocument();
    expect(within(vazio()).getByText(`Traga as cotas de ${nomeDoMes(anterior)} para conferir e ajustar, ou comece do zero.`)).toBeInTheDocument();
    expect(within(vazio()).getByRole('button', { name: `Copiar cotas de ${nomeDoMes(anterior)}` })).toBeInTheDocument();
    expect(within(vazio()).getByRole('button', { name: 'Adicionar cota' })).toBeInTheDocument();
    // os do alto continuam
    expect(screen.getAllByRole('button', { name: `Copiar cotas de ${nomeDoMes(anterior)}` })).toHaveLength(2);
  });

  it('no mês sem cotas, o "Copiar cotas" do aviso copia e o "Adicionar cota" do aviso abre a janela', async () => {
    const f = api({ 'POST /api/unidades/u-1sb/cotas/copiar': { status: 200, corpo: { copiados: 2, puladas: 0 } } }, []);
    abrir('/cotas');
    await screen.findByText(`Nenhuma cota em ${mesPorExtenso(mes)}`);
    await userEvent.click(within(vazio()).getByRole('button', { name: 'Adicionar cota' }));
    expect(await screen.findByRole('dialog', { name: 'Adicionar cota' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(within(vazio()).getByRole('button', { name: `Copiar cotas de ${nomeDoMes(anterior)}` }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/cotas/copiar')).toEqual({ de: anterior, para: mes }));
  });

  it('quem só consulta, no mês sem cotas, lê que não há cotas e não vê botão de gravar', async () => {
    const eu = { ...EU_EXEMPLO, papeis: [], unidades: [], unidadesSoConsulta: EU_EXEMPLO.unidades };
    api({ '/api/eu': { status: 200, corpo: eu } }, []);
    abrir('/cotas');
    expect(await screen.findByText(`Nenhuma cota em ${mesPorExtenso(mes)}`)).toBeInTheDocument();
    expect(within(vazio()).getByText('Não há cotas neste mês.')).toBeInTheDocument();
    expect(within(vazio()).queryByRole('button')).toBeNull();
  });

  it('a carga que falhou mostra o que houve e "Tentar de novo", que busca de novo', async () => {
    const f = api({ 'GET /api/unidades/u-1sb/cotas': { status: 500, corpo: { erro: 'Algo deu errado.' } } });
    abrir('/cotas');
    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent(`Não deu para carregar as cotas de ${mesPorExtenso(mes)}`);
    expect(screen.queryByRole('button', { name: /^PE Seguro, prioridade/ })).toBeNull();
    const antes = chamadasA(f, 'GET /api/unidades/u-1sb/cotas');
    // com a conexão de volta, "Tentar de novo" traz a lista
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => (new URL(typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url, 'http://localhost').pathname === '/api/unidades/u-1sb/cotas' ? new Response(JSON.stringify(COTAS), { status: 200, headers: { 'Content-Type': 'application/json' } }) : original(entrada, init)));
    await userEvent.click(within(aviso).getByRole('button', { name: 'Tentar de novo' }));
    expect(await itemDe('PE Seguro')).toBeInTheDocument();
    expect(chamadasA(f, 'GET /api/unidades/u-1sb/cotas')).toBeGreaterThan(antes);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  describe('a unidade travada por cima', () => {
    const GESTOR: EuDaApi = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor', unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] };
    const travas = ASSUNTOS_DA_CONFIGURACAO.map((a) => ({ assunto: a, travadoPor: a === 'cotas' ? { unidadeId: 'u-gb', rotulo: '2º GB' } : null, travaPropria: false, podeTravar: false }));
    const comTrava = (cotas: Cota[] = [cota({ dias: [{ data: `${mes}-07`, minimo: 3, maximo: 5 }] }), COTAS[1]!]) =>
      api({ '/api/eu': { status: 200, corpo: GESTOR }, 'GET /api/unidades/u-1sb/travas': { status: 200, corpo: travas }, 'GET /api/unidades/u-1sb/feriados': { status: 200, corpo: [] } }, cotas);

    it('mostra tudo, sem os botões de mudar, e o painel do dia só para ler', async () => {
      const f = comTrava();
      abrir('/cotas');
      expect(await screen.findByText('Travado por 2º GB. Só 2º GB muda este assunto.')).toBeInTheDocument();
      const detalhe = await screen.findByRole('region', { name: 'A cota de JES' });
      expect(await itemDe('PE Seguro')).toBeInTheDocument();
      for (const nome of ['Adicionar cota', `Copiar cotas de ${nomeDoMes(anterior)}`, 'Importar', 'Editar cota de JES', 'Remover cota de JES', `Copiar dias de ${nomeDoMes(anterior)}`]) {
        expect(screen.queryByRole('button', { name: nome }), nome).toBeNull();
      }
      // a exportação continua para todos
      expect(screen.getByRole('button', { name: 'Exportar' })).toBeEnabled();
      await userEvent.click(within(detalhe).getByRole('button', { name: /^Dia 7,/ }));
      const painel = within(detalhe).getByRole('complementary', { name: 'O dia 7' });
      expect(within(painel).getByText('Reserva 3, máximo 5.')).toBeInTheDocument();
      expect(within(painel).queryByRole('group')).toBeNull();
      expect(screen.queryByRole('status', { name: 'Mudanças nos dias' })).toBeNull();
      // quem tem nível na unidade ainda pode ler os feriados dela
      expect(chamadasA(f, 'GET /api/unidades/u-1sb/feriados')).toBeGreaterThan(0);
    });

    it('o mês sem cotas diz quem as lança, e não oferece copiar nem adicionar', async () => {
      comTrava([]);
      abrir('/cotas');
      expect(await screen.findByText('O 2º GB ainda não lançou as cotas deste mês.')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^(Copiar cotas de|Adicionar cota)/ })).toBeNull();
    });
  });

  describe('as cotas das unidades de baixo, num bloco recolhido sob a lista', () => {
    const ABAIXO = [
      { unidadeId: 'u-a', sigla: '1º PEL', cotas: [cota({ id: 'a1', servicoId: 'sv-jes', quantidade: 12, distribuidas: 5 })] },
      { unidadeId: 'u-b', sigla: '2º PEL', cotas: [cota({ id: 'b1', servicoId: 'sv-pe', servico: 'PE Seguro', quantidade: 8, distribuidas: 8 })] },
    ];

    it('"Cotas das unidades de baixo" vem fechado e abre ao clicar, sob a lista', async () => {
      api({ 'GET /api/unidades/u-1sb/cotas/abaixo': { status: 200, corpo: ABAIXO } });
      abrir('/cotas');
      const resumo = await screen.findByText('Cotas das unidades de baixo');
      const bloco = resumo.closest('details')!;
      expect(bloco).not.toHaveAttribute('open');
      // está dentro da lista da esquerda, e não na página
      expect(bloco.closest('section')).toHaveAccessibleName(`As cotas de ${mesPorExtenso(mes)}`);
      await userEvent.click(resumo);
      expect(bloco).toHaveAttribute('open');
      expect(within(bloco).getByRole('region', { name: '1º PEL' })).toBeInTheDocument();
      expect(within(bloco).getByRole('region', { name: '2º PEL' })).toBeInTheDocument();
    });

    it('o mês sem cota própria, mas com cotas nas unidades de baixo, mostra o bloco já aberto', async () => {
      api({ 'GET /api/unidades/u-1sb/cotas/abaixo': { status: 200, corpo: ABAIXO } }, []);
      abrir('/cotas');
      expect(await screen.findByText(`Nenhuma cota em ${mesPorExtenso(mes)}`)).toBeInTheDocument();
      const bloco = (await screen.findByText('Cotas das unidades de baixo')).closest('details')!;
      expect(bloco).toHaveAttribute('open');
      expect(within(bloco).getByRole('region', { name: '1º PEL' })).toBeInTheDocument();
    });

    it('sem unidade abaixo, o bloco não aparece', async () => {
      api();
      abrir('/cotas');
      await itemDe('JES');
      expect(screen.queryByText('Cotas das unidades de baixo')).toBeNull();
    });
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

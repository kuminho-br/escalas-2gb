// Os formulários das ocorrências (6.210.2): nova ocorrência, andamento, finalizar (os campos mudam com o motivo), corrigir o acionamento e reabrir, com a API de mentira.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { abrir, chamadasA, corpoEnviado } from './apoio';
import { ACIONADA, apiDeOcorrencias, EM_ANDAMENTO, FINALIZADA, noDiaDoServico, ocorrencia, quando, servico } from './apoio-ocorrencias';

noDiaDoServico();

const abrirDetalhe = async (titulo: RegExp) => {
  await userEvent.click(await screen.findByRole('button', { name: titulo }));
  return screen.findByRole('complementary', { name: 'Detalhe da ocorrência' });
};
const grupo = (janela: HTMLElement, nome: RegExp) => within(janela).getByRole('group', { name: nome });
const escolher = (janela: HTMLElement, doGrupo: RegExp, opcao: string) => userEvent.click(within(grupo(janela, doGrupo)).getByRole('radio', { name: opcao }));

describe('a nova ocorrência', () => {
  const NOVA = ocorrencia({ id: 'o-nova', natureza: { id: 'n-aph', nome: 'Atendimento pré-hospitalar' } });
  const abrirNova = async () => {
    const api = apiDeOcorrencias(servico(), { 'POST /api/ocorrencias': { status: 201, corpo: NOVA } });
    abrir('/ocorrencias');
    await userEvent.click(await screen.findByRole('button', { name: 'Nova ocorrência' }));
    const janela = await screen.findByRole('dialog', { name: 'Nova ocorrência' });
    // a releitura depois de gravar já traz a nova
    api.rotas['GET /api/ocorrencias/servico'] = { status: 200, corpo: servico({ ocorrencias: [NOVA, ACIONADA, EM_ANDAMENTO, FINALIZADA] }) };
    return { ...api, janela };
  };

  it('só a natureza e a cidade são obrigatórias; ao registrar, abre o empenho da nova', async () => {
    const { f, janela } = await abrirNova();
    await userEvent.click(within(janela).getByRole('button', { name: 'Registrar e empenhar' }));
    expect(within(janela).getByRole('alert')).toHaveTextContent('Escolha a natureza.');
    await escolher(janela, /^Natureza/, 'Atendimento pré-hospitalar');
    await userEvent.click(within(janela).getByRole('button', { name: 'Registrar e empenhar' }));
    expect(within(janela).getByRole('alert')).toHaveTextContent('Escolha o município.');
    expect(chamadasA(f, 'POST /api/ocorrencias')).toBe(0);
    await userEvent.selectOptions(within(janela).getByLabelText('Cidade'), 'Caruaru');
    await userEvent.click(within(janela).getByRole('button', { name: 'Registrar e empenhar' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias')).toBe(1));
    expect(corpoEnviado(f, 'POST /api/ocorrencias')).toEqual({ unidadeId: 'u-1sb', codigoIbge: '2602803', naturezaId: 'n-aph', origemDoChamado: 'Telefone 193' });
    expect(await screen.findByRole('dialog', { name: 'Empenhar guarnição' })).toBeInTheDocument();
  });

  it('a SB vem a do despachante, muda com a cidade e fica a que a pessoa escolheu', async () => {
    const { janela } = await abrirNova();
    const sb = within(janela).getByLabelText('SB da ocorrência');
    expect(sb).toHaveDisplayValue('1ª SB');
    await userEvent.selectOptions(within(janela).getByLabelText('Cidade'), 'Bezerros');
    expect(sb).toHaveDisplayValue('2ª SB');
    expect(within(janela).getByText('Atendida pela 2ª SB.')).toBeInTheDocument();
    await userEvent.selectOptions(sb, '1ª SB');
    await userEvent.selectOptions(within(janela).getByLabelText('Cidade'), 'Caruaru');
    await userEvent.selectOptions(within(janela).getByLabelText('Cidade'), 'Bezerros');
    expect(sb).toHaveDisplayValue('1ª SB');
  });

  it('a classificação abre nível a nível, com "Outro" no fim, e o que for preenchido vai junto', async () => {
    const { f, janela } = await abrirNova();
    expect(within(janela).queryByRole('group', { name: /^Grupo/ })).not.toBeInTheDocument();
    await escolher(janela, /^Natureza/, 'Incêndio');
    await escolher(janela, /^Grupo/, 'Incêndio em edificação');
    expect(within(grupo(janela, /^Subgrupo/)).getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual(['s-resid', 'outro']);
    await escolher(janela, /^Subgrupo/, 'Outro');
    await userEvent.type(within(janela).getByLabelText('Outro subgrupo'), 'Fogo em quiosque');
    await userEvent.selectOptions(within(janela).getByLabelText('Cidade'), 'Caruaru');
    await userEvent.type(within(janela).getByLabelText('Endereço (opcional)'), 'Rua Nova, 15');
    await userEvent.type(within(janela).getByLabelText('Relato de quem ligou (opcional)'), 'Muita fumaça.');
    await userEvent.click(within(janela).getByRole('button', { name: 'Mais dados (opcional)' }));
    await userEvent.type(within(janela).getByLabelText('Número de vítimas'), '2');
    await userEvent.type(within(janela).getByLabelText('Protocolo externo'), 'CAD 2026-000001');
    await userEvent.click(within(janela).getByRole('button', { name: 'Registrar e empenhar' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias')).toBe(1));
    expect(corpoEnviado(f, 'POST /api/ocorrencias')).toEqual({
      unidadeId: 'u-1sb', codigoIbge: '2602803', naturezaId: 'n-inc', grupoId: 'g-edif', outro: 'Fogo em quiosque', origemDoChamado: 'Telefone 193', endereco: 'Rua Nova, 15', relato: 'Muita fumaça.',
      numeroDeVitimas: 2, protocoloExterno: 'CAD 2026-000001',
    });
  });

  it('a recusa da API fica na janela, com o que foi digitado', async () => {
    const api = apiDeOcorrencias(servico(), { 'POST /api/ocorrencias': { status: 403, corpo: { erro: 'Só quem está despachando registra ocorrências.' } } });
    abrir('/ocorrencias');
    await userEvent.click(await screen.findByRole('button', { name: 'Nova ocorrência' }));
    const janela = await screen.findByRole('dialog', { name: 'Nova ocorrência' });
    await escolher(janela, /^Natureza/, 'Incêndio');
    await userEvent.selectOptions(within(janela).getByLabelText('Cidade'), 'Caruaru');
    await userEvent.click(within(janela).getByRole('button', { name: 'Registrar e empenhar' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Só quem está despachando registra ocorrências.');
    expect(within(janela).getByLabelText('Cidade')).toHaveValue('2602803');
    expect(chamadasA(api.f, 'POST /api/ocorrencias')).toBe(1);
  });

  it('"Editar" manda só o que mudou', async () => {
    const { f } = apiDeOcorrencias(servico(), { 'PATCH /api/ocorrencias/o-andamento': { status: 200, corpo: EM_ANDAMENTO } });
    abrir('/ocorrencias');
    const detalhe = await abrirDetalhe(/Incêndio em residência/);
    await userEvent.click(within(detalhe).getByRole('button', { name: 'Editar' }));
    const janela = await screen.findByRole('dialog', { name: 'Editar o acionamento' });
    expect(within(janela).getByLabelText('Endereço (opcional)')).toHaveValue('Rua do Sossego, 48');
    await userEvent.clear(within(janela).getByLabelText('Endereço (opcional)'));
    await userEvent.type(within(janela).getByLabelText('Endereço (opcional)'), 'Rua do Sossego, 50');
    await userEvent.click(within(janela).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(chamadasA(f, 'PATCH /api/ocorrencias/o-andamento')).toBe(1));
    expect(corpoEnviado(f, 'PATCH /api/ocorrencias/o-andamento')).toEqual({ endereco: 'Rua do Sossego, 50' });
  });
});

describe('atualizar o andamento', () => {
  it('pede alguma coisa escrita e grava com a hora de agora', async () => {
    const { f } = apiDeOcorrencias(servico(), { 'POST /api/ocorrencias/o-andamento/andamentos': { status: 200, corpo: EM_ANDAMENTO } });
    abrir('/ocorrencias');
    const detalhe = await abrirDetalhe(/Incêndio em residência/);
    await userEvent.click(within(detalhe).getByRole('button', { name: 'Atualizar andamento' }));
    const janela = await screen.findByRole('dialog', { name: 'Atualizar andamento' });
    await userEvent.click(within(janela).getByRole('button', { name: 'Registrar andamento' }));
    expect(within(janela).getByRole('alert')).toHaveTextContent('Escreva o andamento.');
    await userEvent.type(within(janela).getByLabelText('Situação constatada no local'), 'Rescaldo terminado.');
    await userEvent.click(within(janela).getByRole('button', { name: 'Registrar andamento' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias/o-andamento/andamentos')).toBe(1));
    const corpo = corpoEnviado(f, 'POST /api/ocorrencias/o-andamento/andamentos') as Record<string, unknown>;
    expect(corpo).toEqual({ quando: expect.any(String), situacao: 'Rescaldo terminado.', precisaReforco: false });
    expect(Math.abs(Date.parse(corpo.quando as string) - Date.now())).toBeLessThan(60_000);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('finalizar', () => {
  const abrirFim = async (titulo: RegExp, id: string) => {
    const api = apiDeOcorrencias(servico(), { [`POST /api/ocorrencias/${id}/finalizar`]: { status: 200, corpo: ACIONADA } });
    abrir('/ocorrencias');
    const detalhe = await abrirDetalhe(titulo);
    await userEvent.click(within(detalhe).getByRole('button', { name: 'Finalizar' }));
    return { ...api, janela: await screen.findByRole('dialog', { name: 'Finalizar ocorrência' }) };
  };
  const finalizarComo = (janela: HTMLElement, motivo: string) => userEvent.click(within(janela).getByRole('button', { name: `Finalizar como ${motivo}` }));

  it('os motivos vêm com a Atendida primeiro e a Anulada por último, cada um dizendo como conta no Mapa', async () => {
    const { janela } = await abrirFim(/Incêndio em vegetação/, 'o-acionada');
    const radios = within(grupo(janela, /^Motivo/)).getAllByRole('radio');
    expect(radios.map((r) => r.getAttribute('value'))).toEqual(['m-atendida', 'm-trote', 'm-anulada']);
    expect(radios[0]).toBeChecked();
    expect(radios[0]).toHaveAccessibleDescription('A guarnição atuou. Conta no Mapa pela natureza.');
    expect(radios[1]).toHaveAccessibleDescription('Conta em linha própria no Mapa.');
    expect(radios[2]).toHaveAccessibleDescription('Registro que não devia existir. Não conta em lugar nenhum.');
  });

  it('a Atendida pede a classificação completa; o que não está na lista entra em "Outro"', async () => {
    const { f, janela } = await abrirFim(/Incêndio em vegetação/, 'o-acionada');
    await finalizarComo(janela, 'Atendida');
    expect(within(janela).getByRole('alert')).toHaveTextContent('Escolha o subgrupo ou escreva em "Outro".');
    await escolher(janela, /^Subgrupo/, 'Outro');
    await userEvent.type(within(janela).getByLabelText('Outro subgrupo'), 'Fogo em lixão');
    await userEvent.type(within(janela).getByLabelText('Resumo final'), 'Fogo extinto.');
    await finalizarComo(janela, 'Atendida');
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias/o-acionada/finalizar')).toBe(1));
    expect(corpoEnviado(f, 'POST /api/ocorrencias/o-acionada/finalizar')).toEqual({
      motivoId: 'm-atendida', encerradaEm: expect.any(String), naturezaId: 'n-inc', grupoId: 'g-veg', subgrupoId: null, outro: 'Fogo em lixão', resumoFinal: 'Fogo extinto.', danosMateriais: null,
      causaProvavel: null, houveApoio: false, apoioQuais: null, avcb: 'nao_se_aplica', situacaoDoLocal: null,
    });
  });

  it('no incêndio em vegetação, pede a área atingida', async () => {
    const { f, janela } = await abrirFim(/Incêndio em vegetação/, 'o-acionada');
    expect(within(janela).queryByLabelText('Área atingida')).not.toBeInTheDocument();
    await escolher(janela, /^Subgrupo/, 'Incêndio em terreno baldio');
    await finalizarComo(janela, 'Atendida');
    expect(within(janela).getByRole('alert')).toHaveTextContent('Informe a área atingida.');
    await userEvent.type(within(janela).getByLabelText('Área atingida'), '1,5');
    await userEvent.selectOptions(within(janela).getByLabelText('Unidade da área'), 'hectare');
    await finalizarComo(janela, 'Atendida');
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias/o-acionada/finalizar')).toBe(1));
    expect(corpoEnviado(f, 'POST /api/ocorrencias/o-acionada/finalizar')).toMatchObject({ subgrupoId: 's-terreno', outro: null, areaAtingida: 1.5, areaUnidade: 'ha' });
  });

  it('a Anulada pede só o porquê', async () => {
    const { f, janela } = await abrirFim(/Incêndio em vegetação/, 'o-acionada');
    await userEvent.click(within(grupo(janela, /^Motivo/)).getByRole('radio', { name: 'Anulada' }));
    expect(within(janela).queryByRole('group', { name: /^Natureza/ })).not.toBeInTheDocument();
    expect(within(janela).queryByLabelText('Encerrada às')).not.toBeInTheDocument();
    expect(within(janela).queryByLabelText('Resumo final')).not.toBeInTheDocument();
    await userEvent.click(within(janela).getByRole('button', { name: 'Anular ocorrência' }));
    expect(within(janela).getByRole('alert')).toHaveTextContent('Diga por que anular.');
    await userEvent.type(within(janela).getByLabelText('Por que anular'), 'Registro repetido.');
    await userEvent.click(within(janela).getByRole('button', { name: 'Anular ocorrência' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias/o-acionada/finalizar')).toBe(1));
    expect(corpoEnviado(f, 'POST /api/ocorrencias/o-acionada/finalizar')).toEqual({ motivoId: 'm-anulada', encerradaEm: expect.any(String), resumoFinal: 'Registro repetido.' });
  });

  it('o motivo de linha própria pede só a hora e o resumo, e avisa que a guarnição segue marcando', async () => {
    const { f, janela } = await abrirFim(/Incêndio em residência/, 'o-andamento');
    await userEvent.click(within(grupo(janela, /^Motivo/)).getByRole('radio', { name: 'Trote' }));
    expect(within(janela).queryByRole('group', { name: /^Natureza/ })).not.toBeInTheDocument();
    expect(within(janela).getByText('As guarnições continuam marcando os horários até chegar no zero.')).toBeInTheDocument();
    await finalizarComo(janela, 'Trote');
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias/o-andamento/finalizar')).toBe(1));
    expect(corpoEnviado(f, 'POST /api/ocorrencias/o-andamento/finalizar')).toEqual({ motivoId: 'm-trote', encerradaEm: expect.any(String), resumoFinal: null });
  });

  it('reabre a finalizada, e corrige o encerramento sem reabrir', async () => {
    const { f } = apiDeOcorrencias(servico(), {
      'POST /api/ocorrencias/o-finalizada/reabrir': { status: 200, corpo: FINALIZADA },
      'POST /api/ocorrencias/o-finalizada/finalizar': { status: 200, corpo: FINALIZADA },
    });
    abrir('/ocorrencias');
    const detalhe = await abrirDetalhe(/Atendimento pré-hospitalar/);
    await userEvent.click(within(detalhe).getByRole('button', { name: 'Corrigir encerramento' }));
    const janela = await screen.findByRole('dialog', { name: 'Corrigir encerramento' });
    expect(within(grupo(janela, /^Motivo/)).getByRole('radio', { name: 'Trote' })).toBeChecked();
    expect(within(janela).getByLabelText('Encerrada às')).toHaveValue('14:15');
    await userEvent.click(within(janela).getByRole('button', { name: 'Salvar encerramento' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias/o-finalizada/finalizar')).toBe(1));
    // a hora que não foi mexida volta igual
    expect(corpoEnviado(f, 'POST /api/ocorrencias/o-finalizada/finalizar')).toEqual({ motivoId: 'm-trote', encerradaEm: FINALIZADA.encerramento!.encerradaEm, resumoFinal: 'Não havia nada no local.' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await userEvent.click(within(detalhe).getByRole('button', { name: 'Reabrir' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias/o-finalizada/reabrir')).toBe(1));
  });
});

describe('finalizar a reaberta', () => {
  it('o que foi escrito volta, mas a hora é a de agora, e não a do encerramento desfeito', async () => {
    const reaberta = { ...ACIONADA, estado: 'em_andamento' as const, encerramentoAnterior: FINALIZADA.encerramento };
    const { f } = apiDeOcorrencias(servico({ ocorrencias: [reaberta] }), { 'POST /api/ocorrencias/o-acionada/finalizar': { status: 200, corpo: reaberta } });
    abrir('/ocorrencias');
    const detalhe = await abrirDetalhe(/Incêndio em vegetação/);
    await userEvent.click(within(detalhe).getByRole('button', { name: 'Finalizar' }));
    const janela = await screen.findByRole('dialog', { name: 'Finalizar ocorrência' });
    expect(within(janela).getByRole('radio', { name: 'Trote' })).toBeChecked();
    expect(within(janela).getByLabelText('Resumo final')).toHaveValue('Não havia nada no local.');
    expect(within(janela).getByLabelText('Encerrada às')).toHaveValue('18:52');
    await userEvent.click(within(janela).getByRole('button', { name: 'Finalizar como Trote' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias/o-acionada/finalizar')).toBe(1));
    expect(corpoEnviado(f, 'POST /api/ocorrencias/o-acionada/finalizar')).toMatchObject({ encerradaEm: new Date(quando('18h52')).toISOString() });
  });
});

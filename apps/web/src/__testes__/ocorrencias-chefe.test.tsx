// O celular do chefe da guarnição (6.210.2): abre na ocorrência em que a guarnição está empenhada, o próximo horário num botão grande, as outras ocorrências só para ler e
// a guarnição. Com a API de mentira; o chefe é o da ABT 101.
import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { HorarioDaGuarnicao, Ocorrencia, ServicoDeOcorrencias } from 'contratos';
import { describe, expect, it } from 'vitest';
import { abrir, chamadasA, corpoEnviado } from './apoio';
import { ABT101, ACIONADA, apiDeOcorrencias, DE_SERVICO, EM_ANDAMENTO, empenho, FINALIZADA, GUARNICOES, noCelular, noDiaDoServico, PODE_NADA, quando, servico, SOLDADO } from './apoio-ocorrencias';

noDiaDoServico();

const CHEFE = { ...SOLDADO, militar: { matricula: '100003-3', postoGrad: '2º SGT', nomeGuerra: 'BARRETO' } };
const PODE_DA_GUARNICAO: Ocorrencia['pode'] = { ...PODE_NADA, andamento: true, encerramento: true, anular: true };

/** A ocorrência em que a ABT 101 está, com os horários dela. */
function minha(tempos: Partial<Record<HorarioDaGuarnicao, string>> = { saiu_do_quartel: quando('17h36'), chegou_ao_local: quando('17h51') }): Ocorrencia {
  return {
    ...EM_ANDAMENTO,
    pode: PODE_DA_GUARNICAO,
    latitude: -8.2835,
    longitude: -35.9761,
    numeroDeVitimas: 1,
    estadoDasVitimas: 'inalou fumaça',
    empenhos: [empenho('e-abt101', ABT101, quando('17h34'), tempos), { ...EM_ANDAMENTO.empenhos[1]!, podeMarcar: false, podeAjustar: false }],
  };
}
const OUTRA: Ocorrencia = { ...ACIONADA, pode: PODE_NADA };

function doChefe(o: Ocorrencia = minha(), extra: Partial<ServicoDeOcorrencias> = {}): ServicoDeOcorrencias {
  return servico({
    eu: DE_SERVICO,
    ocorrencias: [OUTRA, o, { ...FINALIZADA, pode: PODE_NADA }],
    guarnicoes: GUARNICOES.map((g) => ({ ...g, podeBaixar: g.id === ABT101.id })),
    ...extra,
  });
}
const livre = () => doChefe(OUTRA, { ocorrencias: [OUTRA], guarnicoes: GUARNICOES.map((g) => (g.id === ABT101.id ? { ...g, situacao: { tipo: 'disponivel' as const }, empenhoAbertoId: null, podeBaixar: true } : { ...g, podeBaixar: false })) });

function abrirNoCelular(s: ServicoDeOcorrencias, extra: Parameters<typeof apiDeOcorrencias>[1] = {}) {
  noCelular();
  const api = apiDeOcorrencias(s, extra, CHEFE);
  abrir('/ocorrencias');
  return api;
}
const aba = async (nome: string) => userEvent.click(within(await screen.findByRole('navigation', { name: 'Ocorrências no celular' })).getByRole('button', { name: nome }));

describe('o chefe abre direto na ocorrência da guarnição dele', () => {
  it('com o título, o trilho em pé e o próximo horário num botão grande, com a hora de agora', async () => {
    abrirNoCelular(doChefe());
    expect(await screen.findByRole('heading', { level: 2, name: 'Incêndio em residência' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'ABT 101' })).toBeInTheDocument();
    expect(screen.getByText('2º SGT BARRETO, chefe')).toBeInTheDocument();
    const trilho = screen.getByRole('list', { name: 'Horários da ABT 101' });
    expect(trilho).toHaveTextContent('Chegou ao local 17h51');
    expect(screen.getByRole('button', { name: 'Saiu do local 18h52' })).toBeInTheDocument();
    expect(screen.getByText('No local desde 17h51.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Traçar rota' })).toHaveAttribute('href', expect.stringContaining('-8.2835%2C-35.9761'));
    expect(screen.queryByText('Fogo num quarto da casa. Vítimas: 1, inalou fumaça.')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver o relato' }));
    expect(screen.getByText('Fogo num quarto da casa. Vítimas: 1, inalou fumaça.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Atualizar andamento' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Finalizar' })).toBeInTheDocument();
  });

  it('o toque grava a hora, "Desfazer" tira o último e, depois de "Saiu do local", o zero é o botão grande', async () => {
    const depois = minha({ saiu_do_quartel: quando('17h36'), chegou_ao_local: quando('17h51'), saiu_do_local: quando('18h52') });
    const api = abrirNoCelular(doChefe(), {
      'POST /api/empenhos/e-abt101/horarios': { status: 200, corpo: depois },
      'DELETE /api/empenhos/e-abt101/horarios/saiu_do_local': { status: 200, corpo: minha() },
    });
    const botao = await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    api.rotas['GET /api/ocorrencias/servico'] = { status: 200, corpo: doChefe(depois) };
    await userEvent.click(botao);
    await waitFor(() => expect(chamadasA(api.f, 'POST /api/empenhos/e-abt101/horarios')).toBe(1));
    expect(corpoEnviado(api.f, 'POST /api/empenhos/e-abt101/horarios')).toEqual({ horario: 'saiu_do_local', em: new Date(quando('18h52')).toISOString() });
    const toque = await screen.findByRole('status');
    expect(toque).toHaveTextContent('Saiu do local às 18h52.');
    const zero = await screen.findByRole('button', { name: 'Chegou no zero 18h52' });
    const hospital = screen.getByRole('button', { name: 'Chegou ao hospital' });
    expect(zero.compareDocumentPosition(hospital) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(zero).toHaveAttribute('data-botao', 'grande');
    expect(hospital).toHaveAttribute('data-botao', 'segundo');
    api.rotas['GET /api/ocorrencias/servico'] = { status: 200, corpo: doChefe() };
    await userEvent.click(within(toque).getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(chamadasA(api.f, 'DELETE /api/empenhos/e-abt101/horarios/saiu_do_local')).toBe(1));
    expect(await screen.findByRole('button', { name: 'Saiu do local 18h52' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('"Ajustar hora" muda a hora gravada: tira o toque e grava de novo; hora antes da anterior é recusada sem tirar nada', async () => {
    const depois = minha({ saiu_do_quartel: quando('17h36'), chegou_ao_local: quando('17h51'), saiu_do_local: quando('18h52') });
    const api = abrirNoCelular(doChefe(), {
      'POST /api/empenhos/e-abt101/horarios': { status: 200, corpo: depois },
      'DELETE /api/empenhos/e-abt101/horarios/saiu_do_local': { status: 200, corpo: minha() },
    });
    const botao = await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    api.rotas['GET /api/ocorrencias/servico'] = { status: 200, corpo: doChefe(depois) };
    await userEvent.click(botao);
    await userEvent.click(await screen.findByRole('button', { name: 'Ajustar hora' }));
    const janela = await screen.findByRole('dialog', { name: 'Ajustar hora' });
    const campo = within(janela).getByLabelText('Hora');
    expect(campo).toHaveValue('18:52');
    await userEvent.clear(campo);
    await userEvent.type(campo, '17:00');
    await userEvent.click(within(janela).getByRole('button', { name: 'Salvar hora' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent('O horário não pode ser antes do anterior.');
    expect(chamadasA(api.f, 'DELETE /api/empenhos/e-abt101/horarios/saiu_do_local')).toBe(0);
    await userEvent.clear(campo);
    await userEvent.type(campo, '18:40');
    const ajustada = minha({ saiu_do_quartel: quando('17h36'), chegou_ao_local: quando('17h51'), saiu_do_local: quando('18h40') });
    api.rotas['POST /api/empenhos/e-abt101/horarios'] = { status: 200, corpo: ajustada };
    api.rotas['GET /api/ocorrencias/servico'] = { status: 200, corpo: doChefe(ajustada) };
    await userEvent.click(within(janela).getByRole('button', { name: 'Salvar hora' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(chamadasA(api.f, 'DELETE /api/empenhos/e-abt101/horarios/saiu_do_local')).toBe(1);
    expect(corpoEnviado(api.f, 'POST /api/empenhos/e-abt101/horarios')).toEqual({ horario: 'saiu_do_local', em: new Date(quando('18h40')).toISOString() });
    expect(screen.getByRole('status')).toHaveTextContent('Saiu do local às 18h40.');
  });

  it('se a hora nova não entra, a de antes volta', async () => {
    const depois = minha({ saiu_do_quartel: quando('17h36'), chegou_ao_local: quando('17h51'), saiu_do_local: quando('18h52') });
    const api = abrirNoCelular(doChefe(), {
      'POST /api/empenhos/e-abt101/horarios': { status: 200, corpo: depois },
      'DELETE /api/empenhos/e-abt101/horarios/saiu_do_local': { status: 200, corpo: minha() },
    });
    const botao = await screen.findByRole('button', { name: 'Saiu do local 18h52' });
    api.rotas['GET /api/ocorrencias/servico'] = { status: 200, corpo: doChefe(depois) };
    await userEvent.click(botao);
    await userEvent.click(await screen.findByRole('button', { name: 'Ajustar hora' }));
    const janela = await screen.findByRole('dialog', { name: 'Ajustar hora' });
    api.rotas['POST /api/empenhos/e-abt101/horarios'] = { status: 409, corpo: { erro: 'Este horário já foi registrado.' } };
    await userEvent.clear(within(janela).getByLabelText('Hora'));
    await userEvent.type(within(janela).getByLabelText('Hora'), '18:40');
    await userEvent.click(within(janela).getByRole('button', { name: 'Salvar hora' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Este horário já foi registrado.');
    // o toque, a hora nova recusada e a de antes de volta
    expect(chamadasA(api.f, 'POST /api/empenhos/e-abt101/horarios')).toBe(3);
    expect(corpoEnviado(api.f, 'POST /api/empenhos/e-abt101/horarios')).toEqual({ horario: 'saiu_do_local', em: new Date(quando('18h52')).toISOString() });
  });

  it('depois de "Chegou no zero" a guarnição fica disponível, e o toque ainda se desfaz', async () => {
    const antes = minha({ saiu_do_quartel: quando('17h36'), chegou_ao_local: quando('17h51'), saiu_do_local: quando('18h40') });
    const zerada = minha({ saiu_do_quartel: quando('17h36'), chegou_ao_local: quando('17h51'), saiu_do_local: quando('18h40'), chegou_no_zero: quando('18h52') });
    const api = abrirNoCelular(doChefe(antes), {
      'POST /api/empenhos/e-abt101/horarios': { status: 200, corpo: zerada },
      'DELETE /api/empenhos/e-abt101/horarios/chegou_no_zero': { status: 200, corpo: antes },
    });
    const botao = await screen.findByRole('button', { name: 'Chegou no zero 18h52' });
    api.rotas['GET /api/ocorrencias/servico'] = { status: 200, corpo: doChefe(zerada, { guarnicoes: livre().guarnicoes }) };
    await userEvent.click(botao);
    expect(await screen.findByRole('heading', { name: 'ABT 101 disponível' })).toBeInTheDocument();
    await userEvent.click(within(await screen.findByRole('status')).getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(chamadasA(api.f, 'DELETE /api/empenhos/e-abt101/horarios/chegou_no_zero')).toBe(1));
  });

  it('"Desfazer" o "Chegou no zero" com a guarnição baixada: o aviso traz a frase da API e nada muda na tela (6.212)', async () => {
    const antes = minha({ saiu_do_quartel: quando('17h36'), chegou_ao_local: quando('17h51'), saiu_do_local: quando('18h40') });
    const zerada = minha({ saiu_do_quartel: quando('17h36'), chegou_ao_local: quando('17h51'), saiu_do_local: quando('18h40'), chegou_no_zero: quando('18h52') });
    const api = abrirNoCelular(doChefe(antes), {
      'POST /api/empenhos/e-abt101/horarios': { status: 200, corpo: zerada },
      'DELETE /api/empenhos/e-abt101/horarios/chegou_no_zero': { status: 409, corpo: { erro: 'A guarnição está baixada: marque a volta antes de desfazer.' } },
    });
    const botao = await screen.findByRole('button', { name: 'Chegou no zero 18h52' });
    api.rotas['GET /api/ocorrencias/servico'] = { status: 200, corpo: doChefe(zerada, { guarnicoes: livre().guarnicoes }) };
    await userEvent.click(botao);
    await userEvent.click(within(await screen.findByRole('status')).getByRole('button', { name: 'Desfazer' }));
    expect(await screen.findByText('A guarnição está baixada: marque a volta antes de desfazer.')).toBeInTheDocument();
    expect(chamadasA(api.f, 'DELETE /api/empenhos/e-abt101/horarios/chegou_no_zero')).toBe(1);
  });

  it('na finalizada, continua só para os horários', async () => {
    const fim: Ocorrencia = { ...minha(), estado: 'finalizada', encerramento: FINALIZADA.encerramento, pode: { ...PODE_NADA, encerramento: true } };
    abrirNoCelular(doChefe(fim));
    expect(await screen.findByText('Ocorrência finalizada às 14h15. Continue marcando os horários até chegar no zero.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Saiu do local 18h52' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Atualizar andamento' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Finalizar' })).not.toBeInTheDocument();
  });

  it('atualiza o andamento e finaliza dali mesmo', async () => {
    abrirNoCelular(doChefe());
    await userEvent.click(await screen.findByRole('button', { name: 'Atualizar andamento' }));
    expect(await screen.findByRole('dialog', { name: 'Atualizar andamento' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: 'Finalizar' }));
    expect(await screen.findByRole('dialog', { name: 'Finalizar ocorrência' })).toBeInTheDocument();
  });

  it('sem empenho, a primeira aba diz que a guarnição está disponível', async () => {
    abrirNoCelular(livre());
    expect(await screen.findByRole('heading', { name: 'ABT 101 disponível' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver as ocorrências do serviço' }));
    expect(screen.getByRole('heading', { name: 'Ocorrências do serviço' })).toBeInTheDocument();
  });
});

const NO_LOCAL = { saiu_do_quartel: quando('17h36'), chegou_ao_local: quando('17h51') };
const marcada = (tempos: Partial<Record<HorarioDaGuarnicao, string>> = { saiu_do_local: quando('18h52') }) => minha({ ...NO_LOCAL, ...tempos });
const POSTA = 'POST /api/empenhos/e-abt101/horarios';
const APAGA = 'DELETE /api/empenhos/e-abt101/horarios/saiu_do_local';
const LINHA = 'Saiu do local às 18h52.';

/** O chefe toca em "Saiu do local": o POST e a releitura já trazem o horário gravado. */
async function tocar() {
  const api = abrirNoCelular(doChefe(), { [POSTA]: { status: 200, corpo: marcada() }, [APAGA]: { status: 200, corpo: minha() } });
  const botao = await screen.findByRole('button', { name: 'Saiu do local 18h52' });
  api.rotas['GET /api/ocorrencias/servico'] = { status: 200, corpo: doChefe(marcada()) };
  await userEvent.click(botao);
  await screen.findByText(LINHA);
  return api;
}

describe('o toque duplo no botão grande', () => {
  it('depois do toque gravado os botões ficam desligados por uns 2 s: o segundo toque não grava o horário seguinte', async () => {
    const api = await tocar();
    const zero = await screen.findByRole('button', { name: 'Chegou no zero 18h52' });
    expect(zero).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Chegou ao hospital' })).toBeDisabled();
    // o "Desfazer" não espera
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeEnabled();
    await userEvent.click(zero);
    await act(() => new Promise((r) => setTimeout(r, 1000)));
    expect(zero).toBeDisabled();
    expect(chamadasA(api.f, POSTA)).toBe(1);
    await waitFor(() => expect(zero).toBeEnabled(), { timeout: 3000 });
  });
});

describe('"Ajustar hora" quando a gravação falha no meio', () => {
  const APAGADO = 'O horário de Saiu do local foi apagado. Marque de novo e ajuste a hora.';
  const ajustar = async (api: Awaited<ReturnType<typeof tocar>>, falhas: Parameters<typeof apiDeOcorrencias>[1]) => {
    await userEvent.click(screen.getByRole('button', { name: 'Ajustar hora' }));
    const janela = await screen.findByRole('dialog', { name: 'Ajustar hora' });
    Object.assign(api.rotas, falhas);
    await userEvent.clear(within(janela).getByLabelText('Hora'));
    await userEvent.type(within(janela).getByLabelText('Hora'), '18:40');
    await userEvent.click(within(janela).getByRole('button', { name: 'Salvar hora' }));
    return janela;
  };
  const semALinha = async () => {
    expect(await screen.findByText(APAGADO)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByText(LINHA)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desfazer' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ajustar hora' })).not.toBeInTheDocument();
  };

  it('a hora nova e a de antes não entram: a linha do toque sai e o aviso diz que o horário foi apagado', async () => {
    const api = await tocar();
    await ajustar(api, { [POSTA]: 'rede', 'GET /api/ocorrencias/servico': { status: 200, corpo: doChefe() } });
    await semALinha();
  });

  it('a resposta do apagar se perde e a de antes não volta: o mesmo aviso', async () => {
    const api = await tocar();
    await ajustar(api, { [APAGA]: 'rede', [POSTA]: 'rede', 'GET /api/ocorrencias/servico': { status: 200, corpo: doChefe() } });
    await semALinha();
  });

  it('a resposta do apagar se perde: a hora de antes é regravada, e a nova nem é tentada', async () => {
    const api = await tocar();
    const janela = await ajustar(api, { [APAGA]: 'rede' });
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Sem conexão com o servidor. Tente de novo.');
    expect(chamadasA(api.f, POSTA)).toBe(2);
    expect(corpoEnviado(api.f, POSTA)).toEqual({ horario: 'saiu_do_local', em: new Date(quando('18h52')).toISOString() });
    expect(screen.getByText(LINHA)).toBeInTheDocument();
  });

  it('a resposta do apagar se perde mas nada foi apagado: a linha fica, sem aviso de apagado', async () => {
    const api = await tocar();
    const janela = await ajustar(api, { [APAGA]: 'rede', [POSTA]: { status: 400, corpo: { erro: 'Este horário já foi registrado.' } } });
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Sem conexão com o servidor. Tente de novo.');
    expect(screen.queryByText(APAGADO)).not.toBeInTheDocument();
    expect(screen.getByText(LINHA)).toBeInTheDocument();
  });

  it('o apagar recusado pela API não regrava nada', async () => {
    const api = await tocar();
    const janela = await ajustar(api, { [APAGA]: { status: 409, corpo: { erro: 'Só o último horário se desfaz.' } } });
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Só o último horário se desfaz.');
    expect(chamadasA(api.f, POSTA)).toBe(1);
  });
});

describe('o "Desfazer" depois que outra pessoa mexeu no horário', () => {
  /** A releitura (aqui, a da volta à aba) traz o que outra pessoa gravou. */
  async function outraPessoa(api: Awaited<ReturnType<typeof tocar>>, o: Ocorrencia) {
    api.rotas['GET /api/ocorrencias/servico'] = { status: 200, corpo: doChefe(o) };
    const antes = chamadasA(api.f, 'GET /api/ocorrencias/servico');
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() => expect(chamadasA(api.f, 'GET /api/ocorrencias/servico')).toBeGreaterThan(antes));
    focusManager.setFocused(undefined);
  }

  it.each([
    ['marcou um horário depois', { saiu_do_local: quando('18h52'), chegou_ao_hospital: quando('18h52') }],
    ['mudou a hora do mesmo horário', { saiu_do_local: quando('18h45') }],
    ['desfez o horário', {}],
  ])('some a linha do toque quando outra pessoa %s', async (_, tempos) => {
    const api = await tocar();
    await outraPessoa(api, marcada(tempos));
    await waitFor(() => expect(screen.queryByText(LINHA)).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Desfazer' })).not.toBeInTheDocument();
    // no lugar dela volta a fase
    expect(screen.getByText(/desde \d{2}h\d{2}\./)).toBeInTheDocument();
  });

  it('com a janela de ajuste aberta, salvar não apaga o que a outra pessoa gravou', async () => {
    const api = await tocar();
    await userEvent.click(screen.getByRole('button', { name: 'Ajustar hora' }));
    const janela = await screen.findByRole('dialog', { name: 'Ajustar hora' });
    await outraPessoa(api, marcada({ saiu_do_local: quando('18h45') }));
    await userEvent.click(within(janela).getByRole('button', { name: 'Salvar hora' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Este horário mudou depois do seu toque. Feche e confira.');
    expect(chamadasA(api.f, APAGA)).toBe(0);
  });
});

describe('as outras abas do chefe', () => {
  it('"Todas" lista as abertas, marca a da guarnição e abre qualquer uma só para ler, com "Assumir o despacho"', async () => {
    abrirNoCelular(doChefe());
    await screen.findByRole('heading', { level: 2, name: 'Incêndio em residência' });
    await aba('Todas');
    expect(screen.getByRole('button', { name: 'Assumir o despacho' })).toBeInTheDocument();
    const lista = screen.getByRole('list', { name: 'Ocorrências do serviço' });
    expect(within(lista).getAllByRole('button')).toHaveLength(2);
    expect(within(lista).getByRole('button', { name: /Incêndio em residência/ })).toHaveTextContent('Sua guarnição');
    expect(within(lista).getByRole('button', { name: /Incêndio em vegetação/ })).not.toHaveTextContent('Sua guarnição');
    await userEvent.click(within(lista).getByRole('button', { name: /Incêndio em residência/ }));
    // mesmo a dele: aqui é só leitura
    expect(await screen.findByRole('heading', { level: 3, name: /Guarnições empenhadas/ })).toBeInTheDocument();
    for (const nome of ['Atualizar andamento', 'Finalizar', 'Editar', 'Empenhar', /Saiu do local/]) expect(screen.queryByRole('button', { name: nome })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Todas as ocorrências' }));
    expect(await screen.findByRole('list', { name: 'Ocorrências do serviço' })).toBeInTheDocument();
  });

  it('"Todas": a ocorrência de outra guarnição vem sem as vítimas e a linha diz "Omitido" (nunca "Nenhuma")', async () => {
    const omitida: Ocorrencia = { ...ACIONADA, pode: PODE_NADA, numeroDeVitimas: null, estadoDasVitimas: null, vitimasOmitidas: true };
    abrirNoCelular(doChefe(minha(), { ocorrencias: [omitida, minha(), { ...FINALIZADA, pode: PODE_NADA }] }));
    await screen.findByRole('heading', { level: 2, name: 'Incêndio em residência' });
    await aba('Todas');
    await userEvent.click(within(screen.getByRole('list', { name: 'Ocorrências do serviço' })).getByRole('button', { name: /Incêndio em vegetação/ }));
    const linha = (await screen.findByText('Vítimas')).closest('div')!;
    expect(linha).toHaveTextContent('Omitido');
    expect(linha).not.toHaveTextContent('Nenhuma');
  });

  it('"Guarnição" mostra quem está escalado; empenhada, não se baixa', async () => {
    abrirNoCelular(doChefe());
    await screen.findByRole('heading', { level: 2, name: 'Incêndio em residência' });
    await aba('Guarnição');
    expect(screen.getByRole('list', { name: 'Quem está na guarnição' })).toHaveTextContent('Motorista SD VIANA');
    expect(screen.getByRole('button', { name: 'Baixar a guarnição' })).toBeDisabled();
    expect(screen.getByText('Não dá para baixar com a guarnição empenhada.')).toBeInTheDocument();
  });

  it('disponível, baixa com o motivo; baixada, volta ao serviço', async () => {
    const api = abrirNoCelular(livre(), {
      'POST /api/guarnicoes/gu-abt101/baixa': { status: 200, corpo: { id: 'gu-abt101' } },
      'POST /api/guarnicoes/gu-abt101/voltou': { status: 200, corpo: { id: 'gu-abt101' } },
    });
    await screen.findByRole('heading', { name: 'ABT 101 disponível' });
    await aba('Guarnição');
    await userEvent.click(screen.getByRole('button', { name: 'Baixar a guarnição' }));
    const janela = await screen.findByRole('dialog', { name: 'Baixar a ABT 101' });
    await userEvent.type(within(janela).getByLabelText('Motivo'), 'Pane elétrica');
    const s = livre();
    api.rotas['GET /api/ocorrencias/servico'] = { status: 200, corpo: { ...s, guarnicoes: s.guarnicoes.map((g) => (g.id === ABT101.id ? { ...g, situacao: { tipo: 'indisponivel', motivo: 'Baixada: Pane elétrica' }, baixa: { motivo: 'Pane elétrica', desde: quando('18h52'), previsaoDeVolta: null } } : g)) } };
    await userEvent.click(within(janela).getByRole('button', { name: 'Baixar guarnição' }));
    expect(await screen.findByText('Pane elétrica, desde 18h52.')).toBeInTheDocument();
    const voltou = screen.getByRole('button', { name: 'Voltou ao serviço' });
    await userEvent.click(voltou);
    await waitFor(() => expect(chamadasA(api.f, 'POST /api/guarnicoes/gu-abt101/voltou')).toBe(1));
    // o toque duplo não grava de novo: o botão fica desligado enquanto grava e uns 2 s depois
    expect(voltou).toBeDisabled();
    await userEvent.click(voltou);
    expect(chamadasA(api.f, 'POST /api/guarnicoes/gu-abt101/voltou')).toBe(1);
    await waitFor(() => expect(voltou).toBeEnabled(), { timeout: 3500 });
  });
});

describe('no computador', () => {
  it('o chefe vê o serviço em colunas, com os horários só da guarnição dele, o zero primeiro', async () => {
    apiDeOcorrencias(doChefe(minha({ saiu_do_quartel: quando('17h36'), chegou_ao_local: quando('17h51'), saiu_do_local: quando('18h40') })), {}, CHEFE);
    abrir('/ocorrencias');
    await userEvent.click(await screen.findByRole('button', { name: /Incêndio em residência/ }));
    const detalhe = await screen.findByRole('complementary', { name: 'Detalhe da ocorrência' });
    expect(within(detalhe).getAllByRole('button', { name: /, ABT 101$/ }).map((b) => b.textContent)).toEqual(['Chegou no zero', 'Chegou ao hospital']);
    expect(within(detalhe).queryByRole('button', { name: /, AR 102$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nova ocorrência' })).not.toBeInTheDocument();
  });
});

// A tela do despachante, as guarnições do dia e a vista de quem está de serviço e não despacha (6.210.2), com a API de mentira.
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Ocorrencia } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MODULOS, moduloDoEndereco, cartaDoEndereco } from '@/lib/modulos';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO } from './apoio';
import {
  ABT101, ACIONADA, apiDeOcorrencias, DE_SERVICO, DESPACHANTE, doDia, EM_ANDAMENTO, empenho, FINALIZADA, GUARNICOES, noCelular, noDiaDoServico, PODE_NADA, quando, servico, SOLDADO,
} from './apoio-ocorrencias';

noDiaDoServico();
afterEach(() => {
  vi.useRealTimers();
});

const coluna = (nome: string) => screen.findByRole('region', { name: nome });
const abrirDetalhe = async (titulo: string | RegExp) => {
  await userEvent.click(await screen.findByRole('button', { name: titulo }));
  return screen.findByRole('complementary', { name: 'Detalhe da ocorrência' });
};

describe('a tela do despachante', () => {
  it('mostra os cartões em três colunas por estado, com a contagem e o aviso de quem não tem guarnição', async () => {
    apiDeOcorrencias();
    abrir('/ocorrencias');
    const acionadas = await coluna('Acionadas');
    expect(within(acionadas).getByRole('heading', { name: 'Acionadas 1' })).toBeInTheDocument();
    expect(within(acionadas).getByRole('button', { name: /Incêndio em vegetação/ })).toHaveTextContent('Sem guarnição empenhada');
    const andamento = await coluna('Em andamento');
    const cartao = within(andamento).getByRole('button', { name: /Incêndio em residência/ });
    expect(cartao).toHaveTextContent('17h32');
    expect(cartao).toHaveTextContent('1ª SB');
    expect(cartao).toHaveTextContent('ABT 101 no local');
    expect(cartao).toHaveTextContent('AR 102 no hospital');
    expect(within(await coluna('Finalizadas neste serviço')).getByRole('button', { name: /Atendimento pré-hospitalar/ })).toHaveTextContent('Trote, às 14h15');
    expect(screen.getByText('Despachando: SD LEMOS, pela escala')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova ocorrência' })).toBeInTheDocument();
  });

  it('filtra pela SB, com a contagem das abertas em cada botão', async () => {
    apiDeOcorrencias();
    abrir('/ocorrencias');
    const filtro = await screen.findByRole('group', { name: 'SB' });
    expect(within(filtro).getByRole('button', { name: 'Todas 2' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(filtro).getByRole('button', { name: '1ª SB 2' })).toBeInTheDocument();
    await userEvent.click(within(filtro).getByRole('button', { name: '2ª SB' }));
    expect(screen.queryByRole('button', { name: /Incêndio em residência/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Atendimento pré-hospitalar/ })).toBeInTheDocument();
  });

  it('o detalhe começa pelas guarnições e pelo andamento, o mais novo primeiro, e deixa o acionamento para o fim', async () => {
    apiDeOcorrencias();
    abrir('/ocorrencias');
    const detalhe = await abrirDetalhe(/Incêndio em residência/);
    expect(within(detalhe).getByRole('heading', { level: 2, name: 'Incêndio em residência' })).toBeInTheDocument();
    expect(within(detalhe).getByText('Incêndio › Incêndio em edificação › Incêndio em residência')).toBeInTheDocument();
    expect(within(detalhe).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Guarnições empenhadas 2', 'Andamento 2', 'Acionamento']);
    const andamento = within(detalhe).getByRole('region', { name: 'Andamento' });
    expect(andamento.textContent!.indexOf('18h25')).toBeLessThan(andamento.textContent!.indexOf('17h55'));
    // o hospital só aparece no trilho de quem foi para lá
    const [abt, ar] = within(detalhe).getAllByRole('list', { name: /^Horários da/ });
    expect(abt).not.toHaveTextContent('No hospital');
    expect(ar).toHaveTextContent('No hospital 18h36');
  });

  it('marca um horário da guarnição com a hora de agora e deixa desfazer', async () => {
    // a resposta traz o horário gravado, como a API
    const [abt101, ar102] = EM_ANDAMENTO.empenhos;
    const marcada = { ...EM_ANDAMENTO, empenhos: [{ ...abt101!, tempos: { ...abt101!.tempos, saiu_do_local: quando('18h52') }, proximos: ['chegou_ao_hospital' as const, 'chegou_no_zero' as const] }, ar102!] };
    const { f, rotas } = apiDeOcorrencias(servico(), {
      'POST /api/empenhos/e-abt101/horarios': { status: 200, corpo: marcada },
      'DELETE /api/empenhos/e-abt101/horarios/saiu_do_local': { status: 200, corpo: EM_ANDAMENTO },
    });
    abrir('/ocorrencias');
    const detalhe = await abrirDetalhe(/Incêndio em residência/);
    rotas['GET /api/ocorrencias/servico'] = { status: 200, corpo: servico({ ocorrencias: [ACIONADA, marcada, FINALIZADA] }) };
    await userEvent.click(within(detalhe).getByRole('button', { name: 'Saiu do local, ABT 101' }));
    const corpo = corpoEnviado(f, 'POST /api/empenhos/e-abt101/horarios') as { horario: string; em: string };
    expect(corpo.horario).toBe('saiu_do_local');
    expect(Math.abs(Date.parse(corpo.em) - Date.now())).toBeLessThan(60_000);
    // o "Desfazer" e o "Ajustar hora" ficam no cartão da guarnição, logo abaixo do trilho
    const toque = await within(detalhe).findByRole('status');
    expect(toque).toHaveTextContent(/Saiu do local às \d{2}h\d{2}\./);
    expect(within(toque).getByRole('button', { name: 'Ajustar hora' })).toBeInTheDocument();
    // o toque duplo não grava o horário seguinte
    expect(within(detalhe).getByRole('button', { name: 'Chegou no zero, ABT 101' })).toBeDisabled();
    await userEvent.click(within(toque).getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/empenhos/e-abt101/horarios/saiu_do_local')).toBe(1));
  });

  it('relê o serviço sozinha a cada 10 segundos e mostra o que outra pessoa gravou', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date(quando('18h52')) });
    const api = apiDeOcorrencias();
    abrir('/ocorrencias');
    await screen.findByRole('button', { name: /Incêndio em residência/ });
    const antes = chamadasA(api.f, 'GET /api/ocorrencias/servico');
    api.rotas['GET /api/ocorrencias/servico'] = { status: 200, corpo: servico({ versao: 'v2', ocorrencias: [{ ...ACIONADA, relato: 'Agora com fumaça preta.' }] }) };
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    expect(await screen.findByText('Agora com fumaça preta.')).toBeInTheDocument();
    expect(chamadasA(api.f, 'GET /api/ocorrencias/servico')).toBeGreaterThan(antes);
  });

  it('diz o que houve quando o serviço não carrega', async () => {
    apiDeOcorrencias(servico(), { 'GET /api/ocorrencias/servico': { status: 500, corpo: { erro: 'O banco não respondeu.' } } });
    abrir('/ocorrencias');
    expect(await screen.findByRole('alert', {}, { timeout: 15_000 })).toHaveTextContent('O banco não respondeu.');
  }, 30_000);
});

describe('quem está de serviço e não despacha', () => {
  const soLeitura = (o: Ocorrencia): Ocorrencia => ({ ...o, pode: PODE_NADA, empenhos: o.empenhos.map((e) => ({ ...e, podeMarcar: false, podeAjustar: false })) });
  const semDespacho = () => servico({ eu: DE_SERVICO, ocorrencias: [ACIONADA, EM_ANDAMENTO, FINALIZADA].map(soLeitura), guarnicoes: GUARNICOES.map((g) => ({ ...g, podeBaixar: false })) });

  it('Assumir o despacho: a janela abre com o foco em "Cancelar"; se falhar, o erro aparece dentro dela e ela fica aberta; o toque duplo grava uma vez só', async () => {
    let liberar!: () => void;
    const espera = new Promise<void>((r) => (liberar = r));
    const api = apiDeOcorrencias(semDespacho(), { 'POST /api/ocorrencias/despacho/assumir': { status: 403, corpo: { erro: 'Só quem está de serviço assume o despacho.' }, espera } });
    abrir('/ocorrencias');
    await userEvent.click(await screen.findByRole('button', { name: 'Assumir o despacho' }));
    const janela = await screen.findByRole('dialog', { name: 'Assumir o despacho até as 08h?' });
    await waitFor(() => expect(within(janela).getByRole('button', { name: 'Cancelar' })).toHaveFocus());
    const assumir = within(janela).getByRole('button', { name: 'Assumir' });
    await userEvent.dblClick(assumir);
    liberar();
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Só quem está de serviço assume o despacho.');
    expect(screen.getByRole('dialog', { name: 'Assumir o despacho até as 08h?' })).toBeInTheDocument();
    expect(chamadasA(api.f, 'POST /api/ocorrencias/despacho/assumir')).toBe(1);
    // fechar e abrir de novo não traz o erro de antes
    await userEvent.click(within(janela).getByRole('button', { name: 'Cancelar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Assumir o despacho' }));
    expect(within(await screen.findByRole('dialog', { name: 'Assumir o despacho até as 08h?' })).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('vê as ocorrências sem os botões de mudar, com "Assumir o despacho"; ao assumir, os botões aparecem', async () => {
    const api = apiDeOcorrencias(semDespacho(), { 'POST /api/ocorrencias/despacho/assumir': { status: 200, corpo: { ...DESPACHANTE, por: 'assumido' } } });
    abrir('/ocorrencias');
    const detalhe = await abrirDetalhe(/Incêndio em residência/);
    expect(screen.queryByRole('button', { name: 'Nova ocorrência' })).not.toBeInTheDocument();
    for (const nome of ['Atualizar andamento', 'Finalizar', 'Empenhar', 'Editar', /Saiu do local/]) expect(within(detalhe).queryByRole('button', { name: nome })).not.toBeInTheDocument();
    expect(screen.getByText('Você está de serviço e não está despachando.')).toBeInTheDocument();
    api.rotas['GET /api/ocorrencias/servico'] = { status: 200, corpo: servico({ eu: { ...DESPACHANTE, por: 'assumido' } }) };
    // pede confirmação: cancelar não assume
    await userEvent.click(screen.getByRole('button', { name: 'Assumir o despacho' }));
    const confirmacao = await screen.findByRole('dialog', { name: 'Assumir o despacho até as 08h?' });
    expect(confirmacao).toHaveTextContent('Você passa a registrar e empenhar ocorrências do grupamento até o fim deste serviço.');
    await userEvent.click(within(confirmacao).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Assumir o despacho até as 08h?' })).not.toBeInTheDocument());
    expect(chamadasA(api.f, 'POST /api/ocorrencias/despacho/assumir')).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Assumir o despacho' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Assumir o despacho até as 08h?' })).getByRole('button', { name: 'Assumir' }));
    await waitFor(() => expect(chamadasA(api.f, 'POST /api/ocorrencias/despacho/assumir')).toBe(1));
    expect(await screen.findByRole('button', { name: 'Nova ocorrência' })).toBeInTheDocument();
    expect(await within(detalhe).findByRole('button', { name: 'Atualizar andamento' })).toBeInTheDocument();
    expect(screen.getByText('Você assumiu o despacho até as 08h')).toBeInTheDocument();
  });

  it('quem não tem o que ver recebe a tela vazia, sem botões', async () => {
    apiDeOcorrencias(servico({ eu: { despacha: false, por: null, podeAssumir: false, unidadeSugeridaId: null }, ocorrencias: [], guarnicoes: [] }));
    abrir('/ocorrencias');
    expect(await screen.findByText('Nenhuma ocorrência para você ver agora.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nova ocorrência' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Assumir o despacho' })).not.toBeInTheDocument();
  });
});

describe('empenhar uma guarnição', () => {
  const api = () =>
    apiDeOcorrencias(servico(), {
      'POST /api/ocorrencias/o-acionada/empenhos': { status: 201, corpo: ACIONADA },
    });
  const abrirEmpenho = async () => {
    const detalhe = await abrirDetalhe(/Incêndio em vegetação/);
    await userEvent.click(within(detalhe).getByRole('button', { name: 'Empenhar' }));
    return screen.findByRole('dialog', { name: 'Empenhar guarnição' });
  };
  const linha = (janela: HTMLElement, viatura: string) => within(janela).getByRole('listitem', { name: viatura });

  it('lista primeiro as da SB da ocorrência, depois as outras, e diz por que alguma não entra', async () => {
    api();
    abrir('/ocorrencias');
    const janela = await abrirEmpenho();
    const [daSb, outras] = within(janela).getAllByRole('list');
    expect(daSb).toHaveAccessibleName('Da 1ª SB');
    expect(within(daSb!).getAllByRole('listitem').map((li) => li.getAttribute('aria-label'))).toEqual(['ABT 101', 'AR 102', 'ABS 103', 'AT 105']);
    expect(outras).toHaveAccessibleName('Das outras SBs');
    expect(within(linha(janela, 'ABS 103')).getByRole('button', { name: 'Empenhar ABS 103' })).toBeInTheDocument();
    expect(within(linha(janela, 'AT 105')).queryByRole('button')).not.toBeInTheDocument();
    expect(linha(janela, 'AT 105')).toHaveTextContent('Sem ninguém escalado agora.');
    expect(within(linha(janela, 'ABT 101')).queryByRole('button')).not.toBeInTheDocument();
    expect(linha(janela, 'ABT 101')).toHaveTextContent('no local desde 17h51');
    expect(within(linha(janela, 'ABT 401')).queryByRole('button')).not.toBeInTheDocument();
    expect(linha(janela, 'ABT 401')).toHaveTextContent('Baixada: Pane na bomba');
  });

  it('empenha a disponível; na que está voltando, "Desviar para cá" leva o empenho aberto', async () => {
    const { f } = api();
    abrir('/ocorrencias');
    let janela = await abrirEmpenho();
    await userEvent.click(within(linha(janela, 'ABS 103')).getByRole('button', { name: 'Empenhar ABS 103' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias/o-acionada/empenhos')).toBe(1));
    expect(corpoEnviado(f, 'POST /api/ocorrencias/o-acionada/empenhos')).toEqual({ guarnicaoId: 'gu-abs103', id: expect.any(String) });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    janela = await abrirEmpenho();
    await userEvent.click(within(linha(janela, 'ABT 501')).getByRole('button', { name: 'Desviar para cá: ABT 501' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias/o-acionada/empenhos')).toBe(2));
    expect(corpoEnviado(f, 'POST /api/ocorrencias/o-acionada/empenhos')).toEqual({ guarnicaoId: 'gu-abt501', desviarDe: 'e-abt501', id: expect.any(String) });
  });

  it('a que já está na ocorrência aparece sem botão, com o motivo', async () => {
    apiDeOcorrencias();
    abrir('/ocorrencias');
    const detalhe = await abrirDetalhe(/Incêndio em residência/);
    await userEvent.click(within(detalhe).getByRole('button', { name: 'Empenhar' }));
    const janela = await screen.findByRole('dialog', { name: 'Empenhar guarnição' });
    expect(linha(janela, 'ABT 101')).toHaveTextContent('Já está nesta ocorrência');
    expect(within(linha(janela, 'ABT 101')).queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('as guarnições do dia', () => {
  const card = (viatura: string) => screen.getByRole('listitem', { name: viatura });

  it('mostra disponível, empenhada com a ocorrência e a fase, e indisponível com o motivo, com o telefone funcional', async () => {
    apiDeOcorrencias();
    abrir('/ocorrencias/guarnicoes');
    expect(await screen.findByRole('heading', { level: 1, name: 'Guarnições do dia' })).toBeInTheDocument();
    await screen.findByRole('region', { name: '1ª SB' });
    expect(card('ABS 103')).toHaveTextContent('Disponível');
    expect(card('ABT 101')).toHaveTextContent('Empenhada');
    expect(card('ABT 101')).toHaveTextContent('Incêndio em residência, Caruaru');
    expect(card('ABT 101')).toHaveTextContent('no local desde 17h51');
    // a ocorrência que não está na lista da pessoa: fica a natureza, que o painel traz
    expect(card('ABT 501')).toHaveTextContent('Salvamento');
    expect(card('AT 105')).toHaveTextContent('Indisponível');
    expect(card('AT 105')).toHaveTextContent('Sem ninguém escalado agora.');
    expect(card('ABT 401')).toHaveTextContent('Baixada');
    expect(card('ABT 401')).toHaveTextContent('Pane na bomba, desde 16h10. Volta prevista às 21h00.');
    expect(card('ABS 103')).toHaveTextContent('2º SGT BARRETO Chefe SD VIANA Motorista e mais 1');
    expect(within(card('ABS 103')).getByRole('link', { name: 'Ligar para a ABS 103' })).toHaveAttribute('href', 'tel:+5581900000101');
    expect(within(card('ABS 103')).getByRole('link', { name: 'Mandar mensagem para a ABS 103' })).toHaveAttribute('href', 'https://wa.me/5581900000101');
    expect(screen.getByRole('group', { name: 'Guarnições agora' })).toHaveTextContent('2 disponíveis 3 empenhadas 2 indisponíveis');
  });

  it('a baixada volta ao serviço; a disponível se baixa com o motivo', async () => {
    const api = apiDeOcorrencias(servico(), {
      'POST /api/guarnicoes/gu-abt401/voltou': { status: 200, corpo: { id: 'gu-abt401' } },
      'POST /api/guarnicoes/gu-abs103/baixa': { status: 200, corpo: { id: 'gu-abs103' } },
    });
    abrir('/ocorrencias/guarnicoes');
    await screen.findByRole('region', { name: '1ª SB' });
    const voltou = within(card('ABT 401')).getByRole('button', { name: 'Voltou ao serviço' });
    await userEvent.click(voltou);
    await waitFor(() => expect(chamadasA(api.f, 'POST /api/guarnicoes/gu-abt401/voltou')).toBe(1));
    // o toque duplo não grava de novo: o botão fica desligado enquanto grava e uns 2 s depois
    expect(voltou).toBeDisabled();
    await userEvent.click(voltou);
    expect(chamadasA(api.f, 'POST /api/guarnicoes/gu-abt401/voltou')).toBe(1);
    await waitFor(() => expect(voltou).toBeEnabled(), { timeout: 3500 });
    await userEvent.click(within(card('ABS 103')).getByRole('button', { name: 'Baixar a ABS 103' }));
    const janela = await screen.findByRole('dialog', { name: 'Baixar a ABS 103' });
    await userEvent.click(within(janela).getByRole('button', { name: 'Baixar guarnição' }));
    expect(within(janela).getByRole('alert')).toHaveTextContent('Diga o motivo.');
    await userEvent.type(within(janela).getByLabelText('Motivo'), 'Abastecimento');
    await userEvent.click(within(janela).getByRole('button', { name: 'Baixar guarnição' }));
    await waitFor(() => expect(chamadasA(api.f, 'POST /api/guarnicoes/gu-abs103/baixa')).toBe(1));
    expect(corpoEnviado(api.f, 'POST /api/guarnicoes/gu-abs103/baixa')).toEqual({ motivo: 'Abastecimento', previsaoDeVolta: null });
  });

  it('a tela muda sozinha quando a guarnição chega no zero em outro aparelho', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date(quando('18h52')) });
    const api = apiDeOcorrencias();
    abrir('/ocorrencias/guarnicoes');
    await screen.findByRole('region', { name: '1ª SB' });
    api.rotas['GET /api/ocorrencias/servico'] = {
      status: 200,
      corpo: servico({ versao: 'v2', guarnicoes: [doDia(ABT101)], ocorrencias: [{ ...EM_ANDAMENTO, empenhos: [empenho('e-abt101', ABT101, quando('17h34'), { chegou_no_zero: quando('19h00') })] }] }),
    };
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    await waitFor(() => expect(card('ABT 101')).toHaveTextContent('Disponível'));
  });
});

describe('a carta e o menu do módulo', () => {
  const modulo = () => MODULOS.find((m) => m.id === 'ocorrencias')!;
  const nomes = (eu: typeof EU_EXEMPLO) => modulo().itens.map((b) => b.filter((i) => !i.ve || i.ve({ ...eu, unidade: eu.unidades[0]! })).map((i) => [i.nome, i.para])).filter((b) => b.length);

  it('o endereço é do módulo, e a entrada não conta acesso (a carta não está no banco)', () => {
    expect(moduloDoEndereco('/ocorrencias/guarnicoes', {})?.id).toBe('ocorrencias');
    expect(cartaDoEndereco('/ocorrencias', {})).toBeNull();
    expect(modulo().rota).toBe('/ocorrencias');
  });

  it('o soldado vê o serviço; as listas são de quem cuida', () => {
    expect(modulo().ve(SOLDADO)).toBe(true);
    // o serviço e os números (6.210.4) são de todos; as listas, de quem cuida
    expect(nomes(SOLDADO)).toEqual([
      [['Ocorrências', '/ocorrencias'], ['Guarnições do dia', '/ocorrencias/guarnicoes'], ['Mapa', '/ocorrencias/mapa']],
      [['Tabela', '/ocorrencias/tabela'], ['Histórico', '/ocorrencias/historico'], ['Espelho do Mapa', '/ocorrencias/espelho'], ['Incêndios florestais', '/ocorrencias/incendios-florestais']],
    ]);
    const gestor = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] };
    expect(nomes(gestor)[2]).toEqual([['Quem despacha', '/ocorrencias/quem-despacha'], ['Área de atendimento', '/ocorrencias/area-de-atendimento']]);
    const admin = { ...EU_EXEMPLO, papeis: [{ papel: 'administrador' as const, unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }] };
    expect(nomes(admin)[2]!.map((i) => i[0])).toEqual(['Quem despacha', 'Classificação', 'Motivos de finalização', 'Área de atendimento']);
  });

  it('a tela inicial tem a carta Ocorrências', async () => {
    apiDeOcorrencias();
    abrir('/');
    expect(await screen.findByRole('link', { name: /^Ocorrências/ }, { timeout: 10_000 })).toHaveAttribute('href', '/ocorrencias');
  });
});

describe('a ajuda do módulo', () => {
  const AJUDA = [{ chave: 'ocorrencias', rotulo: 'Ocorrências', texto: 'Para registrar, bastam a natureza e a cidade.', origem: 'inicial', deQuem: null }];

  it('o "?" ao lado do título abre o texto, nas ocorrências e nas guarnições do dia', async () => {
    apiDeOcorrencias(servico(), { 'GET /api/unidades/u-1sb/ajuda': { status: 200, corpo: AJUDA } });
    const router = abrir('/ocorrencias');
    await userEvent.click(await screen.findByRole('button', { name: 'Ajuda: Ocorrências' }));
    expect(await screen.findByRole('dialog', { name: 'Ajuda: Ocorrências' })).toHaveTextContent('Para registrar, bastam a natureza e a cidade.');
    await act(() => router.navigate({ to: '/ocorrencias/guarnicoes' }));
    expect(await screen.findByRole('button', { name: 'Ajuda: Ocorrências' })).toBeInTheDocument();
  });
});

describe('o menu do módulo', () => {
  it('"Ocorrências" continua marcada com uma ocorrência aberta (o endereço leva o id dela)', async () => {
    apiDeOcorrencias();
    abrir('/ocorrencias?ocorrencia=o-andamento');
    await screen.findByRole('complementary', { name: 'Detalhe da ocorrência' });
    const menu = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(within(menu).getByRole('link', { name: 'Ocorrências' })).toHaveAttribute('aria-current', 'page');
    expect(within(menu).getByRole('link', { name: 'Guarnições do dia' })).not.toHaveAttribute('aria-current');
  });
});

describe('o despachante no celular', () => {
  it('as colunas viram abas com a contagem; o detalhe ocupa a tela e o formulário abre por cima dele', async () => {
    noCelular();
    const { f } = apiDeOcorrencias(servico(), { 'POST /api/ocorrencias/o-andamento/andamentos': { status: 200, corpo: EM_ANDAMENTO } });
    abrir('/ocorrencias');
    const abas = await screen.findByRole('tablist', { name: 'Estado' });
    expect(within(abas).getByRole('tab', { name: 'Acionadas 1' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: 'Nova ocorrência' })).toBeInTheDocument();
    await userEvent.click(within(abas).getByRole('tab', { name: 'Em andamento 1' }));
    await userEvent.click(screen.getByRole('button', { name: /Incêndio em residência/ }));
    const detalhe = await screen.findByRole('dialog', { name: 'Detalhe da ocorrência' });
    await userEvent.click(within(detalhe).getByRole('button', { name: 'Atualizar andamento' }));
    const janela = await screen.findByRole('dialog', { name: 'Atualizar andamento' });
    await userEvent.type(within(janela).getByLabelText('Situação constatada no local'), 'Fogo controlado.');
    await userEvent.click(within(janela).getByRole('button', { name: 'Registrar andamento' }));
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias/o-andamento/andamentos')).toBe(1));
    // o detalhe continua aberto, e o "Ocorrências" volta à lista
    const aberto = await screen.findByRole('dialog', { name: 'Detalhe da ocorrência' });
    await userEvent.click(within(aberto).getByRole('button', { name: 'Ocorrências' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('tab', { name: 'Em andamento 1' })).toHaveAttribute('aria-selected', 'true');
  });
});

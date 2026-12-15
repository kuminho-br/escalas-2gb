// A Tabela e o Histórico, o Espelho do Mapa e os Incêndios florestais (6.210.4), com a API de mentira. Nomes, viaturas e números inventados; o dia de serviço é 14/12/2026.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LAYOUT_DO_ESPELHO, type EspelhoDoMapa, type IncendiosFlorestais, type Ocorrencia, type TabelaDeOcorrencias } from 'contratos';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MODULOS } from '@/lib/modulos';
import { MSG_DIA_ENCERRADO } from '@/componentes/ocorrencias/TabelaEHistorico';
import { abrir, chamadasA } from './apoio';
import { ACIONADA, ABT201, apiDeOcorrencias, EM_ANDAMENTO, empenho, FINALIZADA, noCelular, noDiaDoServico, ocorrencia, PODE_NADA, quando, servico } from './apoio-ocorrencias';

noDiaDoServico();

const ANULADA = ocorrencia({
  id: 'o-anulada', estado: 'finalizada', acionadaEm: quando('11h50'), natureza: { id: 'n-aph', nome: 'Atendimento pré-hospitalar' }, grupo: { id: 'g-tran', nome: 'Acidente de trânsito' },
  subgrupo: { id: 's-moto', nome: 'Queda de moto', pedeArea: false },
  encerramento: { encerradaEm: quando('11h58'), motivo: { id: 'm-anulada', nome: 'Anulada', contaNoMapa: 'nao_conta' }, resumoFinal: null, danosMateriais: null, houveApoio: null, apoioQuais: null, causaProvavel: null, situacaoDoLocal: null, avcb: null, areaAtingida: null, areaUnidade: null, finalizadaPor: 'SD LEMOS' },
  pode: PODE_NADA,
});
const COM_AREA = ocorrencia({
  id: 'o-area', estado: 'finalizada', acionadaEm: quando('15h27'), grupo: { id: 'g-veg', nome: 'Incêndio em vegetação' }, subgrupo: { id: 's-terreno', nome: 'Incêndio em terreno baldio', pedeArea: true },
  empenhos: [empenho('e-area', ABT201, quando('15h30'), { chegou_ao_local: quando('15h40'), saiu_do_local: quando('16h26'), chegou_no_zero: quando('16h50') })],
  encerramento: { encerradaEm: quando('16h50'), motivo: { id: 'm-atendida', nome: 'Atendida', contaNoMapa: 'pela_natureza' }, resumoFinal: null, danosMateriais: null, houveApoio: null, apoioQuais: null, causaProvavel: null, situacaoDoLocal: null, avcb: null, areaAtingida: 300, areaUnidade: 'm2', finalizadaPor: 'SD AMORIM' },
  pode: PODE_NADA,
});
const DO_DIA: Ocorrencia[] = [ACIONADA, EM_ANDAMENTO, COM_AREA, FINALIZADA, ANULADA];
const tabela = (extra: Partial<TabelaDeOcorrencias> = {}): TabelaDeOcorrencias => ({
  dia: '2026-12-14', emAndamento: true, ocorrencias: DO_DIA, contagens: { todas: 5, acionada: 1, em_andamento: 1, finalizada: 2, anulada: 1 }, ...extra,
});
const ROTA_DA_TABELA = 'GET /api/ocorrencias/tabela';
const pedidos = (f: ReturnType<typeof apiDeOcorrencias>['f']) => f.mock.calls.map(([e]) => String(typeof e === 'string' ? e : e instanceof URL ? e.href : (e as Request).url));
const pedidosA = (f: ReturnType<typeof apiDeOcorrencias>['f'], parte: string) => pedidos(f).filter((u) => u.includes(parte));

describe('a Tabela e o Histórico', () => {
  it('lista uma linha por ocorrência, da mais recente para a mais antiga, com a hora, o turno, o estado e o despachante', async () => {
    apiDeOcorrencias(servico(), { [ROTA_DA_TABELA]: { status: 200, corpo: tabela() } });
    abrir('/ocorrencias/tabela');
    expect(await screen.findByRole('heading', { name: 'Tabela' })).toBeInTheDocument();
    const linhas = (await screen.findAllByRole('row')).slice(1);
    expect(linhas).toHaveLength(5);
    expect(linhas[0]).toHaveTextContent('18h48');
    expect(linhas[0]).toHaveTextContent('1º turno');
    expect(linhas[0]).toHaveTextContent('Acionada');
    expect(linhas[0]).toHaveTextContent('Nenhuma');
    expect(linhas[1]).toHaveTextContent('ABT 101, AR 102');
    expect(linhas[1]).toHaveTextContent('SD LEMOS');
    expect(linhas[2]).toHaveTextContent('300 m² atingidos');
    expect(linhas[2]).toHaveTextContent('Atendida');
    expect(linhas[1]).toHaveTextContent('Aberta');
    expect(screen.queryByText(MSG_DIA_ENCERRADO)).not.toBeInTheDocument();
  });

  it('a anulada continua na lista, riscada e em cinza, com o selo próprio', async () => {
    apiDeOcorrencias(servico(), { [ROTA_DA_TABELA]: { status: 200, corpo: tabela() } });
    abrir('/ocorrencias/tabela');
    const linha = (await screen.findByRole('button', { name: /Queda de moto/ })).closest('tr')!;
    expect(within(linha).getByRole('button', { name: /Queda de moto/ })).toHaveClass('line-through');
    expect(linha).toHaveClass('text-apagado');
    // o selo cinza e o motivo na coluna do encerramento; nunca o selo verde de "Finalizada"
    expect(within(linha).getAllByText('Anulada')).toHaveLength(2);
    expect(within(linha).queryByText('Finalizada')).not.toBeInTheDocument();
  });

  it('filtra pelo estado, com a contagem de cada um, e pede o filtro à API', async () => {
    const { f } = apiDeOcorrencias(servico(), { [ROTA_DA_TABELA]: { status: 200, corpo: tabela() } });
    abrir('/ocorrencias/tabela');
    const grupo = await screen.findByRole('group', { name: 'Estado' });
    expect(await within(grupo).findByRole('button', { name: 'Todas 5' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(grupo).getByRole('button', { name: 'Anuladas 1' })).toBeInTheDocument();
    await userEvent.click(within(grupo).getByRole('button', { name: 'Em andamento 1' }));
    await waitFor(() => expect(pedidosA(f, '/api/ocorrencias/tabela').some((u) => u.includes('estado=em_andamento'))).toBe(true));
    expect(within(grupo).getByRole('button', { name: 'Em andamento 1' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('um dia anterior vira o Histórico, com a faixa de quem ainda corrige; voltar ao dia que corre tira a faixa', async () => {
    const { f, rotas } = apiDeOcorrencias(servico(), { [ROTA_DA_TABELA]: { status: 200, corpo: tabela() } });
    abrir('/ocorrencias/tabela');
    await screen.findByRole('heading', { name: 'Tabela' });
    rotas[ROTA_DA_TABELA] = { status: 200, corpo: tabela({ dia: '2026-12-13', emAndamento: false, ocorrencias: [COM_AREA], contagens: { todas: 1, acionada: 0, em_andamento: 0, finalizada: 1, anulada: 0 } }) };
    await userEvent.click(within(screen.getByRole('group', { name: 'Dia de serviço' })).getByRole('button', { name: '13/12' }));
    expect(await screen.findByRole('heading', { name: 'Histórico' })).toBeInTheDocument();
    expect(screen.getByText(MSG_DIA_ENCERRADO).textContent).toBe('Quem despacha e a guarnição empenhada corrigem a finalizada até as 08h seguintes à finalização; depois, só quem tem nível de acesso ou a competência Ocorrências.');
    expect(pedidosA(f, '/api/ocorrencias/tabela').some((u) => u.includes('dia=2026-12-13'))).toBe(true);
    await userEvent.click(within(screen.getByRole('group', { name: 'Dia de serviço' })).getByRole('button', { name: /14\/12/ }));
    expect(await screen.findByRole('heading', { name: 'Tabela' })).toBeInTheDocument();
    expect(screen.queryByText(MSG_DIA_ENCERRADO)).not.toBeInTheDocument();
  });

  it('no celular os filtros rolam com a tela (não ficam presos no alto, onde tomariam a tela toda)', async () => {
    noCelular();
    apiDeOcorrencias(servico(), { [ROTA_DA_TABELA]: { status: 200, corpo: tabela() } });
    abrir('/ocorrencias/tabela');
    const grupo = await screen.findByRole('group', { name: 'Estado' });
    expect(grupo.closest('[data-filtros]')).toBeNull();
    vi.unstubAllGlobals();
  });

  it('o item Histórico do menu abre no dia de serviço anterior', async () => {
    const { f } = apiDeOcorrencias(servico(), { [ROTA_DA_TABELA]: { status: 200, corpo: tabela({ dia: '2026-12-13', emAndamento: false, ocorrencias: [], contagens: { todas: 0, acionada: 0, em_andamento: 0, finalizada: 0, anulada: 0 } }) } });
    abrir('/ocorrencias/historico');
    expect(await screen.findByRole('heading', { name: 'Histórico' })).toBeInTheDocument();
    expect(await screen.findByText('Nenhuma ocorrência neste dia de serviço.')).toBeInTheDocument();
    expect(pedidosA(f, '/api/ocorrencias/tabela')[0]).toContain('dia=2026-12-13');
  });

  it('clicar na linha abre o detalhe da ocorrência, e o que a pessoa pode fazer vem da API', async () => {
    apiDeOcorrencias(servico(), { [ROTA_DA_TABELA]: { status: 200, corpo: tabela() } });
    abrir('/ocorrencias/tabela');
    await userEvent.click(await screen.findByRole('button', { name: /Incêndio em residência/ }));
    const detalhe = await screen.findByRole('dialog', { name: 'Detalhe da ocorrência' });
    expect(within(detalhe).getByRole('heading', { name: 'Incêndio em residência' })).toBeInTheDocument();
    expect(within(detalhe).getByRole('button', { name: 'Atualizar andamento' })).toBeInTheDocument();
    await userEvent.click(within(detalhe).getByRole('button', { name: 'Fechar o detalhe' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Detalhe da ocorrência' })).not.toBeInTheDocument());
  });

  it('quem só lê não vê botão de mudar nada; quem pode, reabre a finalizada por aqui', async () => {
    const { f } = apiDeOcorrencias(servico(), { [ROTA_DA_TABELA]: { status: 200, corpo: tabela() }, 'POST /api/ocorrencias/o-finalizada/reabrir': { status: 200, corpo: { ...FINALIZADA, estado: 'em_andamento', encerramento: null } } });
    abrir('/ocorrencias/tabela');
    await userEvent.click(await screen.findByRole('button', { name: /Queda de moto/ }));
    const leitura = await screen.findByRole('dialog', { name: 'Detalhe da ocorrência' });
    expect(within(leitura).queryByRole('button', { name: /Reabrir|Corrigir encerramento|Finalizar|Atualizar andamento/ })).not.toBeInTheDocument();
    await userEvent.click(within(leitura).getByRole('button', { name: 'Fechar o detalhe' }));
    await userEvent.click(await screen.findByRole('button', { name: /Atendimento pré-hospitalar/ }));
    const reabrir = await screen.findByRole('button', { name: /Reabrir/ });
    await userEvent.click(reabrir);
    await waitFor(() => expect(chamadasA(f, 'POST /api/ocorrencias/o-finalizada/reabrir')).toBe(1));
    // o toque duplo não reabre de novo: o botão fica desligado enquanto grava e uns 2 s depois
    expect(reabrir).toBeDisabled();
    await userEvent.click(reabrir);
    expect(chamadasA(f, 'POST /api/ocorrencias/o-finalizada/reabrir')).toBe(1);
    await waitFor(() => expect(reabrir).toBeEnabled(), { timeout: 3500 });
  });
});

// ---- o Espelho ----
const SB1 = { id: 'u-1sb', sigla: '1ª SB' };
const SB2 = { id: 'u-2sb', sigla: '2ª SB' };
const somada = (id: string, linha: string, sb: string, turno: 1 | 2, hhmm: string, titulo: string, motivo = 'Atendida', guarnicoes: string[] = []) =>
  ({ id, linha, sbId: sb, turno, acionadaEm: quando(hhmm), titulo, municipio: 'Caruaru', motivo, guarnicoes });
const ESPELHO: EspelhoDoMapa = {
  dia: '2026-12-14', emAndamento: true, abertas: 2, anuladas: 1, parcial: false, paralelo: null, sbs: [SB1, SB2],
  linhas: [{ chave: 'n:inc', nome: 'Incêndio', propria: false }, { chave: 'n:aph', nome: 'Atendimento pré-hospitalar', propria: false }, { chave: 'l:Cancelada', nome: 'Cancelada', propria: true }, { chave: 'l:Trote', nome: 'Trote', propria: true }],
  somadas: [
    somada('s1', 'n:inc', SB1.id, 1, '09h10', 'Incêndio em terreno baldio', 'Atendida', ['ABT 101']),
    somada('s2', 'n:inc', SB1.id, 1, '11h46', 'Incêndio em mata'),
    somada('s3', 'n:aph', SB1.id, 2, '22h05', 'Queda de moto'),
    somada('s4', 'l:Cancelada', SB2.id, 1, '12h53', 'Acidente de trânsito', 'Cancelada'),
    somada('s5', 'l:Trote', SB1.id, 1, '14h09', 'Incêndio', 'Trote'),
  ],
};
const ROTA_DO_ESPELHO = 'GET /api/ocorrencias/espelho';
const comEspelho = (e: EspelhoDoMapa = ESPELHO, extra: Parameters<typeof apiDeOcorrencias>[1] = {}) => apiDeOcorrencias(servico(), { [ROTA_DO_ESPELHO]: { status: 200, corpo: e }, ...extra });

describe('o Espelho do Mapa', () => {
  it('desenha as naturezas e depois as linhas próprias nas linhas, e cada SB com o 1º e o 2º turno, como a constante do layout manda', async () => {
    comEspelho();
    abrir('/ocorrencias/espelho');
    const tabelaDoEspelho = await screen.findByRole('table');
    expect(screen.getByRole('heading', { name: 'Espelho do Mapa' })).toBeInTheDocument();
    expect(within(tabelaDoEspelho).getAllByRole('rowheader').map((c) => c.textContent)).toEqual(['Incêndio', 'Atendimento pré-hospitalar', 'Cancelada', 'Trote', LAYOUT_DO_ESPELHO.total]);
    expect(within(tabelaDoEspelho).getAllByRole('columnheader').map((c) => c.textContent)).toEqual([
      LAYOUT_DO_ESPELHO.canto, '1ª SB', '2ª SB', LAYOUT_DO_ESPELHO.total, ...['1ª SB', '2ª SB'].flatMap(() => LAYOUT_DO_ESPELHO.turnos.map((t) => t.curto)),
    ]);
    // zero aparece apagado e sem botão; o que tem número é botão
    expect(screen.getByLabelText('Incêndio, 2ª SB, 1º turno: nenhuma')).toHaveTextContent('0');
    expect(screen.getByRole('button', { name: 'Incêndio, 1ª SB, 1º turno: 2 ocorrências' })).toHaveTextContent('2');
    // os totais: da linha, da coluna e o geral
    expect(screen.getByRole('button', { name: 'Incêndio, dia todo: 2 ocorrências' })).toBeInTheDocument();
    const total = within(tabelaDoEspelho).getByRole('row', { name: /^Total/ });
    expect(within(total).getAllByRole('cell').map((c) => c.textContent)).toEqual(['3', '1', '1', '0', '5']);
  });

  it('cada número lista as ocorrências que soma, com a hora, o motivo e as guarnições; clicar de novo fecha', async () => {
    comEspelho();
    abrir('/ocorrencias/espelho');
    await userEvent.click(await screen.findByRole('button', { name: 'Incêndio, 1ª SB, 1º turno: 2 ocorrências' }));
    const lista = await screen.findByRole('region', { name: 'Ocorrências somadas' });
    expect(within(lista).getByRole('heading')).toHaveTextContent('2 ocorrências em Incêndio, 1ª SB, 1º turno');
    const itens = within(lista).getAllByRole('listitem');
    expect(itens[0]).toHaveTextContent('09h10');
    expect(itens[0]).toHaveTextContent('Incêndio em terreno baldio, Caruaru');
    expect(itens[0]).toHaveTextContent('Atendida, ABT 101');
    expect(itens[1]).toHaveTextContent('11h46');
    await userEvent.click(within(lista).getByRole('button', { name: 'Fechar a lista' }));
    expect(screen.queryByRole('region', { name: 'Ocorrências somadas' })).not.toBeInTheDocument();
    // o total da linha soma o dia todo
    await userEvent.click(screen.getByRole('button', { name: 'Incêndio, dia todo: 2 ocorrências' }));
    expect(within(await screen.findByRole('region', { name: 'Ocorrências somadas' })).getByRole('heading')).toHaveTextContent('2 ocorrências em Incêndio, no dia todo');
  });

  it('o dia que corre avisa que os números mudam e quantas abertas faltam; um dia anterior só diz quantas contam', async () => {
    const { f, rotas } = comEspelho();
    abrir('/ocorrencias/espelho');
    expect(await screen.findByText(/Serviço em andamento: os números ainda mudam\. 2 ocorrências abertas não entram até serem finalizadas\./)).toBeInTheDocument();
    rotas[ROTA_DO_ESPELHO] = { status: 200, corpo: { ...ESPELHO, dia: '2026-12-13', emAndamento: false, abertas: 0 } };
    await userEvent.click(within(screen.getByRole('group', { name: 'Dia de serviço' })).getByRole('button', { name: '13/12' }));
    expect(await screen.findByText('5 ocorrências contam neste dia. 1 anulada não conta.')).toBeInTheDocument();
    expect(screen.queryByText(/os números ainda mudam/)).not.toBeInTheDocument();
    expect(pedidosA(f, '/api/ocorrencias/espelho').some((u) => u.includes('dia=2026-12-13'))).toBe(true);
  });

  it('a faixa do AppSheet só aparece quando a API traz o paralelo; a de quem vê só o que cabe à guarnição, quando é parcial', async () => {
    const sem = comEspelho();
    abrir('/ocorrencias/espelho');
    await screen.findByRole('table');
    expect(screen.queryByText('Em paralelo com o AppSheet')).not.toBeInTheDocument();
    expect(screen.queryByText(/Você vê só as ocorrências/)).not.toBeInTheDocument();
    sem.f.mockClear();
  });

  it('com o paralelo e o parcial na resposta, as duas faixas aparecem', async () => {
    comEspelho({ ...ESPELHO, parcial: true, paralelo: { diasSeguidosSemDiferenca: 3, meta: 7, ultimaDiferenca: '10/12, Incêndio, 3ª SB, 1º turno' } });
    abrir('/ocorrencias/espelho');
    expect(await screen.findByText('Em paralelo com o AppSheet')).toBeInTheDocument();
    expect(screen.getByText(/3 de 7 dias de serviço seguidos sem diferença\. Última diferença: 10\/12/)).toBeInTheDocument();
    expect(screen.getByText(/Você vê só as ocorrências a que tem acesso/)).toBeInTheDocument();
  });

  it('Exportar planilha baixa o arquivo do dia', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:espelho');
    URL.revokeObjectURL = vi.fn();
    const { f } = comEspelho(ESPELHO, { 'GET /api/ocorrencias/espelho/exportar': { status: 200, corpo: {} } });
    abrir('/ocorrencias/espelho');
    await userEvent.click(await screen.findByRole('button', { name: 'Exportar planilha' }));
    await waitFor(() => expect(pedidosA(f, '/api/ocorrencias/espelho/exportar')).toHaveLength(1));
    expect(pedidosA(f, '/api/ocorrencias/espelho/exportar')[0]).toContain('dia=2026-12-14');
  });

  it('quem não vê as ocorrências recebe o motivo, e não uma matriz vazia', async () => {
    apiDeOcorrencias(servico(), { [ROTA_DO_ESPELHO]: { status: 403, corpo: { erro: 'Você não tem acesso às ocorrências do grupamento.' } } });
    abrir('/ocorrencias/espelho');
    expect(await screen.findByRole('heading', { name: 'Você não vê o Espelho do Mapa.' })).toBeInTheDocument();
    expect(screen.getByText('Você não tem acesso às ocorrências do grupamento.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

// ---- os Incêndios florestais ----
const INCENDIOS: IncendiosFlorestais = {
  dia: '2026-12-14', parcial: false,
  incendios: [
    { id: 'i1', acionadaEm: quando('15h27'), municipio: 'Santa Cruz do Capibaribe', sbSigla: '2ª SB', subgrupo: 'Incêndio em terreno baldio', area: { valor: 300, unidade: 'm2' }, tempoDeAtuacaoMinutos: 46, guarnicoes: ['ABT 501'] },
    { id: 'i2', acionadaEm: quando('17h30'), municipio: 'Bonito', sbSigla: '1ª SB', subgrupo: 'Incêndio em canavial', area: { valor: 3.5, unidade: 'ha' }, tempoDeAtuacaoMinutos: 130, guarnicoes: ['ABT 401', 'AR 402'] },
    { id: 'i3', acionadaEm: quando('18h00'), municipio: 'Caruaru', sbSigla: '1ª SB', subgrupo: 'Incêndio em mata', area: null, tempoDeAtuacaoMinutos: null, guarnicoes: [] },
  ],
};
const ROTA_DOS_INCENDIOS = 'GET /api/ocorrencias/incendios-florestais';

describe('os Incêndios florestais', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:incendios');
    URL.revokeObjectURL = vi.fn();
  });

  it('mostra a hora, a cidade e a SB, o que queimou, a área como foi informada, o tempo de atuação e as guarnições', async () => {
    apiDeOcorrencias(servico(), { [ROTA_DOS_INCENDIOS]: { status: 200, corpo: INCENDIOS } });
    abrir('/ocorrencias/incendios-florestais');
    expect(await screen.findByRole('heading', { name: 'Incêndios florestais' })).toBeInTheDocument();
    const linhas = (await screen.findAllByRole('row')).slice(1);
    expect(linhas).toHaveLength(3);
    expect(linhas[0]).toHaveTextContent('15h27');
    expect(linhas[0]).toHaveTextContent('Santa Cruz do Capibaribe2ª SB');
    expect(linhas[0]).toHaveTextContent('300 m²');
    expect(linhas[0]).toHaveTextContent('0h46');
    expect(linhas[1]).toHaveTextContent('3,5 ha');
    expect(linhas[1]).toHaveTextContent('2h10');
    expect(linhas[1]).toHaveTextContent('ABT 401, AR 402');
    // o que falta não vira zero
    expect(linhas[2]).toHaveTextContent('Não informada');
    expect(linhas[2]).toHaveTextContent('Sem horários');
  });

  it('o dia sem incêndio diz isso; trocar o dia pede o dia à API; Exportar baixa a planilha do dia', async () => {
    const { f, rotas } = apiDeOcorrencias(servico(), { [ROTA_DOS_INCENDIOS]: { status: 200, corpo: { ...INCENDIOS, incendios: [] } }, 'GET /api/ocorrencias/incendios-florestais/exportar': { status: 200, corpo: {} } });
    abrir('/ocorrencias/incendios-florestais');
    expect(await screen.findByText('Nenhum incêndio em vegetação atendido neste dia.')).toBeInTheDocument();
    rotas[ROTA_DOS_INCENDIOS] = { status: 200, corpo: { ...INCENDIOS, dia: '2026-12-13' } };
    await userEvent.click(within(screen.getByRole('group', { name: 'Dia de serviço' })).getByRole('button', { name: '13/12' }));
    expect(await screen.findByText('Bonito')).toBeInTheDocument();
    expect(pedidosA(f, '/api/ocorrencias/incendios-florestais?').some((u) => u.includes('dia=2026-12-13'))).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Exportar planilha' }));
    await waitFor(() => expect(pedidosA(f, '/incendios-florestais/exportar')).toHaveLength(1));
    expect(pedidosA(f, '/incendios-florestais/exportar')[0]).toContain('dia=2026-12-13');
  });

  it('quem não vê as ocorrências recebe o motivo', async () => {
    apiDeOcorrencias(servico(), { [ROTA_DOS_INCENDIOS]: { status: 403, corpo: { erro: 'Você não tem acesso às ocorrências do grupamento.' } } });
    abrir('/ocorrencias/incendios-florestais');
    expect(await screen.findByRole('heading', { name: 'Você não vê os incêndios florestais.' })).toBeInTheDocument();
  });
});

describe('o menu do módulo', () => {
  it('os números entram no grupo do meio: Tabela, Histórico, Espelho do Mapa e Incêndios florestais', () => {
    const grupos = MODULOS.find((m) => m.id === 'ocorrencias')!.itens;
    expect(grupos).toHaveLength(3);
    expect(grupos[1]!.map((i) => [i.nome, i.para])).toEqual([
      ['Tabela', '/ocorrencias/tabela'], ['Histórico', '/ocorrencias/historico'], ['Espelho do Mapa', '/ocorrencias/espelho'], ['Incêndios florestais', '/ocorrencias/incendios-florestais'],
    ]);
  });
});

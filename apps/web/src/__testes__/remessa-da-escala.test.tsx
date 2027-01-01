import type { DiaDaEscala, EscalaDoMes, EstadoDoMes, FaixaDoDia, RemessaDoMes } from 'contratos';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { nomeDoArquivo, rotuloDoDocumento } from '@/lib/documento-pdf';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.273, Task 6: o botão "Remessar", a linha do prazo, a confirmação com o resumo e o SEI, o SEI depois e o desfazer do administrador. Dados fictícios (D7); o relógio é fixo.
const MES = '2026-12';
const faixa: FaixaDoDia = { inicio: '08:00', fim: '20:00', noturna: false, turnos: [{ turnoId: 't-a', servicoId: 's1', servico: 'Pronto', cor: '#2F8F5B', letra: 'A' }], guarnicoes: [], semPosto: [], removidos: [] };
const dia: DiaDaEscala = { data: `${MES}-01`, diaDaSemana: 2, feriado: null, faixas: [faixa], obrigatoriasVazias: 0, metasAbaixo: [] };
const remessa = (extra: Partial<RemessaDoMes> = {}): RemessaDoMes => ({ liberaEm: '2026-12-01T11:00:00.000Z', prazo: '2026-12-05', sei: null, em: null, por: null, podeRemessar: true, podeDesfazer: false, ...extra });
const estado = (e: Partial<EstadoDoMes> = {}): EstadoDoMes => ({ estado: 'publicada', emRetificacao: false, em: '2026-11-20T15:00:00.000Z', por: null, ...e });
const ESCALA = (e: Partial<EstadoDoMes> = {}, r: RemessaDoMes | null = remessa(), extra: Partial<EscalaDoMes> = {}): EscalaDoMes => ({
  escalaId: 'e1', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES, dias: [dia], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 },
  estado: estado(e), podePublicar: true, podeAlterarPassado: true, remessa: r, ...extra,
});
const ROTA_MES = `GET /api/escalas/e1/mes/${MES}`;
const ROTA_RESUMO = `GET /api/escalas/e1/mes/${MES}/remessa`;
const CONSULTA: EuDaApi = { ...EU_EXEMPLO, papeis: [], unidades: [], unidadesSoConsulta: [{ id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null }] };

function api(escala: EscalaDoMes, extra: Parameters<typeof simularApi>[0] = {}, eu: EuDaApi = EU_EXEMPLO) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    'GET /api/unidades/u-1sb/escalas': { status: 200, corpo: [{ id: 'e1', nome: 'Ordinário', ativa: true, servicos: ['Pronto'], montaBlocosVoluntariado: true, distribuicao: 'pre_escala' }] },
    [ROTA_MES]: { status: 200, corpo: escala },
    [`${ROTA_MES}/registro`]: { status: 200, corpo: [] },
    [ROTA_RESUMO]: { status: 200, corpo: { servicos: 412, dias: 30, permutas: 1, alteracoes: 3, emRetificacao: false } },
    ...extra,
  });
}
const barra = async () => within(await screen.findByRole('region', { name: 'Estado da escala' }));
/** O relógio: só o `Date` é falso (os temporizadores seguem reais). */
const agora = (iso: string) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(iso));
};
beforeEach(() => agora('2026-12-02T15:00:00.000Z'));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// 9.4.4: o dia e a hora da remessa são os de Recife (o prazo vem de Recife), qualquer que seja o fuso do navegador: Fernando de Noronha (UTC-2), que é Pernambuco, já está no dia seguinte uma hora antes
async function noFusoDoNavegador(fuso: string, corpo: () => Promise<void>) {
  // sem `TZ` definido o processo usa o fuso do sistema: `delete process.env.TZ` não o devolve, então se guarda o fuso em uso e se repõe
  const antes = process.env.TZ ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  process.env.TZ = fuso;
  try {
    await corpo();
  } finally {
    process.env.TZ = antes;
  }
}
describe('a linha do prazo no fuso de Recife, com o navegador em outro (9.4.4)', () => {
  it('às 23h30 de 05/12 em Recife (já é dia 6 em Fernando de Noronha) o prazo de 05/12 ainda é "Remessar até hoje"', async () => {
    await noFusoDoNavegador('America/Noronha', async () => {
      agora('2026-12-06T02:30:00.000Z');
      api(ESCALA());
      abrir('/escala-do-mes');
      expect(await screen.findByText('Remessar até hoje')).toBeInTheDocument();
      expect(screen.queryByText(/^Prazo da remessa passou/)).toBeNull();
    });
  });

  it('a hora em que a remessa liga é a de Recife (08:00), e não a do navegador em Noronha (09:00)', async () => {
    await noFusoDoNavegador('America/Noronha', async () => {
      api(ESCALA({}, remessa({ liberaEm: '2026-12-03T11:00:00.000Z' })));
      abrir('/escala-do-mes');
      expect((await barra()).getByText('O mês ainda não terminou: remessa a partir de 03/12 às 08:00.')).toBeInTheDocument();
    });
  });
});

describe('o botão Remessar e a linha do prazo (6.273)', () => {
  it('antes do fim do mês o botão fica desligado, com a frase de quando liga', async () => {
    api(ESCALA({}, remessa({ liberaEm: '2026-12-03T11:00:00.000Z' })));
    abrir('/escala-do-mes');
    const b = await screen.findByRole('button', { name: 'Remessar' });
    expect(b).toBeDisabled();
    expect((await barra()).getByText(/^O mês ainda não terminou: remessa a partir de \d\d\/\d\d às \d\d:\d\d\.$/)).toBeInTheDocument();
  });

  it('depois do fim do mês liga, e a linha diz o prazo: faltam 3 dias, hoje e passou', async () => {
    api(ESCALA());
    abrir('/escala-do-mes');
    expect(await screen.findByRole('button', { name: 'Remessar' })).toBeEnabled();
    expect((await barra()).getByText('Remessar até 05/12 (faltam 3 dias)')).toBeInTheDocument();
    cleanup();
    agora('2026-12-05T15:00:00.000Z');
    api(ESCALA());
    abrir('/escala-do-mes');
    expect(await screen.findByText('Remessar até hoje')).toBeInTheDocument();
    cleanup();
    agora('2026-12-09T15:00:00.000Z');
    api(ESCALA());
    abrir('/escala-do-mes');
    expect(await screen.findByText('Prazo da remessa passou em 05/12')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remessar' })).toBeEnabled();
  });

  it('quem não pode remessar, quem só consulta e a escala sem remessa não veem o botão', async () => {
    api(ESCALA({}, remessa({ podeRemessar: false })));
    abrir('/escala-do-mes');
    await screen.findByRole('region', { name: 'Estado da escala' });
    expect(screen.queryByRole('button', { name: 'Remessar' })).toBeNull();
    cleanup();
    api(ESCALA({}, remessa()), {}, CONSULTA);
    abrir('/escala-do-mes');
    await screen.findByRole('region', { name: 'Estado da escala' });
    expect(screen.queryByRole('button', { name: 'Remessar' })).toBeNull();
    cleanup();
    api(ESCALA({ estado: 'previa' }, null));
    abrir('/escala-do-mes');
    await screen.findByRole('region', { name: 'Estado da escala' });
    expect(screen.queryByRole('button', { name: 'Remessar' })).toBeNull();
  });
});

describe('a confirmação (6.273)', () => {
  it('mostra o resumo do mês, com o plural certo, e a frase da retificação só em retificação', async () => {
    api(ESCALA({ emRetificacao: true }), { [ROTA_RESUMO]: { status: 200, corpo: { servicos: 1, dias: 1, permutas: 1, alteracoes: 1, emRetificacao: true } } });
    abrir('/escala-do-mes');
    await userEvent.click(await screen.findByRole('button', { name: 'Remessar' }));
    const janela = within(await screen.findByRole('dialog', { name: 'Remessar a escala de dezembro de 2026' }));
    expect(await janela.findByText('1 serviço em 1 dia')).toBeInTheDocument();
    expect(janela.getByText('1 permuta registrada')).toBeInTheDocument();
    expect(janela.getByText('1 alteração em turno que já tinha começado')).toBeInTheDocument();
    expect(janela.getByText('Esta escala está em retificação: a remessa vale como a versão final.')).toBeInTheDocument();
    expect(janela.getByText('Depois de remessada, só o administrador altera a escala.')).toBeInTheDocument();
    cleanup();
    api(ESCALA());
    abrir('/escala-do-mes');
    await userEvent.click(await screen.findByRole('button', { name: 'Remessar' }));
    const outra = within(await screen.findByRole('dialog'));
    expect(await outra.findByText('412 serviços em 30 dias')).toBeInTheDocument();
    expect(outra.getByText('1 permuta registrada')).toBeInTheDocument();
    expect(outra.getByText('3 alterações em turnos que já tinham começado')).toBeInTheDocument();
    expect(outra.queryByText(/em retificação/)).toBeNull();
  });

  it('remessar manda o SEI aparado, baixa o PDF da executada e atualiza o estado', async () => {
    const f = api(ESCALA(), {
      [`POST /api/escalas/e1/mes/${MES}/remessar`]: { status: 201, corpo: { escala: ESCALA({ estado: 'remessada' }, remessa({ sei: '123', em: '2026-12-02T15:00:00.000Z', por: 'SD GESTOR' })), documentoId: 'd-1' } },
      'GET /api/visualizacao/documentos/d-1/pdf': { status: 200, corpo: 'PDF', cabecalhos: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="escala-executada-ordinario-2026-12.pdf"' } },
    });
    URL.createObjectURL = () => 'blob:pdf';
    URL.revokeObjectURL = () => {};
    abrir('/escala-do-mes');
    await userEvent.click(await screen.findByRole('button', { name: 'Remessar' }));
    const janela = within(await screen.findByRole('dialog'));
    await userEvent.type(janela.getByLabelText('Número do processo no SEI (opcional)'), ' 123 ');
    await userEvent.click(janela.getByRole('button', { name: 'Remessar' }));
    await waitFor(() => expect(corpoEnviado(f, `POST /api/escalas/e1/mes/${MES}/remessar`)).toEqual({ sei: '123' }));
    await waitFor(() => expect(chamadasA(f, 'GET /api/visualizacao/documentos/d-1/pdf')).toBe(1));
    expect(await (await barra()).findByText('Remessada')).toBeInTheDocument();
    expect((await barra()).getByText('Processo SEI: 123')).toBeInTheDocument();
    expect((await barra()).queryByRole('button', { name: 'Remessar' })).toBeNull();
  });

  it('uma recusa da API aparece na janela, que continua aberta', async () => {
    api(ESCALA(), { [`POST /api/escalas/e1/mes/${MES}/remessar`]: { status: 409, corpo: { erro: 'O mês ainda não terminou: remessa a partir de 01/12 às 08:00.' } } });
    abrir('/escala-do-mes');
    await userEvent.click(await screen.findByRole('button', { name: 'Remessar' }));
    const janela = within(await screen.findByRole('dialog'));
    await userEvent.click(janela.getByRole('button', { name: 'Remessar' }));
    expect(await janela.findByRole('alert')).toHaveTextContent('O mês ainda não terminou: remessa a partir de 01/12 às 08:00.');
  });
});

describe('a escala remessada (6.273)', () => {
  const REMESSADA = (r: Partial<RemessaDoMes> = {}) => ESCALA({ estado: 'remessada' }, remessa({ em: '2026-12-02T15:00:00.000Z', por: 'SD GESTOR', ...r }));

  it('mostra quem remessou, o SEI ou a falta dele, e o Alterar corrige o número', async () => {
    const f = api(REMESSADA(), { [`PUT /api/escalas/e1/mes/${MES}/remessa/sei`]: { status: 200, corpo: REMESSADA({ sei: '0000000-00.2026.6.00.0000' }) } });
    abrir('/escala-do-mes');
    expect(await (await barra()).findByText(/Remessada em \d\d\/\d\d por SD GESTOR\. Só o administrador altera\./)).toBeInTheDocument();
    expect((await barra()).getByText('Sem número do SEI')).toBeInTheDocument();
    await userEvent.click((await barra()).getByRole('button', { name: 'Alterar' }));
    await userEvent.type((await barra()).getByLabelText('Número do processo no SEI'), ' 0000000-00.2026.6.00.0000 ');
    await userEvent.click((await barra()).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, `PUT /api/escalas/e1/mes/${MES}/remessa/sei`)).toEqual({ sei: '0000000-00.2026.6.00.0000' }));
    expect(await (await barra()).findByText('Processo SEI: 0000000-00.2026.6.00.0000')).toBeInTheDocument();
  });

  it('o desfazer é só do administrador e só liga com 10 letras de justificativa', async () => {
    const f = api(REMESSADA({ podeDesfazer: true }), { [`POST /api/escalas/e1/mes/${MES}/remessa/desfazer`]: { status: 200, corpo: ESCALA({}, remessa()) } });
    abrir('/escala-do-mes');
    await userEvent.click(await (await barra()).findByRole('button', { name: 'Desfazer a remessa' }));
    const janela = within(await screen.findByRole('dialog', { name: 'Desfazer a remessa' }));
    const confirmar = janela.getByRole('button', { name: 'Desfazer' });
    expect(confirmar).toBeDisabled();
    await userEvent.type(janela.getByLabelText('Justificativa'), 'curta');
    expect(confirmar).toBeDisabled();
    await userEvent.type(janela.getByLabelText('Justificativa'), ' agora vai');
    expect(confirmar).toBeEnabled();
    await userEvent.click(confirmar);
    await waitFor(() => expect(corpoEnviado(f, `POST /api/escalas/e1/mes/${MES}/remessa/desfazer`)).toEqual({ justificativa: 'curta agora vai' }));
    expect(await (await barra()).findByText('Publicada')).toBeInTheDocument();
  });

  it('a recusa do desfazer aparece dentro da janela, que continua aberta', async () => {
    api(REMESSADA({ podeDesfazer: true }), { [`POST /api/escalas/e1/mes/${MES}/remessa/desfazer`]: { status: 409, corpo: { erro: 'Esta escala não está remessada.' } } });
    abrir('/escala-do-mes');
    await userEvent.click(await (await barra()).findByRole('button', { name: 'Desfazer a remessa' }));
    const janela = within(await screen.findByRole('dialog', { name: 'Desfazer a remessa' }));
    await userEvent.type(janela.getByLabelText('Justificativa'), 'Faltava lançar um serviço');
    await userEvent.click(janela.getByRole('button', { name: 'Desfazer' }));
    expect(await janela.findByRole('alert')).toHaveTextContent('Esta escala não está remessada.');
  });

  it('quem não é administrador não vê o desfazer, e quem só consulta vê o SEI sem os botões', async () => {
    api(REMESSADA({ sei: '123' }));
    abrir('/escala-do-mes');
    expect(await (await barra()).findByText('Processo SEI: 123')).toBeInTheDocument();
    expect((await barra()).queryByRole('button', { name: 'Desfazer a remessa' })).toBeNull();
    cleanup();
    api(REMESSADA({ sei: '123', podeDesfazer: true }), {}, CONSULTA);
    abrir('/escala-do-mes');
    expect(await (await barra()).findByText('Processo SEI: 123')).toBeInTheDocument();
    expect((await barra()).queryByRole('button', { name: 'Alterar' })).toBeNull();
    expect((await barra()).queryByRole('button', { name: 'Desfazer a remessa' })).toBeNull();
  });
});

describe('a escala executada na lista de PDFs (6.273)', () => {
  const executada = { tipo: 'escala_executada' as const, titulo: 'Escala executada', referencia: '2026-11-01' };
  it('tem o rótulo do mês e o nome de arquivo de escala, e não o do efetivo do dia', () => {
    expect(rotuloDoDocumento(executada, new Date('2026-12-02T12:00:00Z'))).toBe('Escala executada · novembro');
    expect(nomeDoArquivo(executada, '1ª SB')).toBe('escala-executada-2026-11.pdf');
  });
});

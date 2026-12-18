import type { FaixaDeDisponibilidade, MeuVoluntariado } from 'contratos';
import { nomeDoMes, somarMeses } from 'contratos';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { EuDaApi } from '@/api/eu';
import { mesAtual } from '@/lib/meses';
import { abrir, corpoEnviado, EU_EXEMPLO, simularApi, cartasProntas } from './apoio';
import { fixarHoje } from './relogio-fixo';

fixarHoje('2026-12-13');

// Cenário fictício: o militar comum (sem nível de acesso), lotado na 1ª SB. Hoje é 13/12/2026, e MES (o mês seguinte) se edita inteiro.
const MES = somarMeses(mesAtual(), 1);
const UNIDADE = EU_EXEMPLO.unidades[0]!;
const COMUM: EuDaApi = { ...EU_EXEMPLO, papeis: [], unidades: [UNIDADE], lotacao: UNIDADE };
const BLOCOS = [{ inicio: '00:00', fim: '08:00' }, { inicio: '08:00', fim: '16:00' }, { inicio: '16:00', fim: '24:00' }];
const dia = (n: number, mes = MES) => `${mes}-${String(n).padStart(2, '0')}`;
const faixa = (data: string, inicio: string, fim: string): FaixaDeDisponibilidade => ({ data, inicio, fim });
// o corpo do PATCH: só os dias que mudaram, cada um com as faixas dele (6.186.1)
const porDia = (fs: FaixaDeDisponibilidade[]) => ({ dias: [...new Set(fs.map((f) => f.data))].map((data) => ({ data, faixas: fs.filter((f) => f.data === data).map(({ inicio, fim }) => ({ inicio, fim })) })) });
const meu = (extra: Partial<MeuVoluntariado> = {}, mes = MES): MeuVoluntariado => ({
  militarId: 'm-eu', mes, faixas: [], marcacoes: [], doMesAnterior: [], blocos: BLOCOS, folgas: null, servicos: [], editavel: { de: `${mes}-01`, ate: `${mes}-31` }, podeEditar: true, motivoDaEdicao: null, militar: { posto: 'Sd', nomeGuerra: 'FICTICIO', matricula: '000000-0', lotacao: '1ª SB' },
  podeMarcar: true, motivo: null, voluntarioPjes: true, lotacao: '1ª SB', ...extra,
});
const AINDA_NAO = 'Fevereiro ainda não dá para marcar. Abre em 1º de janeiro.';

function api(extra: Parameters<typeof simularApi>[0] = {}, eu: EuDaApi = COMUM, dados: MeuVoluntariado = meu()) {
  return simularApi({
    '/api/eu': { status: 200, corpo: eu },
    [`GET /api/eu/voluntariado/${MES}`]: { status: 200, corpo: dados },
    ...extra,
  });
}
const calendario = () => screen.getByRole('group', { name: 'Calendário do voluntariado' });
/** A tela carregou: o título vem antes dos dados, e o calendário só depois. */
const carregada = async () => {
  await screen.findByRole('heading', { name: 'Meu voluntariado' });
  await screen.findByRole('group', { name: 'Calendário do voluntariado' });
};
const bloco = (n: number, de: string, ate: string) => within(calendario()).getByRole('button', { name: `Dia ${n}, ${de} às ${ate}` });

afterEach(() => {
  try {
    window.localStorage.clear();
  } catch {
    /* sem armazenamento */
  }
});

describe('Meu voluntariado (7.2)', () => {
  it('abre no mês de hoje, diz até quando dá para mudar e mostra o calendário com os blocos e o que já foi marcado', async () => {
    const mes = mesAtual();
    simularApi({ '/api/eu': { status: 200, corpo: COMUM }, [`GET /api/eu/voluntariado/${mes}`]: { status: 200, corpo: meu({ faixas: [faixa(dia(20, mes), '08:00', '16:00')] }, mes) } });
    abrir('/meu-voluntariado');
    await carregada();
    expect(screen.getByLabelText('Mês')).toHaveValue(mes);
    expect(screen.getByText('Marque os dias e horários em que você aceita tirar serviço extra. Dá para mudar de hoje, 13/12, até 31 de janeiro. Dia que passou não muda.')).toBeInTheDocument();
    expect(bloco(20, '08h', '16h')).toHaveAttribute('aria-pressed', 'true');
    expect(bloco(20, '00h', '08h')).toHaveAttribute('aria-pressed', 'false');
  });

  it('marcar e salvar manda só o dia mudado pelo PATCH /api/eu/voluntariado e diz que salvou; o botão é só "Salvar"', async () => {
    const f = api({ [`PATCH /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu({ faixas: [faixa(dia(5), '08:00', '16:00')] }) } });
    abrir(`/meu-voluntariado?mes=${MES}`);
    await carregada();
    await userEvent.click(bloco(5, '08h', '16h'));
    expect(screen.queryByRole('button', { name: 'Salvar e ir para o próximo' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, `PATCH /api/eu/voluntariado/${MES}`)).toEqual(porDia([faixa(dia(5), '08:00', '16:00')])));
    expect(await screen.findByRole('status')).toHaveTextContent(`Voluntariado de ${nomeDoMes(MES)} salvo: 1 dia mudado.`);
  });

  /** O celular: a mesma consulta de largura que o componente usa (`useEhCelular`). */
  const comCelular = async (corpo: () => Promise<void>) => {
    const original = window.matchMedia;
    window.matchMedia = ((consulta: string) => ({ matches: consulta === '(max-width: 767px)', media: consulta, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia;
    try {
      await corpo();
    } finally {
      window.matchMedia = original;
    }
  };
  const SALVO = `Voluntariado de ${nomeDoMes(MES)} salvo: 1 dia mudado.`;

  // 6.243 (item 220): no celular a régua das horas para logo abaixo do cabeçalho (h-14, que fica a --faixa do alto) e fica à vista; no computador não há régua
  it('6.243 (item 220): no celular a régua das horas fica presa abaixo do cabeçalho; no computador ela não existe', async () => {
    api();
    abrir(`/meu-voluntariado?mes=${MES}`);
    await carregada();
    expect(document.querySelector('[data-rotulos-dos-cortes]')).toBeNull();
    cleanup();
    await comCelular(async () => {
      api();
      abrir(`/meu-voluntariado?mes=${MES}`);
      await carregada();
      const regua = document.querySelector('[data-rotulos-dos-cortes]')!.closest('.sticky') as HTMLElement;
      expect(regua).toHaveClass('top-[calc(var(--faixa)+3.5rem)]', 'z-10');
      expect(regua).not.toHaveClass('top-0');
    });
  });

  // 6.243 (item 221): no celular o aviso de "salvo" vai para a barra de baixo, no lugar de "Alterações não salvas", até a próxima mudança; no computador fica depois do calendário
  it('6.243 (item 221): no celular, depois de salvar, a frase de salvo aparece dentro da barra de baixo; mudar um dia a troca por "Alterações não salvas"', async () => {
    await comCelular(async () => {
      api({ [`PATCH /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu({ faixas: [faixa(dia(5), '08:00', '16:00')] }) } });
      abrir(`/meu-voluntariado?mes=${MES}`);
      await carregada();
      await userEvent.click(bloco(5, '08h', '16h'));
      await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
      const aviso = await screen.findByRole('status', { name: 'Salvo' });
      expect(aviso).toHaveTextContent(SALVO);
      expect(aviso.closest('[data-barra-de-salvar]')).not.toBeNull();
      // uma frase de "salvo" só (a de depois do calendário não aparece no celular)
      expect(screen.getAllByText(SALVO)).toHaveLength(1);
      await userEvent.click(bloco(6, '08h', '16h'));
      expect(screen.queryByText(SALVO)).toBeNull();
      expect(screen.getByRole('status', { name: 'Alterações' })).toHaveTextContent('Alterações não salvas: 1 dia');
    });
  });

  it('6.243 (item 221): no computador a frase de salvo continua depois do calendário, fora da barra', async () => {
    api({ [`PATCH /api/eu/voluntariado/${MES}`]: { status: 200, corpo: meu({ faixas: [faixa(dia(5), '08:00', '16:00')] }) } });
    abrir(`/meu-voluntariado?mes=${MES}`);
    await carregada();
    await userEvent.click(bloco(5, '08h', '16h'));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    const aviso = await screen.findByText(SALVO);
    expect(aviso.closest('[data-barra-de-salvar]')).toBeNull();
  });

  it('o erro da API aparece e as marcações ficam (por exemplo, o militar foi escalado enquanto marcava)', async () => {
    api({ [`PATCH /api/eu/voluntariado/${MES}`]: { status: 409, corpo: { erro: 'Você já está escalado: Pronto 08h–08h. Este horário não se marca.' } } });
    abrir(`/meu-voluntariado?mes=${MES}`);
    await carregada();
    await userEvent.click(bloco(5, '08h', '16h'));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Você já está escalado: Pronto 08h–08h. Este horário não se marca.');
    expect(bloco(5, '08h', '16h')).toHaveAttribute('aria-pressed', 'true');
  });

  it('Review Focus 1: no mês que ainda não se edita, o militar vê o que marcou, sem nada para clicar, com a frase do motivo e sem botão de salvar', async () => {
    api({}, COMUM, meu({ editavel: null, podeMarcar: false, motivo: AINDA_NAO, faixas: [faixa(dia(5), '08:00', '16:00')] }));
    abrir(`/meu-voluntariado?mes=${MES}`);
    await carregada();
    expect(screen.getByText(AINDA_NAO)).toBeInTheDocument();
    expect(screen.queryByText(/Dá para mudar/)).toBeNull();
    expect(screen.getByRole('img', { name: 'Dia 5, 08h às 16h: marcado' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Salvar/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Limpar' })).toBeNull();
    expect(within(calendario()).queryByRole('button', { name: /^Dia 5, / })).toBeNull();
  });

  it('quem não tem o atributo de voluntário PJES lê o aviso (o que marcar vale para diárias)', async () => {
    api({}, COMUM, meu({ voluntarioPjes: false }));
    abrir(`/meu-voluntariado?mes=${MES}`);
    await carregada();
    expect(screen.getByText('Você não tem o atributo de voluntário PJES: o que marcar vale para diárias. Para os serviços do tipo PJES, fale com quem cuida do seu cadastro.')).toBeInTheDocument();
  });

  it('quem é voluntário PJES não vê o aviso', async () => {
    api();
    abrir(`/meu-voluntariado?mes=${MES}`);
    await carregada();
    expect(screen.queryByText(/atributo de voluntário PJES/)).toBeNull();
  });

  it('outro mês: a seta muda o mês e a tela pede o mês novo', async () => {
    const seguinte = somarMeses(MES, 1);
    const f = api({ [`GET /api/eu/voluntariado/${seguinte}`]: { status: 200, corpo: meu({ editavel: null, podeMarcar: false, motivo: AINDA_NAO }, seguinte) } });
    abrir(`/meu-voluntariado?mes=${MES}`);
    await carregada();
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    await waitFor(() => expect(f.mock.calls.some(([u]) => String(u).includes(`/api/eu/voluntariado/${seguinte}`))).toBe(true));
    expect(await screen.findByText(AINDA_NAO)).toBeInTheDocument();
  });

  it('o militar comum abre a tela e continua sem ver o módulo de escalas: o endereço do voluntariado do escalante volta ao início', async () => {
    api();
    const router = abrir('/voluntariado');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(screen.getByText('Essa área é de outro nível de acesso.')).toBeInTheDocument();
  });

  it('é uma carta própria, sem o trilho da Visualização (6.113)', async () => {
    api();
    abrir('/meu-voluntariado');
    await screen.findByRole('heading', { name: 'Meu voluntariado' });
    expect(screen.queryByRole('navigation', { name: 'Navegação principal' })).toBeNull();
  });
});

describe('as cartas da Visualização e do Meu voluntariado na tela inicial (7.2, 6.113)', () => {
  it('a Visualização é um link para Minha escala (7.5) e não fala mais do voluntariado; a carta Meu voluntariado lembra quem não marcou o mês seguinte (6.186.1)', async () => {
    api({}, { ...COMUM, lembreteVoluntariado: '2027-01' });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    await cartasProntas();
    const atalho = screen.getByText('Visualização de escalas').closest('a')!;
    expect(atalho).toHaveAttribute('href', '/minha-escala');
    expect(within(atalho).getByText('Sua escala e as da corporação')).toBeInTheDocument();
    const carta = screen.getByText('Meu voluntariado').closest('a')!;
    expect(carta).toHaveAttribute('href', '/meu-voluntariado');
    expect(within(carta).getByText('Você ainda não marcou nada para janeiro')).toBeInTheDocument();
  });

  it('sem lembrete, a carta diz o que fazer', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: { ...COMUM, lembreteVoluntariado: null } } });
    abrir('/');
    await screen.findByRole('heading', { level: 1 });
    await cartasProntas();
    const carta = screen.getByText('Meu voluntariado').closest('a')!;
    expect(within(carta).getByText('Marque os dias em que pode trabalhar')).toBeInTheDocument();
  });
});

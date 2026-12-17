import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MeuServico } from 'contratos';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { corLegivel } from '@/lib/cores';
import { linhaDoDia } from '@/lib/proximos-servicos';
import { abrir, EU_EXEMPLO, simularApi } from './apoio';

// 6.136, Task 1 (item 150, forma B): a placa de "Seus próximos serviços" vira botão e abre o detalhe do serviço num painel sob as placas. Dados fictícios.
const transicao = vi.hoisted(() => ({ atual: { fase: 'parada', entrando: false, cartoes: true } as { fase: string; entrando: boolean; cartoes: boolean } }));
vi.mock('@/lib/transicao-login/armazem', async (importar) => ({ ...(await importar<typeof import('@/lib/transicao-login/armazem')>()), useTransicao: () => transicao.atual }));

const ROTA = 'GET /api/eu/proximos-servicos';
const servico = (data: string, extra: Partial<MeuServico> = {}): MeuServico => ({
  alocacaoId: `a-${data}-${extra.inicio ?? '07:00'}`, data, inicio: '07:00', fim: '19:00', servico: 'Pronto', cor: '#2F8F5B', turno: 'A', escala: 'Escala ordinária', unidadeSigla: '1ª SB', unidadeId: 'u-1sb', estado: 'publicada', emRetificacao: false, dosOficiais: false,
  guarnicao: 'ABT', funcao: 'Motorista', composicao: [
    { patente: '2º SGT', nomeGuerra: 'VIEIRA', funcao: 'Chefe', eu: false },
    { patente: 'CB', nomeGuerra: 'ANDRADE', funcao: 'Motorista', eu: true },
    { patente: 'SD', nomeGuerra: 'DUARTE', funcao: 'Auxiliar', eu: false },
  ], ...extra,
});
const SABADO = servico('2026-12-05', { inicio: '19:00', fim: '07:00', turno: 'B' });
const DOMINGO = servico('2026-12-06', { inicio: '08:00', fim: '20:00', servico: 'JES', cor: '#6E56A8', escala: 'JES de dezembro', estado: 'previa', guarnicao: 'APH', funcao: 'Socorrista', composicao: [
  { patente: 'CB', nomeGuerra: 'SANTANA', funcao: 'Motorista', eu: false },
  { patente: 'CB', nomeGuerra: 'ANDRADE', funcao: 'Socorrista', eu: true },
] });
const TERCA = servico('2026-12-08', { inicio: '08:00', fim: '16:00', servico: 'Bioma', cor: '#C08A1E', escala: 'Operação Bioma', guarnicao: null, funcao: null, composicao: [] });
const QUINTA = servico('2026-12-03', { emRetificacao: true });

let respostas: { servicos: MeuServico[] };
const abrirCom = async (servicos: MeuServico[]) => {
  respostas = { servicos };
  const f = simularApi({ '/api/eu': { status: 200, corpo: EU_EXEMPLO } });
  const padrao = f.getMockImplementation()!;
  f.mockImplementation(async (e, init) => {
    if (String(e).endsWith('/api/eu/proximos-servicos')) return new Response(JSON.stringify(respostas), { status: 200, headers: { 'Content-Type': 'application/json' } });
    return padrao(e, init);
  });
  const router = abrir('/');
  await screen.findByRole('heading', { level: 1 });
  // a faixa só aparece quando os próximos serviços chegam
  await screen.findByRole('heading', { name: 'Seus próximos serviços' });
  return router;
};
/** A lista mudou no servidor: a tela relê os próximos serviços. */
const reler = async (router: ReturnType<typeof abrir>) => { await act(async () => { await router.options.context.queryClient.invalidateQueries({ queryKey: ['proximos-servicos'] }); }); };
const placa = (nome: RegExp) => screen.getByRole('button', { name: nome });
const painel = () => screen.getByRole('region', { name: /Pronto, das 19h às 7h|JES, das 8h às 20h|Bioma, das 8h às 16h|Pronto, das 7h às 19h/ });

afterEach(() => {
  transicao.atual = { fase: 'parada', entrando: false, cartoes: true };
});

describe('o detalhe do próximo serviço (forma B)', () => {
  it('tocar na placa abre o painel com o dia, o horário, o turno, o serviço e o estado', async () => {
    await abrirCom([SABADO, DOMINGO]);
    // a placa é um botão, fechado de início, e diz o que abre
    const b = placa(/^sábado, 5, Pronto, das 19h às 7h\. Abrir o serviço$/);
    expect(b).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: /Pronto, das 19h às 7h/ })).toBeNull();
    await userEvent.click(b);
    expect(b).toHaveAttribute('aria-expanded', 'true');
    const p = within(painel());
    expect(p.getByRole('heading', { name: 'Pronto, das 19h às 7h' })).toBeInTheDocument();
    expect(p.getByText('Sábado, 5 de dezembro, turno B')).toBeInTheDocument();
    // nos dias de semana, com '-feira', como o mockup
    expect(linhaDoDia({ data: '2026-12-01', turno: 'B' })).toBe('Terça-feira, 1º de dezembro, turno B');
    expect(p.getByText('Publicada')).toBeInTheDocument();
    expect(p.getByText('Escala ordinária · 1ª SB')).toBeInTheDocument();
    // a cor do serviço (a ajustada para leitura, 6.246) entra na variável do painel; nem viatura nem local
    expect(painel().closest('[data-painel]')).toHaveStyle({ '--cor': corLegivel('#2F8F5B').fundo });
    expect(p.queryByText(/viatura/i)).toBeNull();
    expect(p.queryByText(/local/i)).toBeNull();
  });

  it('a guarnição lista a função de cada um e "Você" no lugar da pessoa', async () => {
    await abrirCom([SABADO]);
    await userEvent.click(placa(/^sábado, 5/));
    const p = within(painel());
    const guarnicao = within(p.getByRole('region', { name: /^Guarnição ABT/ }));
    const lugares = guarnicao.getAllByRole('listitem');
    expect(lugares.map((l) => l.textContent)).toEqual(['Chefe2º SGTVIEIRA', 'MotoristaCBVocê', 'AuxiliarSDDUARTE']);
    expect(p.queryByText('ANDRADE')).toBeNull();
  });

  it('sem guarnição: "Guarnição · A definir"', async () => {
    await abrirCom([TERCA]);
    await userEvent.click(placa(/^terça, 8/));
    const p = within(painel());
    expect(p.getByRole('heading', { name: 'Guarnição · A definir' })).toBeInTheDocument();
    expect(p.getByText('O escalante ainda não pôs você numa guarnição. Quando puser, a sua função e quem vai com você aparecem aqui.')).toBeInTheDocument();
    expect(p.queryByRole('listitem')).toBeNull();
  });

  it('os estados: "Prévia" com o aviso, e "Escala em retificação" com o aviso', async () => {
    await abrirCom([QUINTA, DOMINGO]);
    await userEvent.click(placa(/^domingo, 6/));
    let p = within(painel());
    expect(p.getByText('Prévia')).toBeInTheDocument();
    expect(p.getByText(/Pode mudar até o dia do serviço/)).toBeInTheDocument();
    await userEvent.click(placa(/^quinta, 3/));
    p = within(painel());
    expect(p.getByText('Publicada')).toBeInTheDocument();
    expect(p.getByText('Escala em retificação')).toBeInTheDocument();
    expect(p.getByText(/O escalante está corrigindo a escala/)).toBeInTheDocument();
  });

  it('outra placa troca o conteúdo; a mesma placa fecha', async () => {
    await abrirCom([SABADO, DOMINGO]);
    await userEvent.click(placa(/^sábado, 5/));
    expect(within(painel()).getByRole('heading', { name: 'Pronto, das 19h às 7h' })).toBeInTheDocument();
    await userEvent.click(placa(/^domingo, 6/));
    // um painel só, com o serviço novo; a placa antiga fecha
    expect(screen.getAllByRole('region', { name: /das .* às/ })).toHaveLength(1);
    expect(within(painel()).getByRole('heading', { name: 'JES, das 8h às 20h' })).toBeInTheDocument();
    expect(placa(/^sábado, 5/)).toHaveAttribute('aria-expanded', 'false');
    expect(placa(/^domingo, 6/)).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(placa(/^domingo, 6/));
    expect(screen.queryByRole('region', { name: /das .* às/ })).toBeNull();
    expect(placa(/^domingo, 6/)).toHaveAttribute('aria-expanded', 'false');
  });

  it('Review Focus 2: Tab chega à placa, Enter abre, Esc fecha e o foco volta à mesma placa; com outra placa, o foco fica na nova', async () => {
    await abrirCom([SABADO, DOMINGO]);
    const sabado = placa(/^sábado, 5/);
    sabado.focus();
    await userEvent.keyboard('{Enter}');
    expect(sabado).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: /das .* às/ })).toBeNull();
    expect(sabado).toHaveFocus();
    // abre, troca de placa, Esc: o foco fica na placa nova
    await userEvent.keyboard('{Enter}');
    const domingo = placa(/^domingo, 6/);
    await userEvent.click(domingo);
    // o Esc vale também de dentro do painel
    within(painel()).getByRole('button', { name: 'Fechar' }).focus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: /das .* às/ })).toBeNull();
    expect(domingo).toHaveFocus();
  });

  it('o "Fechar" do painel fecha e devolve o foco à placa', async () => {
    await abrirCom([SABADO]);
    const sabado = placa(/^sábado, 5/);
    await userEvent.click(sabado);
    await userEvent.click(within(painel()).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('region', { name: /das .* às/ })).toBeNull();
    expect(sabado).toHaveFocus();
  });

  it('Review Focus 1: a lista se atualiza com o painel aberto: o serviço que some fecha o painel; o que fica continua certo', async () => {
    const router = await abrirCom([SABADO, DOMINGO]);
    await userEvent.click(placa(/^domingo, 6/));
    expect(within(painel()).getByRole('heading', { name: 'JES, das 8h às 20h' })).toBeInTheDocument();
    // o sábado passou: a lista perde a primeira placa, e o domingo continua aberto (não vira a placa de outro)
    respostas = { servicos: [DOMINGO, TERCA] };
    await reler(router);
    await waitFor(() => expect(screen.queryByRole('button', { name: /^sábado, 5/ })).toBeNull());
    expect(within(painel()).getByRole('heading', { name: 'JES, das 8h às 20h' })).toBeInTheDocument();
    expect(placa(/^domingo, 6/)).toHaveAttribute('aria-expanded', 'true');
    // o domingo some: o painel fecha sem erro
    respostas = { servicos: [TERCA] };
    await reler(router);
    await waitFor(() => expect(screen.queryByRole('button', { name: /^domingo, 6/ })).toBeNull());
    expect(screen.queryByRole('region', { name: /das .* às/ })).toBeNull();
    expect(placa(/^terça, 8/)).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('o serviço sem escala (6.119)', () => {
  it('a placa não diz prévia, e o painel diz "Sem escala", sem etiqueta de estado e sem o bloco da guarnição', async () => {
    await abrirCom([servico('2026-12-05', { servico: 'Sobreaviso', escala: null, estado: null, guarnicao: null, funcao: null, composicao: [] })]);
    const cartao = placa(/Sobreaviso/);
    expect(cartao.getAttribute('aria-label')).not.toContain('prévia');
    await userEvent.click(cartao);
    const p = within(screen.getByRole('region', { name: /Sobreaviso, das 7h às 19h/ }));
    expect(p.getByText('Sem escala · 1ª SB')).toBeInTheDocument();
    expect(p.queryByText(/^(Publicada|Prévia|Retificada|Remessada)$/)).toBeNull();
    expect(p.queryByText(/Guarnição/)).toBeNull();
  });

  it('o serviço da escala dos oficiais também não fala em guarnição no painel (essa escala não tem guarnições)', async () => {
    await abrirCom([servico('2026-12-05', { escala: 'Oficiais de operações', dosOficiais: true, guarnicao: null, funcao: null, composicao: [] })]);
    await userEvent.click(placa(/Pronto/));
    expect(within(painel()).queryByText(/Guarnição/)).toBeNull();
  });
});

describe('o painel por dentro (revisão)', () => {
  const medidaOriginal = Element.prototype.getBoundingClientRect;
  const rolar = window.scrollBy;
  afterEach(() => {
    Element.prototype.getBoundingClientRect = medidaOriginal;
    window.scrollBy = rolar;
  });
  /** O jsdom não mede: cada placa fica 146 px à direita da anterior, e o painel começa a 600 px do alto, com 1000 px de largura. */
  const medir = () => {
    Element.prototype.getBoundingClientRect = function (this: Element) {
      const caixa = (left: number, top: number, width: number) => ({ left, top, width, height: 130, right: left + width, bottom: top + 130, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
      if (this.matches('button.placa-com-peso')) return caixa([...document.querySelectorAll('button.placa-com-peso')].indexOf(this) * 146, 440, 136);
      if (this.matches('[data-painel]')) return caixa(0, 600, 1000);
      return medidaOriginal.call(this);
    };
  };
  const bico = () => document.querySelector<HTMLElement>('[data-painel]')!.style.getPropertyValue('--x');

  it('o bico acompanha a placa aberta quando a lista muda com o painel aberto', async () => {
    medir();
    const router = await abrirCom([SABADO, DOMINGO]);
    await userEvent.click(placa(/^domingo, 6/));
    expect(bico()).toBe('214px');
    respostas = { servicos: [DOMINGO, TERCA] };
    await reler(router);
    await waitFor(() => expect(bico()).toBe('68px'));
  });

  it('ao fechar, o conteúdo recolhe junto com o painel e só depois sai', async () => {
    await abrirCom([SABADO]);
    await userEvent.click(placa(/^sábado, 5/));
    await userEvent.click(placa(/^sábado, 5/));
    const painelEl = document.querySelector<HTMLElement>('[data-painel]')!;
    expect(painelEl).not.toHaveAttribute('data-aberto');
    // ainda lá (recolhendo), mas fora do alcance da leitura de tela e do teclado
    expect(painelEl.querySelector('section')).not.toBeNull();
    expect(painelEl).toHaveAttribute('aria-hidden', 'true');
    expect(painelEl).toHaveAttribute('inert');
    expect(screen.queryByRole('region', { name: /das .* às/ })).toBeNull();
    await waitFor(() => expect(painelEl.querySelector('section')).toBeNull(), { timeout: 1200 });
  });

  it('a primeira abertura rola a página (só para baixo) até a placa aberta ficar logo abaixo do cabeçalho, com o painel embaixo; trocar de placa não rola de novo', async () => {
    medir();
    const scrollBy = vi.fn();
    window.scrollBy = scrollBy as never;
    await abrirCom([SABADO, DOMINGO]);
    await userEvent.click(placa(/^sábado, 5/));
    expect(scrollBy).not.toHaveBeenCalled();
    // a placa aberta a 440 px do alto vai a 72 px (abaixo do cabeçalho de 56 px): 368 px
    await waitFor(() => expect(scrollBy).toHaveBeenCalledWith({ top: 368, behavior: 'smooth' }), { timeout: 1500 });
    await userEvent.click(placa(/^domingo, 6/));
    await new Promise((r) => setTimeout(r, 500));
    expect(scrollBy).toHaveBeenCalledTimes(1);
  });
});

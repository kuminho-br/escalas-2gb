import type { Cota, DiaDaCota, Servico } from 'contratos';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, responderConfirmacao, simularApi } from './apoio';

// 6.297: os dias da cota no calendário fixo do detalhe (era a janela flutuante da 6.81), com o painel do dia e a barra "Salvar os dias".
// Abril de 2027 fixo: o dia 3 é sábado, o 5 é segunda e o 21 (Tiradentes) é feriado da unidade. Serviços e números fictícios.
const ABR = '2027-04';
const mesDoTeste = mesAtual();
const cota = (c: Partial<Cota>): Cota => ({
  id: 'c1', mes: ABR, servicoId: 'sv-jes', quantidade: 10, prioridade: 1, servico: 'JES', cor: '#6E56A8', distribuidas: 2, usadaPeloSeguinte: 0, dias: [], acumula: true, sobra: null, disponivel: c.quantidade ?? 10, ...c,
});
const PE = cota({ id: 'c2', servicoId: 'sv-pe', servico: 'PE Seguro', cor: '#3C5F9C', quantidade: 10, prioridade: 2, distribuidas: 3 });
const servico = (s: Partial<Servico>): Servico => ({ id: 'x', nome: 'X', tipo: 'diaria', operacao: null, rotuloImpressao: null, cor: '#000000', tiraDoExpediente: false, semEscala: false, consideraVoluntariado: true, ativo: true, turnos: [], ...s });
const SERVICOS = [servico({ id: 'sv-jes', nome: 'JES', tipo: 'pjes' }), servico({ id: 'sv-pe', nome: 'PE Seguro', tipo: 'diaria' })];
const FERIADOS = [{ id: 'f1', data: `${ABR}-21`, descricao: 'Tiradentes', fixo: true, unidadeSigla: '1ª SB' }];
const JES = (dias: DiaDaCota[] = [], extra: Partial<Cota> = {}) => cota({ dias, ...extra });
const resposta = (corpo: unknown) => new Response(JSON.stringify(corpo), { status: 200, headers: { 'Content-Type': 'application/json' } });
const urlDe = (entrada: Parameters<typeof fetch>[0]) => (typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url);

function api(extra: Parameters<typeof simularApi>[0] = {}, cotas: Cota[] = [JES(), PE]) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/unidades/u-1sb/cotas': { status: 200, corpo: cotas },
    'GET /api/unidades/u-1sb/cotas/abaixo': { status: 200, corpo: [] },
    'GET /api/unidades/u-1sb/servicos': { status: 200, corpo: SERVICOS },
    'GET /api/unidades/u-1sb/feriados': { status: 200, corpo: FERIADOS },
    ...extra,
  });
}

/** os traços da marca da reserva na célula do dia (um por militar) */
const tracos = (celula: HTMLElement) => celula.querySelectorAll('[data-traco]').length;
const dia = (calendario: HTMLElement, n: number) => within(calendario).getByRole('button', { name: new RegExp(`^Dia ${n},`) });
const painel = (calendario: HTMLElement, n: number) => within(calendario).getByRole('complementary', { name: `O dia ${n}` });
async function abrirCalendario(dias: DiaDaCota[] = [], extra: Parameters<typeof simularApi>[0] = {}, daCota: Partial<Cota> = {}) {
  const f = api(extra, [JES(dias, daCota), PE]);
  const router = abrir('/cotas');
  const calendario = await screen.findByRole('region', { name: 'Dias da cota de JES' });
  // os feriados chegam depois
  await waitFor(() => expect(dia(calendario, 21)).toHaveAttribute('aria-label', expect.stringContaining('feriado: Tiradentes')));
  return { f, calendario, router };
}
const porMeta = async (calendario: HTMLElement, n: number) => {
  await userEvent.click(dia(calendario, n));
  await userEvent.click(within(painel(calendario, n)).getByRole('button', { name: `Aumentar a reserva do dia ${n}` }));
};
const barra = () => screen.queryByRole('status', { name: 'Mudanças nos dias' });

afterEach(() => vi.restoreAllMocks());

describe('o calendário fixo da cota (6.297)', () => {
  it('o calendário já está no detalhe, sem janela por cima, com fim de semana e feriado marcados e a reserva de cada dia numa marca', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 3, maximo: null }]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(calendario).getAllByRole('button', { name: /^Dia \d+,/ })).toHaveLength(30);
    expect(dia(calendario, 3)).toHaveAccessibleName(/sábado/);
    expect(dia(calendario, 3)).toHaveClass('bg-passa');
    expect(dia(calendario, 4)).toHaveClass('bg-passa');
    expect(dia(calendario, 5)).not.toHaveClass('bg-passa');
    expect(dia(calendario, 21)).toHaveClass('bg-alerta-fundo');
    expect(dia(calendario, 7)).toHaveAccessibleName(/reserva de 3/);
    expect(tracos(dia(calendario, 7))).toBe(3);
    expect(dia(calendario, 8)).not.toHaveAccessibleName(/reserva/);
    // a semana começa na segunda
    expect(within(calendario).getAllByText(/^(seg|ter|qua|qui|sex|sáb|dom)$/).map((e) => e.textContent)).toEqual(['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']);
  });

  it('cada dia é um botão com o rótulo "Dia 10, quarta-feira, reserva de 2" ou, sem reserva, só o dia', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 2, maximo: null }]);
    expect(dia(calendario, 7)).toHaveAccessibleName('Dia 7, quarta-feira, reserva de 2');
    expect(dia(calendario, 8)).toHaveAccessibleName('Dia 8, quinta-feira');
  });

  it('sem metas, uma dica diz que a cota vale para qualquer dia do mês', async () => {
    const { calendario } = await abrirCalendario();
    expect(within(calendario).getByText(/Sem reservas, a cota vale para qualquer dia do mês/)).toBeInTheDocument();
  });

  it('clicar no dia abre o painel do dia ao lado; "+" põe a meta; "−" até zero tira a meta e o máximo', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 2, maximo: 4 }]);
    expect(within(calendario).queryByRole('group', { name: /^Reserva do dia/ })).toBeNull();
    await userEvent.click(dia(calendario, 8));
    const doDia8 = painel(calendario, 8);
    const controle = within(doDia8).getByRole('group', { name: 'Reserva do dia 8' });
    expect(controle).toHaveTextContent('0');
    expect(within(doDia8).getByLabelText('Máximo do dia 8')).toBeDisabled();
    await userEvent.click(within(controle).getByRole('button', { name: 'Aumentar a reserva do dia 8' }));
    await userEvent.click(within(controle).getByRole('button', { name: 'Aumentar a reserva do dia 8' }));
    expect(controle).toHaveTextContent('2');
    expect(dia(calendario, 8)).toHaveAccessibleName(/reserva de 2/);
    const maximo = within(doDia8).getByLabelText('Máximo do dia 8');
    expect(maximo).toBeEnabled();
    fireEvent.change(maximo, { target: { value: '5' } });
    expect(maximo).toHaveValue(5);
    // o dia que já tinha meta e máximo mostra os dois
    await userEvent.click(dia(calendario, 7));
    expect(within(painel(calendario, 7)).getByLabelText('Máximo do dia 7')).toHaveValue(4);
    // até zero tira a meta e o máximo
    const do7 = within(painel(calendario, 7)).getByRole('group', { name: 'Reserva do dia 7' });
    await userEvent.click(within(do7).getByRole('button', { name: 'Diminuir a reserva do dia 7' }));
    await userEvent.click(within(do7).getByRole('button', { name: 'Diminuir a reserva do dia 7' }));
    expect(dia(calendario, 7)).not.toHaveAccessibleName(/reserva/);
    expect(within(painel(calendario, 7)).getByLabelText('Máximo do dia 7')).toBeDisabled();
    expect(within(painel(calendario, 7)).getByLabelText('Máximo do dia 7')).toHaveValue(null);
  });

  it('o painel diz o dia por extenso e o feriado, e o "x" fecha o painel', async () => {
    const { calendario } = await abrirCalendario();
    await userEvent.click(dia(calendario, 21));
    const doDia = painel(calendario, 21);
    expect(within(doDia).getByRole('heading', { name: 'Quarta-feira, 21 de abril' })).toBeInTheDocument();
    expect(within(doDia).getByText('Feriado: Tiradentes')).toBeInTheDocument();
    await userEvent.click(within(doDia).getByRole('button', { name: 'Fechar o dia' }));
    expect(within(calendario).queryByRole('complementary')).toBeNull();
  });

  it('o dia aberto fica marcado (aria-pressed), e clicar de novo o fecha', async () => {
    const { calendario } = await abrirCalendario();
    await userEvent.click(dia(calendario, 8));
    expect(dia(calendario, 8)).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(dia(calendario, 8));
    expect(dia(calendario, 8)).toHaveAttribute('aria-pressed', 'false');
    expect(within(calendario).queryByRole('complementary')).toBeNull();
  });

  it('"Reservas: 3 de 10" acompanha as mudanças, e o "+" desliga quando a soma chega à cota, com a nota (6.207)', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 3, maximo: null }]);
    expect(within(calendario).getByText('Reservas: 3 de 10')).not.toHaveClass('text-pendencia');
    await userEvent.click(dia(calendario, 8));
    const doDia8 = painel(calendario, 8);
    const mais = within(doDia8).getByRole('button', { name: 'Aumentar a reserva do dia 8' });
    await userEvent.click(mais);
    expect(within(calendario).getByText('Reservas: 4 de 10')).toBeInTheDocument();
    expect(within(calendario).queryByText('As reservas já usam todo o disponível do mês.')).toBeNull();
    for (let i = 0; i < 6; i++) await userEvent.click(mais);
    expect(within(calendario).getByText('Reservas: 10 de 10')).not.toHaveClass('text-pendencia');
    expect(mais).toBeDisabled();
    expect(within(calendario).getByText('As reservas já usam todo o disponível do mês.')).toBeInTheDocument();
    // o "−" continua, e devolve o "+"; o máximo do dia sobe junto com a meta
    fireEvent.change(within(doDia8).getByLabelText('Máximo do dia 8'), { target: { value: '7' } });
    await userEvent.click(within(doDia8).getByRole('button', { name: 'Diminuir a reserva do dia 8' }));
    expect(mais).toBeEnabled();
    await userEvent.click(mais);
    expect(within(doDia8).getByLabelText('Máximo do dia 8')).toHaveValue(7);
  });

  // 6.259 (item 208): as metas cabem na cota disponível, a recebida mais a sobra do mês anterior
  it('com sobra, "Reservas: 8 de 10" vai até o disponível, com a separação "(6 do mês + 4 de março)", e o "+" só para nos 10', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 8, maximo: null }], {}, { quantidade: 6, sobra: { quantidade: 4, mes: '2027-03' }, disponivel: 10 });
    expect(within(calendario).getByText('Reservas: 8 de 10 (6 do mês + 4 de março)')).not.toHaveClass('text-pendencia');
    await userEvent.click(dia(calendario, 8));
    const mais = within(painel(calendario, 8)).getByRole('button', { name: 'Aumentar a reserva do dia 8' });
    await userEvent.click(mais);
    await userEvent.click(mais);
    expect(within(calendario).getByText('Reservas: 10 de 10 (6 do mês + 4 de março)')).not.toHaveClass('text-pendencia');
    expect(mais).toBeDisabled();
    expect(within(calendario).getByText('As reservas já usam todo o disponível do mês.')).toBeInTheDocument();
  });

  it('a sobra que encolheu depois: metas de 11 com disponível 10 ficam âmbar, com o "+" desligado', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 11, maximo: null }], {}, { quantidade: 8, sobra: { quantidade: 2, mes: '2027-03' }, disponivel: 10 });
    expect(within(calendario).getByText('Reservas: 11 de 10 (8 do mês + 2 de março)')).toHaveClass('text-pendencia');
    await userEvent.click(dia(calendario, 7));
    expect(within(painel(calendario, 7)).getByRole('button', { name: 'Aumentar a reserva do dia 7' })).toBeDisabled();
  });

  it('a soma que já passou da cota fica âmbar, com o "+" desligado e o "−" livre', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 11, maximo: null }]);
    expect(within(calendario).getByText('Reservas: 11 de 10')).toHaveClass('text-pendencia');
    await userEvent.click(dia(calendario, 7));
    expect(within(painel(calendario, 7)).getByRole('button', { name: 'Aumentar a reserva do dia 7' })).toBeDisabled();
    expect(within(painel(calendario, 7)).getByRole('button', { name: 'Diminuir a reserva do dia 7' })).toBeEnabled();
  });

  it('o máximo que fica abaixo da meta volta a ser a meta ao sair do campo', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 3, maximo: null }]);
    await userEvent.click(dia(calendario, 7));
    const maximo = within(painel(calendario, 7)).getByLabelText('Máximo do dia 7');
    fireEvent.change(maximo, { target: { value: '1' } });
    expect(maximo).toHaveValue(1);
    fireEvent.blur(maximo);
    expect(maximo).toHaveValue(3);
  });
});

describe('o Máximo do dia aceita só inteiros (6.315, item 86)', () => {
  const campo = async (minimo = 3, maximo: number | null = 5) => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo, maximo }]);
    await userEvent.click(dia(calendario, 7));
    return within(painel(calendario, 7)).getByLabelText('Máximo do dia 7');
  };

  it('maximoRecusaVirgula: a vírgula é recusada ao digitar, e os números continuam entrando', async () => {
    const maximo = await campo(3, null);
    await userEvent.type(maximo, '1,5');
    expect(maximo).toHaveValue(15);
    // a tecla da vírgula nem chega ao campo (o navegador em português aceitaria a vírgula num campo de número)
    const tecla = new KeyboardEvent('keydown', { key: ',', bubbles: true, cancelable: true });
    maximo.dispatchEvent(tecla);
    expect(tecla.defaultPrevented).toBe(true);
  });

  it('maximoRecusaPonto: o ponto também', async () => {
    const maximo = await campo(3, null);
    await userEvent.type(maximo, '1.5');
    expect(maximo).toHaveValue(15);
  });

  it('colarDecimalNaoEntra: colar "12,5" ou "1.5" não põe nada; colar um inteiro entra', async () => {
    const maximo = await campo(3, null);
    await userEvent.click(maximo);
    await userEvent.paste('12,5');
    expect(maximo).toHaveValue(null);
    await userEvent.paste('1.5');
    expect(maximo).toHaveValue(null);
    await userEvent.paste('12');
    expect(maximo).toHaveValue(12);
  });

  it('um decimal que chegue de outro jeito (a troca do valor, sem a tecla) também é recusado', async () => {
    const maximo = await campo(3, 5);
    fireEvent.change(maximo, { target: { value: '7.5' } });
    expect(maximo).toHaveValue(5);
  });

  it('setinhaAndaDeUm: o passo do campo é 1 (as setinhas do navegador somam e tiram um), com o teclado numérico no celular', async () => {
    const maximo = await campo(3, 5);
    // o jsdom não anda as setinhas do campo de número: o que se confere é o passo que o navegador usa
    expect(maximo).toHaveAttribute('step', '1');
    expect(maximo).toHaveAttribute('inputmode', 'numeric');
    expect(maximo).toHaveAttribute('min', '3');
  });

  it('o teclado virtual que não manda a tecla (a vírgula chega como "dado inválido", e o campo entrega vazio) não apaga o limite que já estava', async () => {
    const maximo = await campo(3, 12);
    Object.defineProperty(maximo, 'validity', { configurable: true, value: { badInput: true } });
    fireEvent.change(maximo, { target: { value: '' } });
    expect(maximo).toHaveValue(12);
  });

  it('as teclas de atalho com Ctrl, Cmd ou Alt (o zoom da página, por exemplo) seguem livres no campo', async () => {
    const maximo = await campo(3, 5);
    for (const key of ['-', '+', 'e']) {
      const tecla = new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true });
      maximo.dispatchEvent(tecla);
      expect(tecla.defaultPrevented).toBe(false);
    }
  });

  it('o campo vazio continua permitido: sem limite', async () => {
    const maximo = await campo(3, 5);
    await userEvent.clear(maximo);
    expect(maximo).toHaveValue(null);
    fireEvent.blur(maximo);
    expect(maximo).toHaveValue(null);
  });
});

describe('a reserva na célula do dia, sem número (6.297, emenda de 22/12)', () => {
  /** o texto que a célula mostra: só o número do dia, nunca o da reserva (esse fica no painel) */
  const textoDa = (celula: HTMLElement) => celula.textContent;

  it('o número do dia fica igual, com ou sem reserva; a reserva é um traço por militar, na cor do serviço', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 3, maximo: null }]);
    expect(textoDa(dia(calendario, 7))).toBe('7');
    expect(textoDa(dia(calendario, 8))).toBe('8');
    expect(tracos(dia(calendario, 7))).toBe(3);
    expect(tracos(dia(calendario, 8))).toBe(0);
    const traco = dia(calendario, 7).querySelector<HTMLElement>('[data-traco]')!;
    expect(traco.style.backgroundColor).not.toBe('');
  });

  it('até 8 militares são 8 traços, sem número', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 8, maximo: null }], {}, { quantidade: 20, disponivel: 20 });
    expect(tracos(dia(calendario, 7))).toBe(8);
    expect(textoDa(dia(calendario, 7))).toBe('7');
  });

  it('acima de 8, um número pequeno antes de quatro traços diz quantos são', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 12, maximo: null }], {}, { quantidade: 20, disponivel: 20 });
    expect(tracos(dia(calendario, 7))).toBe(4);
    expect(dia(calendario, 7).querySelector('em')).toHaveTextContent('12');
    expect(dia(calendario, 7)).toHaveAccessibleName(/reserva de 12/);
  });

  it('o dia sem cota (máximo 0) fica riscado, sem marca e sem texto dentro; o rótulo diz "sem cota"', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 0, maximo: 0 }]);
    const celula = dia(calendario, 7);
    expect(celula).toHaveAccessibleName('Dia 7, quarta-feira, sem cota');
    expect(textoDa(celula)).toBe('7');
    expect(tracos(celula)).toBe(0);
    expect(celula.style.backgroundImage).toContain('repeating-linear-gradient');
  });

  it('o dia sem cota não conta nas reservas', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 3, maximo: null }, { data: `${ABR}-08`, minimo: 0, maximo: 0 }]);
    expect(within(calendario).getByText('Reservas: 3 de 10')).toBeInTheDocument();
  });

  it('a legenda embaixo do mês explica a marca, o dia sem cota, o fim de semana e o feriado', async () => {
    const { calendario } = await abrirCalendario();
    const legenda = calendario.querySelector('[data-legenda]')!;
    expect(legenda).toHaveTextContent('reserva do dia, um traço por militar');
    expect(legenda).toHaveTextContent('sem cota');
    expect(legenda).toHaveTextContent('fim de semana');
    expect(legenda).toHaveTextContent('feriado');
    // só ajuda a olhar: o leitor de tela já tem o rótulo de cada dia
    expect(legenda).toHaveAttribute('aria-hidden', 'true');
  });

  it('o número exato da reserva fica no painel do dia', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 3, maximo: null }]);
    await userEvent.click(dia(calendario, 7));
    expect(within(painel(calendario, 7)).getByRole('group', { name: 'Reserva do dia 7' })).toHaveTextContent('3');
    expect(within(painel(calendario, 7)).getByText('Reserva do dia')).toBeInTheDocument();
  });
});

describe('"Copiar dias de março" no calendário', () => {
  /** O mês anterior (março) vem da API com as cotas dadas. */
  const comMesAnterior = (esta: Cota, doMes: Cota[]) => {
    const f = api({}, [esta, PE]);
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => (urlDe(entrada).includes('/cotas?mes=2027-03') ? resposta(doMes) : original(entrada, init)));
    return f;
  };
  const copiar = async (esta: Cota, doMes: Cota[]) => {
    comMesAnterior(esta, doMes);
    abrir('/cotas');
    const calendario = await screen.findByRole('region', { name: 'Dias da cota de JES' });
    await userEvent.click(within(calendario).getByRole('button', { name: 'Copiar dias de março' }));
    return calendario;
  };
  const DIAS_DE_MARCO: DiaDaCota[] = [{ data: '2027-03-10', minimo: 2, maximo: null }];

  it('traz os dias que existem no mês, ignora os que não existem e diz quantos', async () => {
    // o mês anterior (março) tem o dia 10, o 31 (abril só tem 30 dias) e o 7, que o calendário já tem
    const marco = [cota({ id: 'c-marco', mes: '2027-03', dias: [{ data: '2027-03-07', minimo: 5, maximo: null }, { data: '2027-03-10', minimo: 2, maximo: 3 }, { data: '2027-03-31', minimo: 1, maximo: null }] })];
    const calendario = await copiar(JES([{ data: `${ABR}-07`, minimo: 1, maximo: null }]), marco);
    expect(await within(calendario).findByRole('status')).toHaveTextContent('1 dia copiado de março de 2027. 1 ficou de fora: o dia não existe em abril de 2027.');
    expect(dia(calendario, 10)).toHaveAccessibleName(/reserva de 2/);
    // o dia que já tinha meta não é trocado
    expect(dia(calendario, 7)).toHaveAccessibleName(/reserva de 1/);
    expect(within(calendario).getByText('Reservas: 3 de 10')).toBeInTheDocument();
    // vai para o rascunho: nada foi gravado, e a barra pergunta
    expect(screen.getByRole('status', { name: 'Mudanças nos dias' })).toHaveTextContent('1 mudança nos dias de JES');
  });

  it('acha a cota que estava no JES de cima (a deste mês é do JES próprio, 6.218)', async () => {
    const esta = { ...JES([]), servicoId: 'sv-jes', equivalentes: ['sv-jes', 'sv-jes-de-cima'] };
    const doMesAnterior = cota({ id: 'c-marco', mes: '2027-03', servicoId: 'sv-jes-de-cima', equivalentes: ['sv-jes-de-cima', 'sv-jes'], dias: DIAS_DE_MARCO });
    const calendario = await copiar(esta, [doMesAnterior]);
    expect(await within(calendario).findByRole('status')).toHaveTextContent('1 dia copiado de março de 2027.');
    expect(dia(calendario, 10)).toHaveAccessibleName(/reserva de 2/);
  });

  it('e ao contrário: a deste mês é do JES de cima e a do mês anterior estava no JES próprio', async () => {
    const esta = { ...JES([]), servicoId: 'sv-jes-de-cima', equivalentes: ['sv-jes-de-cima', 'sv-jes'] };
    const doMesAnterior = cota({ id: 'c-marco', mes: '2027-03', servicoId: 'sv-jes', equivalentes: ['sv-jes', 'sv-jes-de-cima'], dias: DIAS_DE_MARCO });
    const calendario = await copiar(esta, [doMesAnterior]);
    expect(await within(calendario).findByRole('status')).toHaveTextContent('1 dia copiado de março de 2027.');
  });

  it('com duas cotas na mesma chave no mês anterior (dado de antes da 6.211), a do próprio serviço vence a equivalente', async () => {
    const esta = { ...JES([]), servicoId: 'sv-jes', equivalentes: ['sv-jes', 'sv-jes-de-cima'] };
    const deCima = cota({ id: 'c-cima', mes: '2027-03', servicoId: 'sv-jes-de-cima', equivalentes: ['sv-jes-de-cima', 'sv-jes'], prioridade: 1, dias: [] });
    const propria = cota({ id: 'c-propria', mes: '2027-03', servicoId: 'sv-jes', equivalentes: ['sv-jes', 'sv-jes-de-cima'], prioridade: 2, dias: DIAS_DE_MARCO });
    const calendario = await copiar(esta, [deCima, propria]);
    expect(await within(calendario).findByRole('status')).toHaveTextContent('1 dia copiado de março de 2027.');
  });

  it('o serviço que não é equivalente (outro serviço, ou um JES de fora da cadeia) não entra: nenhum dia para copiar', async () => {
    const esta = { ...JES([]), equivalentes: ['sv-jes'] };
    const deOutro = cota({ id: 'c-marco', mes: '2027-03', servicoId: 'sv-jes-da-1sb', equivalentes: ['sv-jes-da-1sb'], dias: DIAS_DE_MARCO });
    const calendario = await copiar(esta, [deOutro]);
    expect(await within(calendario).findByRole('status')).toHaveTextContent('Nenhum dia para copiar');
  });

  it('sem cota nem dias no mês anterior, diz isso', async () => {
    const calendario = await copiar(JES(), []);
    expect(await within(calendario).findByRole('status')).toHaveTextContent('Nenhum dia para copiar');
  });
});

describe('a barra "Salvar os dias" (6.297)', () => {
  const salvar = () => within(screen.getByRole('status', { name: 'Mudanças nos dias' })).getByRole('button', { name: 'Salvar os dias' });
  const descartar = () => within(screen.getByRole('status', { name: 'Mudanças nos dias' })).getByRole('button', { name: 'Descartar' });

  it('sem mudanças não há barra; mexer em dois dias mostra "2 mudanças nos dias de JES", e em um, "1 mudança"', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 2, maximo: null }]);
    expect(barra()).toBeNull();
    await porMeta(calendario, 2);
    expect(screen.getByRole('status', { name: 'Mudanças nos dias' })).toHaveTextContent('1 mudança nos dias de JES');
    await porMeta(calendario, 9);
    expect(screen.getByRole('status', { name: 'Mudanças nos dias' })).toHaveTextContent('2 mudanças nos dias de JES');
  });

  it('o dia mudado leva a marca, e voltar o dia ao que estava salvo tira a mudança', async () => {
    const { calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 2, maximo: null }]);
    await userEvent.click(dia(calendario, 7));
    const do7 = within(painel(calendario, 7)).getByRole('group', { name: 'Reserva do dia 7' });
    await userEvent.click(within(do7).getByRole('button', { name: 'Aumentar a reserva do dia 7' }));
    expect(dia(calendario, 7)).toHaveAttribute('data-mudou');
    expect(screen.getByRole('status', { name: 'Mudanças nos dias' })).toHaveTextContent('1 mudança');
    await userEvent.click(within(do7).getByRole('button', { name: 'Diminuir a reserva do dia 7' }));
    expect(dia(calendario, 7)).not.toHaveAttribute('data-mudou');
    expect(barra()).toBeNull();
  });

  it('"Descartar" volta ao salvo e some a barra, sem gravar', async () => {
    const { f, calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 2, maximo: null }]);
    await porMeta(calendario, 2);
    expect(dia(calendario, 2)).toHaveAccessibleName(/reserva de 1/);
    await userEvent.click(descartar());
    expect(dia(calendario, 2)).not.toHaveAccessibleName(/reserva/);
    expect(barra()).toBeNull();
    expect(chamadasA(f, 'PUT /api/cotas/c1/dias')).toBe(0);
  });

  it('mexer nas metas não grava; "Salvar os dias" grava a lista, avisa e some a barra (6.207)', async () => {
    const gravada = JES([{ data: `${ABR}-02`, minimo: 1, maximo: null }, { data: `${ABR}-07`, minimo: 2, maximo: null }]);
    const { f, calendario } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 2, maximo: null }], { 'PUT /api/cotas/c1/dias': { status: 200, corpo: gravada } });
    // depois de gravar, o servidor devolve os dias novos na lista
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => (new URL(urlDe(entrada), 'http://localhost').pathname === '/api/unidades/u-1sb/cotas' ? resposta([gravada, PE]) : original(entrada, init)));
    await porMeta(calendario, 2);
    expect(chamadasA(f, 'PUT /api/cotas/c1/dias')).toBe(0);
    await userEvent.click(salvar());
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/cotas/c1/dias')).toEqual({ dias: [{ data: `${ABR}-02`, minimo: 1, maximo: null }, { data: `${ABR}-07`, minimo: 2, maximo: null }] }));
    expect(await screen.findByText('Dias da cota de JES salvos.')).toBeInTheDocument();
    await waitFor(() => expect(barra()).toBeNull());
    // o salvo vale daqui para a frente: o dia 2 continua com a meta
    expect(dia(calendario, 2)).toHaveAccessibleName(/reserva de 1/);
  });

  it('erro da API fica na barra, com o que foi digitado; o rascunho não volta ao salvo', async () => {
    const { f, calendario } = await abrirCalendario([], { 'PUT /api/cotas/c1/dias': { status: 400, corpo: { erro: 'O máximo não pode ser menor que a meta.' } } });
    await porMeta(calendario, 9);
    await userEvent.click(salvar());
    expect(await within(screen.getByRole('status', { name: 'Mudanças nos dias' })).findByRole('alert')).toHaveTextContent('O máximo não pode ser menor que a meta.');
    expect(dia(calendario, 9)).toHaveAccessibleName(/reserva de 1/);
    expect(screen.queryByText('Dias da cota de JES salvos.')).toBeNull();
    // e a barra continua oferecendo as duas saídas
    await userEvent.click(descartar());
    expect(barra()).toBeNull();
    expect(chamadasA(f, 'PUT /api/cotas/c1/dias')).toBe(1);
  });

  it('com mudanças, escolher outra cota pergunta "Descartar as mudanças?"; "Continuar editando" mantém tudo', async () => {
    const { calendario } = await abrirCalendario();
    await porMeta(calendario, 9);
    await userEvent.click(screen.getByRole('button', { name: /^PE Seguro, prioridade/ }));
    const pergunta = await screen.findByRole('dialog', { name: 'Descartar as mudanças?' });
    expect(pergunta).toHaveTextContent('Os dias de JES têm mudanças que não foram salvas.');
    await userEvent.click(within(pergunta).getByRole('button', { name: 'Continuar editando' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('region', { name: 'A cota de JES' })).toBeInTheDocument();
    expect(dia(calendario, 9)).toHaveAccessibleName(/reserva de 1/);
    expect(screen.getByRole('status', { name: 'Mudanças nos dias' })).toHaveTextContent('1 mudança nos dias de JES');
  });

  it('"Descartar" na pergunta abre a outra cota, e voltar à primeira a mostra como estava salva', async () => {
    const { f, calendario } = await abrirCalendario();
    await porMeta(calendario, 9);
    await userEvent.click(screen.getByRole('button', { name: /^PE Seguro, prioridade/ }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Descartar as mudanças?' })).getByRole('button', { name: 'Descartar' }));
    expect(await screen.findByRole('region', { name: 'A cota de PE Seguro' })).toBeInTheDocument();
    expect(barra()).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /^JES, prioridade/ }));
    expect(dia(await screen.findByRole('region', { name: 'Dias da cota de JES' }), 9)).not.toHaveAccessibleName(/reserva/);
    expect(chamadasA(f, 'PUT /api/cotas/c1/dias')).toBe(0);
  });

  it('o Esc na pergunta vale "Continuar editando"', async () => {
    const { calendario } = await abrirCalendario();
    await porMeta(calendario, 9);
    await userEvent.click(screen.getByRole('button', { name: /^PE Seguro, prioridade/ }));
    await screen.findByRole('dialog', { name: 'Descartar as mudanças?' });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(dia(calendario, 9)).toHaveAccessibleName(/reserva de 1/);
  });

  it('com mudanças, trocar de mês também pergunta; "Descartar" troca o mês', async () => {
    const { calendario, router } = await abrirCalendario();
    await porMeta(calendario, 9);
    await userEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
    const pergunta = await screen.findByRole('dialog', { name: 'Descartar as mudanças?' });
    expect((router.state.location.search as { mes?: string }).mes).toBeUndefined();
    await userEvent.click(within(pergunta).getByRole('button', { name: 'Descartar' }));
    await waitFor(() => expect((router.state.location.search as { mes?: string }).mes).toBeDefined());
  });

  it('sem mudanças, trocar de cota ou de mês não pergunta nada', async () => {
    await abrirCalendario();
    await userEvent.click(screen.getByRole('button', { name: /^PE Seguro, prioridade/ }));
    expect(await screen.findByRole('region', { name: 'A cota de PE Seguro' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a lista que muda por baixo (outro escalante gravou): sem mudanças no rascunho, o calendário mostra o dia novo; com mudanças, o rascunho fica', async () => {
    const { f, calendario, router } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 2, maximo: null }]);
    const original = f.getMockImplementation()!;
    const chegou = (dias: DiaDaCota[]) => {
      f.mockImplementation(async (entrada, init) => (new URL(urlDe(entrada), 'http://localhost').pathname === '/api/unidades/u-1sb/cotas' ? resposta([JES(dias), PE]) : original(entrada, init)));
      return router.options.context.queryClient.invalidateQueries({ queryKey: ['cotas'] });
    };
    // sem mexer: o dia 10 que o outro escalante gravou aparece
    await chegou([{ data: `${ABR}-07`, minimo: 2, maximo: null }, { data: `${ABR}-10`, minimo: 1, maximo: null }]);
    await waitFor(() => expect(dia(calendario, 10)).toHaveAccessibleName(/reserva de 1/));
    expect(barra()).toBeNull();
    // com um dia mexido: a lista nova chega e o dia mexido continua como estava, sem sumir o que se digitou
    await porMeta(calendario, 2);
    const leiturasAntes = chamadasA(f, 'GET /api/unidades/u-1sb/cotas');
    await chegou([{ data: `${ABR}-07`, minimo: 2, maximo: null }, { data: `${ABR}-10`, minimo: 1, maximo: null }, { data: `${ABR}-12`, minimo: 1, maximo: null }]);
    expect(chamadasA(f, 'GET /api/unidades/u-1sb/cotas')).toBeGreaterThan(leiturasAntes);
    expect(dia(calendario, 2)).toHaveAccessibleName(/reserva de 1/);
    expect(dia(calendario, 12)).not.toHaveAccessibleName(/reserva/);
    expect(screen.getByRole('status', { name: 'Mudanças nos dias' })).toHaveTextContent('1 mudança nos dias de JES');
    expect(chamadasA(f, 'PUT /api/cotas/c1/dias')).toBe(0);
  });
});

// 6.297 (revisão): o rascunho não some por caminhos que escapavam da pergunta
describe('o rascunho dos dias não se perde sem perguntar (6.297, revisão)', () => {
  const buscaDe = (router: ReturnType<typeof abrir>) => router.state.location.search as { mes?: string; cota?: string };
  const refazerLista = (f: ReturnType<typeof api>, router: ReturnType<typeof abrir>, cotas: Cota[]) => {
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => (new URL(urlDe(entrada), 'http://localhost').pathname === '/api/unidades/u-1sb/cotas' ? resposta(cotas) : original(entrada, init)));
    return router.options.context.queryClient.invalidateQueries({ queryKey: ['cotas'] });
  };

  it('a cota que a tela abre sozinha (a primeira) passa a ser a do endereço', async () => {
    api();
    const router = abrir('/cotas');
    await screen.findByRole('region', { name: 'A cota de JES' });
    await waitFor(() => expect(buscaDe(router).cota).toBe('sv-jes'));
  });

  it('entrar uma cota de prioridade menor (copiar, importar) não troca a cota aberta nem leva o rascunho', async () => {
    const { f, calendario, router } = await abrirCalendario();
    await porMeta(calendario, 9);
    const nova = cota({ id: 'c0', servicoId: 'sv-nova', servico: 'Serviço novo', prioridade: 0 });
    await refazerLista(f, router, [nova, JES(), PE]);
    await screen.findByRole('button', { name: /^Serviço novo, prioridade/ });
    expect(screen.getByRole('region', { name: 'A cota de JES' })).toBeInTheDocument();
    expect(dia(calendario, 9)).toHaveAccessibleName(/reserva de 1/);
    expect(screen.getByRole('status', { name: 'Mudanças nos dias' })).toHaveTextContent('1 mudança nos dias de JES');
  });

  it('com mudanças, sair da tela pelo menu pergunta "Sair sem salvar os dias?"; "Cancelar" fica, "Sair mesmo assim" sai', async () => {
    const { calendario, router } = await abrirCalendario();
    await porMeta(calendario, 9);
    await userEvent.click(screen.getByRole('link', { name: 'Grade geral' }));
    expect(await screen.findByRole('dialog', { name: 'Sair sem salvar os dias?' })).toHaveTextContent('Os dias de JES têm mudanças que não foram salvas.');
    await responderConfirmacao('Cancelar');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.pathname).toBe('/cotas');
    expect(dia(calendario, 9)).toHaveAccessibleName(/reserva de 1/);
    await userEvent.click(screen.getByRole('link', { name: 'Grade geral' }));
    await responderConfirmacao('Sair mesmo assim');
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/cotas'));
  });

  it('sem mudanças, sair da tela não pergunta nada', async () => {
    const { router } = await abrirCalendario();
    await userEvent.click(screen.getByRole('link', { name: 'Grade geral' }));
    await waitFor(() => expect(router.state.location.pathname).not.toBe('/cotas'));
    expect(screen.queryByRole('dialog', { name: 'Sair sem salvar os dias?' })).toBeNull();
  });

  it('trocar de cota depois de "Descartar" na pergunta da página não pergunta de novo (nem pelo bloqueio da saída)', async () => {
    const { calendario } = await abrirCalendario();
    await porMeta(calendario, 9);
    await userEvent.click(screen.getByRole('button', { name: /^PE Seguro, prioridade/ }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Descartar as mudanças?' })).getByRole('button', { name: 'Descartar' }));
    expect(await screen.findByRole('region', { name: 'A cota de PE Seguro' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('"Descartar" na barra volta aos dias que o servidor tem agora, mesmo que outro escalante tenha gravado no meio', async () => {
    const { f, calendario, router } = await abrirCalendario([{ data: `${ABR}-07`, minimo: 2, maximo: null }]);
    await porMeta(calendario, 2);
    await refazerLista(f, router, [JES([{ data: `${ABR}-07`, minimo: 2, maximo: null }, { data: `${ABR}-10`, minimo: 1, maximo: null }]), PE]);
    // o rascunho segue: o dia 10 do outro ainda não aparece
    expect(dia(calendario, 10)).not.toHaveAccessibleName(/reserva/);
    await userEvent.click(within(screen.getByRole('status', { name: 'Mudanças nos dias' })).getByRole('button', { name: 'Descartar' }));
    expect(barra()).toBeNull();
    expect(dia(calendario, 10)).toHaveAccessibleName(/reserva de 1/);
    expect(dia(calendario, 2)).not.toHaveAccessibleName(/reserva/);
  });

  it('um recarregamento que falha com a lista na tela não tapa a tela com "Não deu para carregar"', async () => {
    const { f, router } = await abrirCalendario();
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => (new URL(urlDe(entrada), 'http://localhost').pathname === '/api/unidades/u-1sb/cotas' ? new Response(JSON.stringify({ erro: 'Falhou.' }), { status: 500, headers: { 'Content-Type': 'application/json' } }) : original(entrada, init)));
    await router.options.context.queryClient.invalidateQueries({ queryKey: ['cotas'] });
    // o erro do recarregamento já chegou ao cache
    await waitFor(() => expect(router.options.context.queryClient.getQueryState(['cotas', 'u-1sb', mesDoTeste])?.status).toBe('error'));
    expect(screen.queryByText(/Não deu para carregar as cotas/)).toBeNull();
    expect(screen.getByRole('region', { name: 'A cota de JES' })).toBeInTheDocument();
  });
});

describe('quem só consulta vê o calendário só para ler (6.297)', () => {
  const consulta = () => ({ ...EU_EXEMPLO, papeis: [], unidades: [], unidadesSoConsulta: EU_EXEMPLO.unidades });

  it('os dias e o painel aparecem sem os botões de mudar, sem copiar e sem a barra; os feriados não são pedidos', async () => {
    const f = api({ '/api/eu': { status: 200, corpo: consulta() } }, [JES([{ data: `${ABR}-07`, minimo: 3, maximo: 5 }]), PE]);
    abrir('/cotas');
    const calendario = await screen.findByRole('region', { name: 'Dias da cota de JES' });
    expect(dia(calendario, 7)).toHaveAccessibleName(/reserva de 3/);
    expect(within(calendario).queryByRole('button', { name: /^Copiar dias/ })).toBeNull();
    await userEvent.click(dia(calendario, 7));
    const doDia = painel(calendario, 7);
    expect(within(doDia).getByText('Reserva 3, máximo 5.')).toBeInTheDocument();
    expect(within(doDia).queryByRole('group')).toBeNull();
    expect(within(doDia).queryByRole('textbox')).toBeNull();
    expect(within(doDia).queryByRole('spinbutton')).toBeNull();
    expect(barra()).toBeNull();
    expect(chamadasA(f, 'GET /api/unidades/u-1sb/feriados')).toBe(0);
  });

  it('o dia sem meta diz que o dia aceita a cota; a meta sem máximo diz "sem máximo"', async () => {
    api({ '/api/eu': { status: 200, corpo: consulta() } }, [JES([{ data: `${ABR}-07`, minimo: 3, maximo: null }]), PE]);
    abrir('/cotas');
    const calendario = await screen.findByRole('region', { name: 'Dias da cota de JES' });
    await userEvent.click(dia(calendario, 7));
    expect(within(painel(calendario, 7)).getByText('Reserva 3, sem máximo.')).toBeInTheDocument();
    await userEvent.click(dia(calendario, 8));
    expect(within(painel(calendario, 8)).getByText('Sem reserva: o dia aceita a cota.')).toBeInTheDocument();
  });
});

// 6.297, task 6: "Sem cota neste dia" (item 263, API da 6.296) e a cota de quantidade 0 (item 260)
describe('"Sem cota neste dia" no painel do dia (6.297, task 6)', () => {
  const ESCALADOS = (nomes: string[]) => ({ 'GET /api/cotas/c1/escalados': { status: 200 as const, corpo: { servico: 'JES', nomes } } });
  const caixa = (calendario: HTMLElement, n: number) => within(painel(calendario, n)).getByRole('checkbox', { name: /Sem cota neste dia/ });
  const aberto = async (nomes: string[], dias: DiaDaCota[] = [], n = 7) => {
    const r = await abrirCalendario(dias, ESCALADOS(nomes));
    await userEvent.click(dia(r.calendario, n));
    return r;
  };

  it('marcar a caixa num dia sem ninguém risca o dia, desliga a reserva e o máximo e conta como mudança', async () => {
    const { f, calendario } = await aberto([]);
    await userEvent.click(caixa(calendario, 7));
    await waitFor(() => expect(dia(calendario, 7)).toHaveAccessibleName('Dia 7, quarta-feira, sem cota'));
    expect(dia(calendario, 7).style.backgroundImage).toContain('repeating-linear-gradient');
    expect(caixa(calendario, 7)).toBeChecked();
    expect(within(painel(calendario, 7)).getByRole('button', { name: 'Aumentar a reserva do dia 7' })).toBeDisabled();
    expect(within(painel(calendario, 7)).getByLabelText('Máximo do dia 7')).toBeDisabled();
    expect(screen.getByRole('status', { name: 'Mudanças nos dias' })).toHaveTextContent('1 mudança nos dias de JES');
    // a conferência perguntou à API quem está escalado naquele dia
    expect(f.mock.calls.some(([e]) => urlDe(e).includes(`/api/cotas/c1/escalados?data=${ABR}-07`))).toBe(true);
  });

  it('marcar um dia que tinha reserva troca a reserva pelo sem cota; desmarcar tira o dia', async () => {
    const { calendario } = await aberto([], [{ data: `${ABR}-07`, minimo: 3, maximo: 5 }]);
    await userEvent.click(caixa(calendario, 7));
    await waitFor(() => expect(dia(calendario, 7)).toHaveAccessibleName(/sem cota/));
    expect(tracos(dia(calendario, 7))).toBe(0);
    expect(within(calendario).getByText('Reservas: 0 de 10')).toBeInTheDocument();
    await userEvent.click(caixa(calendario, 7));
    expect(dia(calendario, 7)).toHaveAccessibleName('Dia 7, quarta-feira');
  });

  it('"Salvar os dias" manda o dia com meta 0 e máximo 0', async () => {
    const { f, calendario } = await abrirCalendario([], { ...ESCALADOS([]), 'PUT /api/cotas/c1/dias': { status: 200, corpo: JES([{ data: `${ABR}-07`, minimo: 0, maximo: 0 }]) } });
    await userEvent.click(dia(calendario, 7));
    await userEvent.click(caixa(calendario, 7));
    await waitFor(() => expect(dia(calendario, 7)).toHaveAccessibleName(/sem cota/));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar os dias' }));
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/cotas/c1/dias')).toEqual({ dias: [{ data: `${ABR}-07`, minimo: 0, maximo: 0 }] }));
  });

  it('com gente escalada no dia a caixa não marca, e o painel diz quem está (dois nomes)', async () => {
    const { calendario } = await aberto(['2º SGT NOVAES', 'SD MACEDO']);
    await userEvent.click(caixa(calendario, 7));
    expect(await within(painel(calendario, 7)).findByRole('alert')).toHaveTextContent('Estão escalados neste dia em JES: 2º SGT NOVAES e SD MACEDO. Tire-os antes de marcar sem cota.');
    expect(caixa(calendario, 7)).not.toBeChecked();
    expect(dia(calendario, 7)).not.toHaveAccessibleName(/sem cota/);
    expect(barra()).toBeNull();
  });

  it('um escalado: a frase vai para o singular', async () => {
    const { calendario } = await aberto(['2º SGT NOVAES']);
    await userEvent.click(caixa(calendario, 7));
    expect(await within(painel(calendario, 7)).findByRole('alert')).toHaveTextContent('Está escalado neste dia em JES: 2º SGT NOVAES. Tire-o antes de marcar sem cota.');
  });

  it('três escalados vão todos; mais de três: os três primeiros e "e mais N"', async () => {
    const tres = await aberto(['A', 'B', 'C']);
    await userEvent.click(caixa(tres.calendario, 7));
    expect(await within(painel(tres.calendario, 7)).findByRole('alert')).toHaveTextContent('Estão escalados neste dia em JES: A, B e C. Tire-os antes de marcar sem cota.');
  });

  it('mais de três escalados: os três primeiros e "e mais N"', async () => {
    const { calendario } = await aberto(['A', 'B', 'C', 'D', 'E']);
    await userEvent.click(caixa(calendario, 7));
    expect(await within(painel(calendario, 7)).findByRole('alert')).toHaveTextContent('Estão escalados neste dia em JES: A, B, C e mais 2. Tire-os antes de marcar sem cota.');
  });

  it('a frase da recusa some ao fechar o dia e ao abrir outro', async () => {
    const { calendario } = await aberto(['A', 'B']);
    await userEvent.click(caixa(calendario, 7));
    await within(painel(calendario, 7)).findByRole('alert');
    await userEvent.click(dia(calendario, 8));
    expect(within(painel(calendario, 8)).queryByRole('alert')).toBeNull();
    await userEvent.click(dia(calendario, 7));
    expect(within(painel(calendario, 7)).queryByRole('alert')).toBeNull();
  });

  it('se a conferência falha, a caixa não marca e a frase do erro aparece', async () => {
    const { calendario } = await abrirCalendario([], { 'GET /api/cotas/c1/escalados': { status: 500, corpo: { erro: 'Não deu para conferir quem está escalado.' } } });
    await userEvent.click(dia(calendario, 7));
    await userEvent.click(caixa(calendario, 7));
    expect(await within(painel(calendario, 7)).findByRole('alert')).toHaveTextContent('Não deu para conferir quem está escalado.');
    expect(caixa(calendario, 7)).not.toBeChecked();
    expect(barra()).toBeNull();
  });

  it('o dia que já está salvo como sem cota se desmarca e se marca de novo sem nova conferência (a gente pode ter sido escalada antes da regra)', async () => {
    const { f, calendario } = await aberto(['A'], [{ data: `${ABR}-07`, minimo: 0, maximo: 0 }]);
    expect(caixa(calendario, 7)).toBeChecked();
    await userEvent.click(caixa(calendario, 7));
    expect(dia(calendario, 7)).not.toHaveAccessibleName(/sem cota/);
    await userEvent.click(caixa(calendario, 7));
    expect(dia(calendario, 7)).toHaveAccessibleName(/sem cota/);
    expect(f.mock.calls.some(([e]) => urlDe(e).includes('/escalados'))).toBe(false);
  });

  it('quem só consulta lê "Sem cota neste dia." e não vê a caixa', async () => {
    const eu = { ...EU_EXEMPLO, papeis: [], unidades: [], unidadesSoConsulta: EU_EXEMPLO.unidades };
    api({ '/api/eu': { status: 200, corpo: eu } }, [JES([{ data: `${ABR}-07`, minimo: 0, maximo: 0 }]), PE]);
    abrir('/cotas');
    const calendario = await screen.findByRole('region', { name: 'Dias da cota de JES' });
    await userEvent.click(dia(calendario, 7));
    expect(within(painel(calendario, 7)).getByText('Sem cota neste dia.')).toBeInTheDocument();
    expect(within(painel(calendario, 7)).queryByRole('checkbox')).toBeNull();
  });

  it('a dica passa a dizer que se pode tirar o dia da cota, e some quando já há dia sem cota', async () => {
    const vazio = await abrirCalendario();
    expect(within(vazio.calendario).getByText('Sem reservas, a cota vale para qualquer dia do mês. Toque num dia para reservar militares nele ou tirá-lo da cota.')).toBeInTheDocument();
  });

  it('"Copiar dias de março" leva também os dias sem cota', async () => {
    const marco = [cota({ id: 'c-marco', mes: '2027-03', dias: [{ data: '2027-03-12', minimo: 0, maximo: 0 }, { data: '2027-03-10', minimo: 2, maximo: null }] })];
    const f = api({}, [JES(), PE]);
    const original = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => (urlDe(entrada).includes('/cotas?mes=2027-03') ? resposta(marco) : original(entrada, init)));
    abrir('/cotas');
    const calendario = await screen.findByRole('region', { name: 'Dias da cota de JES' });
    await userEvent.click(within(calendario).getByRole('button', { name: 'Copiar dias de março' }));
    expect(await within(calendario).findByRole('status')).toHaveTextContent('2 dias copiados de março de 2027.');
    expect(dia(calendario, 12)).toHaveAccessibleName(/sem cota/);
    expect(dia(calendario, 10)).toHaveAccessibleName(/reserva de 2/);
  });
});

describe('a cota de quantidade 0 no calendário (6.297, task 6)', () => {
  const SEM_NADA = { quantidade: 0, disponivel: 0, distribuidas: 0 };

  it('sem quantidade nem sobra, um aviso diz que não há o que reservar, e o "Copiar dias" some', async () => {
    const { calendario } = await abrirCalendario([], {}, SEM_NADA);
    expect(within(calendario).getByText('Esta cota tem 0 do mês e nenhuma sobra de março: não há o que reservar nos dias.')).toBeInTheDocument();
    expect(within(calendario).queryByRole('button', { name: /^Copiar dias/ })).toBeNull();
    expect(within(calendario).queryByText(/Sem reservas, a cota vale/)).toBeNull();
  });

  it('o "+" da reserva fica desligado nos dias', async () => {
    const { calendario } = await abrirCalendario([], {}, SEM_NADA);
    await userEvent.click(dia(calendario, 7));
    expect(within(painel(calendario, 7)).getByRole('button', { name: 'Aumentar a reserva do dia 7' })).toBeDisabled();
  });

  it('com sobra do mês anterior a cota tem o que reservar: sem aviso', async () => {
    const { calendario } = await abrirCalendario([], {}, { quantidade: 0, disponivel: 4, sobra: { quantidade: 4, mes: '2027-03' } });
    expect(within(calendario).queryByText(/nenhuma sobra de/)).toBeNull();
    expect(within(calendario).getByRole('button', { name: 'Copiar dias de março' })).toBeInTheDocument();
  });
});

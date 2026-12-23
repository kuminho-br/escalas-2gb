import type { BlocoDaGrade, EscalaDoMes, GradeDoMes, LinhaDaGrade, OpcaoDeServico, PainelDoDia } from 'contratos';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdicionarServico } from '@/componentes/grade/AdicionarServico';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// O painel do dia da Grade geral: dezembro de 2026, o CABO no dia 10 (quinta), de Pronto A (ABT, Combatente) com o acúmulo de Motorista do ABT.
fixarHoje(); // hoje fixo no mês em que o arquivo foi escrito: nada aqui depende do dia em que a suíte roda

const MES = '2026-12';
const DIA = `${MES}-10`;
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const BLOCO: BlocoDaGrade = { alocacaoId: 'a-1', servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00' };
const CABO: LinhaDaGrade = {
  militarId: 'm-CABO', posto: 'SD', nomeGuerra: 'CABO', matricula: '100001-1', jornada: 'pronto', dias: { [DIA]: [BLOCO] }, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0,
};
const GRADE: GradeDoMes = { mes: MES, dias: DIAS, grupos: [{ chave: 'eq-alfa', nome: 'Alfa', linhas: [CABO] }] };
const opcao = (o: Partial<OpcaoDeServico>): OpcaoDeServico => ({
  escalaId: 'e-ord', escala: 'Ordinário', inicio: '08:00', fim: '20:00', guarnicaoId: null, guarnicao: null, funcaoId: null, funcao: null,
  servicos: [{ servicoId: 's-pronto', turnoId: 't-a', nome: 'Pronto', semVoluntariado: false }], semVoluntariado: false, ordinario: true, ...o,
});
const PAINEL: PainelDoDia = {
  semLancar: null,
  militar: { militarId: 'm-CABO', posto: 'SD', nomeGuerra: 'CABO', matricula: '100001-1', equipe: 'Alfa', jornada: 'pronto', cnh: ['D'], voluntarioPjes: true },
  data: DIA,
  afastamento: null,
  disponibilidade: [{ inicio: '08:00', fim: '20:00' }],
  servicos: [
    {
      alocacaoId: 'a-1', escalaId: 'e-ord', escala: 'Ordinário', servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00', guarnicao: 'ABT', funcao: 'Combatente', acumulaCom: ['Motorista ABT'],
    },
  ],
  choques: [],
  opcoes: [
    opcao({ inicio: '20:00', fim: '08:00', guarnicaoId: 'g-abt', guarnicao: 'ABT', funcaoId: 'f-mot', funcao: 'Motorista', servicos: [{ servicoId: 's-pronto', turnoId: 't-b', nome: 'Pronto', semVoluntariado: false }] }),
    opcao({ servicos: [{ servicoId: 's-pronto', turnoId: 't-a', nome: 'Pronto', semVoluntariado: false }, { servicoId: 's-jes', turnoId: 't-jes', nome: 'JES', semVoluntariado: true }] }),
  ],
};
const ROTA_GRADE = `GET /api/unidades/u-1sb/grade/${MES}`;
// 6.251: depois de escalar ou remover, a Grade relê só a linha do militar
const ROTA_LINHAS = `GET /api/unidades/u-1sb/grade/${MES}/linhas`;
const LINHAS_DO_CABO = { status: 200, corpo: { grupos: [{ chave: 'eq-alfa', linhas: [CABO] }] } };
const ROTA_PAINEL = `GET /api/unidades/u-1sb/grade/${MES}/militares/m-CABO/dias/${DIA}`;
const ESCALA: EscalaDoMes = { escalaId: 'e-ord', unidadeId: 'u-1sb', nome: 'Ordinário', mes: MES, dias: [], resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 }, estado: { estado: 'rascunho', emRetificacao: false, em: null, por: null }, podePublicar: false, podeAlterarPassado: false };
const ABERTA = `/grade?mes=${MES}&militar=m-CABO&dia=${DIA}`;

function api(painel: PainelDoDia = PAINEL, extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [ROTA_GRADE]: { status: 200, corpo: GRADE },
    [ROTA_PAINEL]: { status: 200, corpo: painel },
    ...extra,
  });
}
const painel = () => screen.findByRole('complementary', { name: 'Dia de SD CABO' });

describe('grade geral: o painel do dia', () => {
  // fora do vínculo sem horários marcados, o painel não diz que ele "não marcou": o voluntariado de quem não é daqui no mês nem vem
  it('com semLancar e sem horários, o painel não fala do voluntariado', async () => {
    api({ ...PAINEL, opcoes: [], disponibilidade: [], semLancar: 'Fora do período em que este militar está nesta unidade.' });
    abrir(ABERTA);
    const p = await painel();
    await within(p).findByText('Fora do período em que este militar está nesta unidade.');
    expect(within(p).queryByText(/no voluntariado|Não marcou voluntariado/)).toBeNull();
  });

  it('com semLancar, mostra o motivo e não o botão de adicionar', async () => {
    api({ ...PAINEL, opcoes: [], semLancar: 'Fora do período em que este militar está nesta unidade.' });
    abrir(ABERTA);
    const p = await painel();
    expect(await within(p).findByText('Fora do período em que este militar está nesta unidade.')).toBeInTheDocument();
    expect(within(p).queryByRole('button', { name: 'Adicionar serviço neste dia' })).toBeNull();
    // o que já está no dia continua com as ações dele
    expect(within(p).getByRole('button', { name: 'Remover' })).toBeInTheDocument();
  });

  it('o cartão risca quem saiu e mostra o novo e o número da permuta', async () => {
    const servico = { ...PAINEL.servicos[0]!, permuta: { id: 'p-12', numero: '12/2026', deixou: { posto: 'CB', nomeGuerra: 'FARIAS' } } };
    api({ ...PAINEL, servicos: [servico] });
    abrir(ABERTA);
    const cartao = within(await screen.findByRole('listitem', { name: /^Pronto A,/ }));
    // quem saiu aparece riscado, o novo (o militar do painel) logo depois, e o número da permuta
    const riscado = cartao.getByText('CB FARIAS');
    expect(riscado.tagName).toBe('S');
    expect(cartao.getByText('SD CABO')).toBeInTheDocument();
    expect(cartao.getByText('Permuta nº 12/2026')).toBeInTheDocument();
    expect(riscado.compareDocumentPosition(cartao.getByText('SD CABO')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // sem permuta, o cartão não tem nada disso
  });

  it('abrir com militar e dia na busca mostra o militar, os horários marcados e os serviços', async () => {
    api();
    abrir(ABERTA);
    const p = await painel();
    expect(within(p).getByRole('heading', { name: 'SD CABO' })).toBeInTheDocument();
    expect(within(p).getByText(/100001-1/)).toBeInTheDocument();
    expect(within(p).getByText(/Alfa/)).toBeInTheDocument();
    expect(within(p).getByText('CNH D')).toBeInTheDocument();
    expect(within(p).getByText('Voluntário PJES')).toBeInTheDocument();
    expect(within(p).getByText('quinta, 10/12/2026')).toBeInTheDocument();
    expect(within(p).getByText('Marcou 08h–20h no voluntariado.')).toBeInTheDocument();
    const servico = within(p).getByRole('listitem', { name: 'Pronto A, 08h–20h' });
    expect(within(servico).getByText('Ordinário · ABT, Combatente')).toBeInTheDocument();
    expect(within(servico).getByText('Acumula Motorista ABT.')).toBeInTheDocument();
    // a célula escolhida da grade fica marcada
    expect(screen.getByRole('button', { name: 'SD CABO, dia 10: Pronto A' })).toHaveAttribute('data-escolhida');
  });

  it('ao abrir o painel, a célula escolhida rola para ficar à vista', async () => {
    const rolar = vi.fn();
    // o jsdom não tem scrollIntoView
    Object.defineProperty(Element.prototype, 'scrollIntoView', { value: rolar, configurable: true, writable: true });
    try {
      api();
      abrir(ABERTA);
      await painel();
      await waitFor(() => expect(rolar).toHaveBeenCalledWith({ inline: 'nearest', block: 'nearest' }));
      expect(rolar.mock.contexts.at(-1)).toBe(screen.getByRole('button', { name: 'SD CABO, dia 10: Pronto A' }));
    } finally {
      delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it('sem nada marcado, afastado e com choque: as frases do dia', async () => {
    api({ ...PAINEL, disponibilidade: [], afastamento: { tipo: 'Férias', inicio: '2026-12-08', fim: '2026-12-12' }, choques: ['Choque de horário: Pronto A (08h–20h) com JES A (08h–20h)'], opcoes: [] });
    abrir(ABERTA);
    const p = await painel();
    expect(within(p).getByText('Não marcou voluntariado neste dia.')).toBeInTheDocument();
    expect(within(p).getByText(/^Afastado:/)).toHaveTextContent('Afastado: Férias, de 8 a 12/12/2026');
    expect(within(p).getByText('Choque de horário: Pronto A (08h–20h) com JES A (08h–20h)')).toHaveClass('text-alerta');
    await userEvent.click(within(p).getByRole('button', { name: 'Adicionar serviço neste dia' }));
    expect(await within(p).findByText('Nenhum serviço disponível para ele neste dia.')).toBeInTheDocument();
  });

  it('"Fechar" tira militar e dia da busca', async () => {
    api();
    const router = abrir(ABERTA);
    await userEvent.click(within(await painel()).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('militar'));
    expect(router.state.location.search).not.toHaveProperty('dia');
    expect(screen.queryByRole('complementary', { name: 'Dia de SD CABO' })).toBeNull();
  });
});

describe('grade geral: teclado e celular (achado da revisão final)', () => {
  const matchMediaOriginal = window.matchMedia;
  afterEach(() => {
    window.matchMedia = matchMediaOriginal;
  });

  it('ao abrir, o foco vai para o painel; Esc fecha; ao fechar, o foco volta à célula', async () => {
    api();
    const router = abrir(ABERTA);
    const p = await painel();
    await waitFor(() => expect(p).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('militar'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'SD CABO, dia 10: Pronto A' })).toHaveFocus());
  });

  it('"Fechar" também devolve o foco à célula', async () => {
    api();
    abrir(ABERTA);
    await userEvent.click(within(await painel()).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'SD CABO, dia 10: Pronto A' })).toHaveFocus());
  });

  it('no celular o painel cobre a tela e a grade atrás fica inerte; no computador, não', async () => {
    api();
    window.matchMedia = vi.fn().mockImplementation((consulta: string) => ({ matches: true, media: consulta, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as never;
    abrir(ABERTA);
    await painel();
    expect(document.querySelector('[data-grade]')).toHaveAttribute('inert');
  });

  it('no computador a grade continua ativa', async () => {
    api();
    abrir(ABERTA);
    await painel();
    expect(document.querySelector('[data-grade]')).not.toHaveAttribute('inert');
  });
});

describe('grade geral: adicionar serviço neste dia', () => {
  const noite = { inicio: '20:00', fim: '08:00' };
  const dia = { inicio: '08:00', fim: '20:00' };
  const pronto = (turnoId: string, semVoluntariado = false) => ({ servicoId: 's-pronto', turnoId, nome: 'Pronto', semVoluntariado });
  const jes = { servicoId: 's-jes', turnoId: 't-jes', nome: 'JES', semVoluntariado: true };
  const vaga = (guarnicaoId: string, guarnicao: string, funcaoId: string, funcao: string) => ({ guarnicaoId, guarnicao, funcaoId, funcao });
  // o Ordinário, com duas guarnições nos dois turnos, e o Bioma (Operações), com uma guarnição só
  const COM_ABAS: PainelDoDia = {
    ...PAINEL,
    opcoes: [
      opcao({ ...noite, ...vaga('g-abt', 'ABT', 'f-mot', 'Motorista'), servicos: [pronto('t-b')] }),
      opcao({ ...noite, ...vaga('g-abt', 'ABT', 'f-comb', 'Combatente'), servicos: [pronto('t-b')] }),
      opcao({ ...noite, ...vaga('g-res', 'Resgate', 'f-chefe', 'Chefe'), servicos: [pronto('t-b')] }),
      opcao({ ...noite, servicos: [pronto('t-b')] }),
      opcao({ ...dia, ...vaga('g-abt', 'ABT', 'f-comb', 'Combatente'), servicos: [pronto('t-a'), jes] }),
      opcao({ ...dia, ...vaga('g-res', 'Resgate', 'f-chefe', 'Chefe'), servicos: [pronto('t-a')] }),
      opcao({ ...dia, servicos: [pronto('t-a'), jes] }),
      opcao({ escalaId: 'e-bioma', escala: 'Bioma', ordinario: false, inicio: '00:00', fim: '08:00', ...vaga('g-bio', 'Bioma 1', 'f-mot', 'Motorista'), servicos: [{ servicoId: 's-bioma', turnoId: 't-bio', nome: 'Bioma', semVoluntariado: true }], semVoluntariado: true }),
      opcao({ escalaId: 'e-bioma', escala: 'Bioma', ordinario: false, inicio: '00:00', fim: '08:00', ...vaga('g-bio', 'Bioma 1', 'f-comb', 'Combatente'), servicos: [{ servicoId: 's-bioma', turnoId: 't-bio', nome: 'Bioma', semVoluntariado: true }], semVoluntariado: true }),
      opcao({ escalaId: 'e-bioma', escala: 'Bioma', ordinario: false, inicio: '00:00', fim: '08:00', servicos: [{ servicoId: 's-bioma', turnoId: 't-bio', nome: 'Bioma', semVoluntariado: true }], semVoluntariado: true }),
    ],
  };
  const abrirAdicionar = async (painelDoDia: PainelDoDia, extra: Parameters<typeof simularApi>[0] = {}) => {
    const f = api(painelDoDia, extra);
    abrir(ABERTA);
    const p = await painel();
    await userEvent.click(within(p).getByRole('button', { name: 'Adicionar serviço neste dia' }));
    return { f, p };
  };
  // 6.261: o lançamento de vários, tudo ou nada, e as linhas da Grade do militar na resposta
  const POST_VARIAS = `POST /api/unidades/u-1sb/grade/${MES}/militares/m-CABO/dias/${DIA}/alocacoes`;
  const CRIADAS = { status: 201, corpo: { alocacoes: ['a-nova'], linhas: { grupos: [{ chave: 'eq-alfa', linhas: [CABO] }] } } };
  const grupo = (p: HTMLElement, servico: string) => within(p).getByRole('region', { name: servico });
  const textos = (lista: HTMLElement) => within(lista).getAllByRole('option').map((o) => o.textContent);
  // com mais de uma linha no serviço, o nome da lista leva o número da linha: "Turno de Pronto (2)"
  const turnoDe = (p: HTMLElement, servico: string, n = 0) => within(grupo(p, servico)).getByLabelText(n === 0 ? `Turno de ${servico}` : `Turno de ${servico} (${n})`);
  const funcaoDe = (p: HTMLElement, servico: string, n = 0) => within(grupo(p, servico)).getByLabelText(n === 0 ? `Função de ${servico}` : `Função de ${servico} (${n})`);
  const escalar = (p: HTMLElement) => within(p).getByRole('button', { name: /^Escalar/ });

  it('abas Ordinário e Operações com o número de serviços; abre no Ordinário', async () => {
    const { p } = await abrirAdicionar(COM_ABAS);
    // o Ordinário tem dois serviços (Pronto e JES) e as Operações um (Bioma)
    expect(within(p).getByRole('tab', { name: 'Ordinário (2)' })).toHaveAttribute('aria-selected', 'true');
    expect(within(p).getByRole('tab', { name: 'Operações (1)' })).toHaveAttribute('aria-selected', 'false');
    await userEvent.click(within(p).getByRole('tab', { name: 'Operações (1)' }));
    expect(within(p).getByRole('heading', { name: 'Bioma' })).toBeInTheDocument();
  });

  it('as abas ocupam a largura toda do painel, e cada aba tem o seu painel separado, com borda', async () => {
    const { p } = await abrirAdicionar(COM_ABAS);
    expect(within(p).getByRole('tablist')).toHaveClass('w-full');
    for (const aba of within(p).getAllByRole('tab')) expect(aba).toHaveClass('flex-1');
    const painel = within(p).getByRole('tabpanel');
    expect(painel).toHaveClass('border', 'rounded-lg');
    // o painel da aba que não está aberta não aparece junto
    expect(within(p).getAllByRole('tabpanel')).toHaveLength(1);
    await userEvent.click(within(p).getByRole('tab', { name: 'Operações (1)' }));
    expect(within(p).getByRole('tabpanel')).toHaveClass('border', 'rounded-lg');
  });

  it('com opções só de operações, abre em Operações e o Ordinário fica desabilitado', async () => {
    const soBioma: PainelDoDia = { ...PAINEL, opcoes: COM_ABAS.opcoes.filter((o) => !o.ordinario) };
    const { p } = await abrirAdicionar(soBioma);
    expect(within(p).getByRole('tab', { name: 'Operações (1)' })).toHaveAttribute('aria-selected', 'true');
    expect(within(p).getByRole('tab', { name: 'Ordinário (0)' })).toBeDisabled();
    expect(within(p).getByRole('heading', { name: 'Bioma' })).toBeInTheDocument();
  });

  it('um grupo por serviço, separados por um fio: o primeiro sem fio em cima, os outros com', async () => {
    const { p } = await abrirAdicionar(COM_ABAS);
    expect(within(p).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Pronto', 'JES']);
    expect(grupo(p, 'Pronto')).toHaveClass('first:border-t-0');
    expect(grupo(p, 'JES')).toHaveClass('border-t', 'pt-3');
  });

  it('o turno e a função ficam na mesma linha; a função começa em "Sem função" e desligada até escolher o turno', async () => {
    const { p } = await abrirAdicionar(COM_ABAS);
    const turno = turnoDe(p, 'Pronto');
    const funcao = funcaoDe(p, 'Pronto');
    expect(turno.parentElement).toBe(funcao.parentElement);
    expect(turno).toHaveValue('');
    expect(textos(turno)).toEqual(['Sem turno', '20h–08h', '08h–20h']);
    expect(funcao).toBeDisabled();
    expect(funcao).toHaveDisplayValue('Sem função');
    await userEvent.selectOptions(turno, 't-b');
    expect(funcao).toBeEnabled();
    // as vagas daquele turno: "Guarnição · Função" quando há mais de uma guarnição, "Sem função" primeiro
    expect(textos(funcao)).toEqual(['Sem função', 'ABT · Motorista', 'ABT · Combatente', 'Resgate · Chefe']);
    // numa escala de uma guarnição só, a lista mostra só a função
    await userEvent.click(within(p).getByRole('tab', { name: 'Operações (1)' }));
    await userEvent.selectOptions(turnoDe(p, 'Bioma'), 't-bio');
    expect(textos(funcaoDe(p, 'Bioma'))).toEqual(['Sem função', 'Motorista', 'Combatente']);
  });

  it('um só "Escalar" por aba, e nenhum botão por turno', async () => {
    const { p } = await abrirAdicionar(COM_ABAS);
    expect(within(p).getAllByRole('button', { name: /^Escalar/ })).toHaveLength(1);
    expect(escalar(p)).toHaveTextContent(/^Escalar$/);
    await userEvent.click(within(p).getByRole('tab', { name: 'Operações (1)' }));
    expect(within(p).getAllByRole('button', { name: /^Escalar/ })).toHaveLength(1);
  });

  it('o "+ turno" acrescenta outro par de listas para o mesmo serviço, sem repetir o turno já escolhido, e some quando não há mais turno', async () => {
    const { p } = await abrirAdicionar(COM_ABAS);
    // o JES tem um turno só: não há o que acrescentar
    expect(within(grupo(p, 'JES')).queryByRole('button', { name: 'Acrescentar turno de JES' })).toBeNull();
    await userEvent.selectOptions(turnoDe(p, 'Pronto'), 't-b');
    await userEvent.click(within(grupo(p, 'Pronto')).getByRole('button', { name: 'Acrescentar turno de Pronto' }));
    // a segunda linha só oferece o turno que a primeira não escolheu
    expect(textos(turnoDe(p, 'Pronto', 2))).toEqual(['Sem turno', '08h–20h']);
    expect(textos(turnoDe(p, 'Pronto', 1))).toEqual(['Sem turno', '20h–08h', '08h–20h']);
    expect(funcaoDe(p, 'Pronto', 2)).toBeDisabled();
    // dois turnos, dois pares: já não há turno para acrescentar
    expect(within(grupo(p, 'Pronto')).queryByRole('button', { name: 'Acrescentar turno de Pronto' })).toBeNull();
  });

  it('na diária não há "+ turno" (RN-36: um turno por dia)', async () => {
    const diaria = (turnoId: string) => ({ servicoId: 's-bioma', turnoId, nome: 'Bioma', semVoluntariado: false, tipo: 'diaria' as const });
    const comDiaria: PainelDoDia = { ...PAINEL, opcoes: [
      opcao({ escalaId: 'e-bioma', escala: 'Bioma', ordinario: false, inicio: '00:00', fim: '08:00', servicos: [diaria('t-b1')] }),
      opcao({ escalaId: 'e-bioma', escala: 'Bioma', ordinario: false, inicio: '08:00', fim: '16:00', servicos: [diaria('t-b2')] }),
    ] };
    const { p } = await abrirAdicionar(comDiaria);
    expect(textos(turnoDe(p, 'Bioma'))).toEqual(['Sem turno', '00h–08h', '08h–16h']);
    expect(within(grupo(p, 'Bioma')).queryByRole('button', { name: /turno de Bioma/ })).toBeNull();
  });

  it('sem nenhum turno escolhido, o "Escalar" avisa "Escolha ao menos um turno" e não pede nada', async () => {
    const { f, p } = await abrirAdicionar(COM_ABAS, { [POST_VARIAS]: CRIADAS });
    await userEvent.click(escalar(p));
    expect(await within(p).findByRole('alert')).toHaveTextContent('Escolha ao menos um turno');
    expect(chamadasA(f, POST_VARIAS)).toBe(0);
  });

  const botaoDeAdicionar = (p: HTMLElement) => within(p).getByRole('button', { name: 'Adicionar serviço neste dia' });

  it('"Escalar" manda, de uma vez, tudo o que está escolhido na aba; a linha em "Sem turno" não entra; só a linha do CABO é trocada, o bloco fecha e diz quantos foram lançados (6.298)', async () => {
    const { f, p } = await abrirAdicionar(COM_ABAS, { [POST_VARIAS]: CRIADAS });
    await userEvent.selectOptions(turnoDe(p, 'Pronto'), 't-b');
    await userEvent.selectOptions(funcaoDe(p, 'Pronto'), 'Resgate · Chefe');
    await userEvent.selectOptions(turnoDe(p, 'JES'), 't-jes');
    await userEvent.click(escalar(p));
    await waitFor(() => expect(corpoEnviado(f, POST_VARIAS)).toEqual({
      itens: [
        { escalaId: 'e-ord', turnoId: 't-b', guarnicaoId: 'g-res', funcaoId: 'f-chefe' },
        { escalaId: 'e-ord', turnoId: 't-jes', guarnicaoId: null, funcaoId: null },
      ],
    }));
    // 6.298 (item 262): deu certo, o bloco fecha e uma confirmação diz quantos foram lançados
    await waitFor(() => expect(botaoDeAdicionar(p)).toHaveAttribute('aria-expanded', 'false'));
    expect(within(p).queryByRole('button', { name: /^Escalar/ })).toBeNull();
    expect(await screen.findByText('2 serviços lançados.')).toBeInTheDocument();
    // 6.261: a resposta traz a linha do CABO; nenhum pedido a mais, nem das linhas nem do mês inteiro
    expect(chamadasA(f, ROTA_LINHAS)).toBe(0);
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
  });

  it('um serviço só: "1 serviço lançado." (6.298)', async () => {
    const { p } = await abrirAdicionar(COM_ABAS, { [POST_VARIAS]: CRIADAS });
    await userEvent.selectOptions(turnoDe(p, 'Pronto'), 't-b');
    await userEvent.click(escalar(p));
    expect(await screen.findByText('1 serviço lançado.')).toBeInTheDocument();
    await waitFor(() => expect(botaoDeAdicionar(p)).toHaveAttribute('aria-expanded', 'false'));
  });

  it('para lançar outro, abre-se de novo pelo botão, com as listas no padrão (6.298)', async () => {
    const { p } = await abrirAdicionar(COM_ABAS, { [POST_VARIAS]: CRIADAS });
    await userEvent.selectOptions(turnoDe(p, 'Pronto'), 't-b');
    await userEvent.click(escalar(p));
    await waitFor(() => expect(botaoDeAdicionar(p)).toHaveAttribute('aria-expanded', 'false'));
    await userEvent.click(botaoDeAdicionar(p));
    expect(botaoDeAdicionar(p)).toHaveAttribute('aria-expanded', 'true');
    expect(turnoDe(p, 'Pronto')).toHaveValue('');
  });

  it('o mesmo serviço em dois turnos (pelo "+ turno") vai como dois itens', async () => {
    const { f, p } = await abrirAdicionar(COM_ABAS, { [POST_VARIAS]: CRIADAS });
    await userEvent.selectOptions(turnoDe(p, 'Pronto'), 't-b');
    await userEvent.click(within(grupo(p, 'Pronto')).getByRole('button', { name: 'Acrescentar turno de Pronto' }));
    await userEvent.selectOptions(turnoDe(p, 'Pronto', 2), 't-a');
    await userEvent.click(escalar(p));
    await waitFor(() => expect(corpoEnviado(f, POST_VARIAS)).toEqual({
      itens: [{ escalaId: 'e-ord', turnoId: 't-b', guarnicaoId: null, funcaoId: null }, { escalaId: 'e-ord', turnoId: 't-a', guarnicaoId: null, funcaoId: null }],
    }));
  });

  it('a resposta com o aviso do adjunto de dia (6.163) mostra a frase no aviso de atenção', async () => {
    const FRASE = 'SD CABO é mais antigo que o graduado de dia (SD ROCHA).';
    const { p } = await abrirAdicionar(COM_ABAS, { [POST_VARIAS]: { ...CRIADAS, corpo: { ...CRIADAS.corpo, aviso: FRASE } } });
    await userEvent.selectOptions(turnoDe(p, 'Pronto'), 't-b');
    await userEvent.click(escalar(p));
    // a confirmação e o aviso de atenção saem juntos, no mesmo aviso (o aviso do sistema é um só por vez)
    const aviso = (await screen.findByText(new RegExp(`1 serviço lançado\\. ${FRASE.replace(/[().]/g, '\\$&')}`))).closest('[role="status"]');
    expect(aviso).toHaveAttribute('data-tom', 'atencao');
  });

  it('o serviço sem escala vai no mesmo pedido, sem escala (6.106)', async () => {
    const sobreaviso = opcao({ escalaId: null, escala: 'Sem escala', semEscala: true, inicio: '21:00', fim: '23:00', servicos: [{ servicoId: 's-sobre', turnoId: 't-sobre', nome: 'Sobreaviso', letra: 'A', semVoluntariado: false }] });
    const { f, p } = await abrirAdicionar({ ...PAINEL, opcoes: [sobreaviso] }, { [POST_VARIAS]: CRIADAS });
    await userEvent.selectOptions(turnoDe(p, 'Sobreaviso'), 't-sobre');
    await userEvent.click(escalar(p));
    await waitFor(() => expect(corpoEnviado(f, POST_VARIAS)).toEqual({ itens: [{ escalaId: null, turnoId: 't-sobre', guarnicaoId: null, funcaoId: null }] }));
  });

  it('a falha do tudo ou nada mostra a lista do que falhou, uma linha por problema, e as escolhas ficam como estavam', async () => {
    const FALHAS = [
      { indice: 1, servico: 'JES', faixa: '08h–20h', motivo: 'Pronto 08h–20h com JES 08h–20h no mesmo dia' },
      { indice: 2, servico: 'Bioma', faixa: '00h–08h', motivo: 'A cota de Bioma acabou.' },
    ];
    const { f, p } = await abrirAdicionar(COM_ABAS, { [POST_VARIAS]: { status: 409, corpo: { erro: 'Nada foi lançado: confira o que falhou.', falhas: FALHAS } } });
    await userEvent.selectOptions(turnoDe(p, 'Pronto'), 't-a');
    await userEvent.selectOptions(turnoDe(p, 'JES'), 't-jes');
    await userEvent.click(escalar(p));
    const aviso = await within(p).findByRole('alert');
    expect(aviso).toHaveTextContent('Nada foi lançado: confira o que falhou.');
    // o choque já diz os dois serviços; a outra falha vem com o serviço e o turno
    expect(within(aviso).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Pronto 08h–20h com JES 08h–20h no mesmo dia', 'Bioma 00h–08h: A cota de Bioma acabou.']);
    expect(turnoDe(p, 'Pronto')).toHaveValue('t-a');
    expect(turnoDe(p, 'JES')).toHaveValue('t-jes');
    // nada foi gravado: a Grade não é lida de novo (só o painel do dia), o bloco fica aberto e nenhuma confirmação aparece (6.298)
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
    expect(botaoDeAdicionar(p)).toHaveAttribute('aria-expanded', 'true');
    expect(screen.queryByText(/serviços? lançados?\./)).toBeNull();
  });

  it('as escolhas de uma aba ficam guardadas ao passar para a outra, e cada aba tem o seu aviso', async () => {
    const { p } = await abrirAdicionar(COM_ABAS);
    await userEvent.selectOptions(turnoDe(p, 'Pronto'), 't-b');
    await userEvent.click(within(p).getByRole('tab', { name: 'Operações (1)' }));
    await userEvent.click(escalar(p));
    expect(await within(p).findByRole('alert')).toHaveTextContent('Escolha ao menos um turno');
    await userEvent.click(within(p).getByRole('tab', { name: 'Ordinário (2)' }));
    expect(turnoDe(p, 'Pronto')).toHaveValue('t-b');
    expect(within(p).queryByRole('alert')).toBeNull();
  });

  it('quem não marcou o voluntariado não é bloqueado: a palavra "voluntário" aparece riscada no turno escolhido e o "Escalar" vale', async () => {
    const { f, p } = await abrirAdicionar(COM_ABAS, { [POST_VARIAS]: CRIADAS });
    expect(within(grupo(p, 'JES')).queryByText('voluntário')).toBeNull();
    await userEvent.selectOptions(turnoDe(p, 'JES'), 't-jes');
    const palavra = within(grupo(p, 'JES')).getByText('voluntário');
    expect(palavra.tagName).toBe('S');
    expect(palavra).toHaveClass('line-through');
    expect(within(grupo(p, 'JES')).getByText(/não marcou o voluntariado/)).toHaveClass('sr-only');
    // o Pronto não tem a marca
    await userEvent.selectOptions(turnoDe(p, 'Pronto'), 't-a');
    expect(within(grupo(p, 'Pronto')).queryByText('voluntário')).toBeNull();
    await userEvent.click(escalar(p));
    await waitFor(() => expect(chamadasA(f, POST_VARIAS)).toBe(1));
    expect(within(p).queryByText('não marcou')).toBeNull();
  });

  it('a recusa de outro tipo (sem lista) aparece dentro do painel e a grade volta a ser buscada', async () => {
    const { f, p } = await abrirAdicionar(COM_ABAS, { [POST_VARIAS]: { status: 409, corpo: { erro: 'Esta escala é uma rodada de cotas: os lançamentos dela são feitos em Oficiais.' } } });
    await userEvent.selectOptions(turnoDe(p, 'Pronto'), 't-b');
    await userEvent.click(escalar(p));
    expect(await within(p).findByRole('alert')).toHaveTextContent('rodada de cotas');
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
    expect(botaoDeAdicionar(p)).toHaveAttribute('aria-expanded', 'true');
  });

  it('a aba aberta que fica sem opções passa sozinha para a outra; sem nenhuma, vale a frase (Review Focus 3)', async () => {
    // depois de uma recusa as opções são buscadas de novo e podem ter mudado
    const escalarNada = async () => ({ ok: true as const });
    const { rerender } = render(<AdicionarServico opcoes={COM_ABAS.opcoes} salvando={false} aoEscalar={escalarNada} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Operações (1)' }));
    expect(screen.getByRole('tab', { name: 'Operações (1)' })).toHaveAttribute('aria-selected', 'true');
    rerender(<AdicionarServico opcoes={COM_ABAS.opcoes.filter((o) => o.ordinario)} salvando={false} aoEscalar={escalarNada} />);
    expect(screen.getByRole('tab', { name: 'Ordinário (2)' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Operações (0)' })).toBeDisabled();
    expect(screen.getByRole('heading', { name: 'Pronto' })).toBeInTheDocument();
    // a escolha da pessoa continua valendo enquanto a aba tem opções, e a volta é possível
    rerender(<AdicionarServico opcoes={COM_ABAS.opcoes} salvando={false} aoEscalar={escalarNada} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Operações (1)' }));
    rerender(<AdicionarServico opcoes={COM_ABAS.opcoes} salvando={false} aoEscalar={escalarNada} />);
    expect(screen.getByRole('tab', { name: 'Operações (1)' })).toHaveAttribute('aria-selected', 'true');
    rerender(<AdicionarServico opcoes={[]} salvando={false} aoEscalar={escalarNada} />);
    expect(screen.getByText('Nenhum serviço disponível para ele neste dia.')).toBeInTheDocument();
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('sem nenhuma opção, a frase continua', async () => {
    const { p } = await abrirAdicionar({ ...PAINEL, opcoes: [] });
    expect(within(p).getByText('Nenhum serviço disponível para ele neste dia.')).toBeInTheDocument();
    expect(within(p).queryByRole('tab')).toBeNull();
  });
});

describe('o painel do dia no tablet (6.75)', () => {
  it('no tablet o painel começa abaixo da faixa do Laboratório (a faixa não cobre o alto dele)', async () => {
    api();
    abrir(ABERTA);
    expect((await painel()).className).toContain('md:max-lg:top-[var(--faixa)]');
  });
});

describe('grade geral: remover', () => {
  it('o painel do dia não traz a frase da pré-escala (ela fica na Escala do mês), mas diz de onde mais ele sai quando acumula; o botão chama o DELETE e busca só a linha do militar (6.251)', async () => {
    const f = api(PAINEL, { 'DELETE /api/alocacoes/a-1': { status: 200, corpo: ESCALA }, [ROTA_LINHAS]: LINHAS_DO_CABO });
    abrir(ABERTA);
    const servico = within(await painel()).getByRole('listitem', { name: 'Pronto A, 08h–20h' });
    expect(screen.queryByText('Ele não volta para este turno quando a pré-escala for gerada de novo.')).toBeNull();
    expect(within(servico).getByText('Sai também de: Motorista ABT.')).toBeInTheDocument();
    await userEvent.click(within(servico).getByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/alocacoes/a-1')).toBe(1));
    await waitFor(() => expect(chamadasA(f, ROTA_LINHAS)).toBe(1));
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
  });

  it('a recusa ao remover aparece dentro do painel', async () => {
    api(PAINEL, { 'DELETE /api/alocacoes/a-1': { status: 404, corpo: { erro: 'Alocação não encontrada.' } } });
    abrir(ABERTA);
    const p = await painel();
    await userEvent.click(within(p).getByRole('button', { name: 'Remover' }));
    expect(await within(p).findByRole('alert')).toHaveTextContent('Alocação não encontrada.');
  });
});

describe('grade geral: o painel do dia quando o militar não existe', () => {
  it('o 404 aparece no painel', async () => {
    simularApi({
      '/api/eu': { status: 200, corpo: EU_EXEMPLO },
      [ROTA_GRADE]: { status: 200, corpo: GRADE },
      [ROTA_PAINEL]: { status: 404, corpo: { erro: 'Militar não encontrado nesta seção.' } },
    });
    abrir(ABERTA);
    const p = await screen.findByRole('complementary', { name: 'Dia do militar' });
    expect(await within(p).findByRole('alert')).toHaveTextContent('Militar não encontrado nesta seção.');
  });
});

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
  const POST = 'POST /api/escalas/e-ord/alocacoes';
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
  const linhaDe = (p: HTMLElement, faixa: string) => within(p).getByRole('listitem', { name: faixa });
  const textos = (lista: HTMLElement) => within(lista).getAllByRole('option').map((o) => o.textContent);

  it('abas Ordinário e Operações com o número de turnos; abre no Ordinário', async () => {
    const { p } = await abrirAdicionar(COM_ABAS);
    // o Ordinário tem dois turnos (20h–08h e 08h–20h) e o Bioma um (00h–08h)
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

  it('cada turno é uma linha com a vaga numa lista: "Guarnição · Função" quando há mais de uma guarnição, e "Sem guarnição" por último', async () => {
    const { p } = await abrirAdicionar(COM_ABAS);
    const lista = within(linhaDe(p, '20h–08h')).getByLabelText('Vaga de 20h–08h');
    expect(textos(lista)).toEqual(['ABT · Motorista', 'ABT · Combatente', 'Resgate · Chefe', 'Sem guarnição']);
    // 6.73: ao abrir, a vaga marcada é "Sem guarnição", em todo turno que a tem
    expect(within(lista).getByRole('option', { name: 'Sem guarnição' })).toHaveProperty('selected', true);
    // numa escala de uma guarnição só, a lista mostra só a função
    await userEvent.click(within(p).getByRole('tab', { name: 'Operações (1)' }));
    expect(textos(within(linhaDe(p, '00h–08h')).getByLabelText('Vaga de 00h–08h'))).toEqual(['Motorista', 'Combatente', 'Sem guarnição']);
  });

  it('cada botão "Escalar" tem o nome da faixa, e dois turnos não têm o mesmo nome', async () => {
    const { p } = await abrirAdicionar(COM_ABAS);
    expect(within(linhaDe(p, '08h–20h')).getByRole('button', { name: /^Escalar .+ às 08h–20h$/ })).toHaveTextContent(/^Escalar$/);
    const nomes = within(p).getAllByRole('button', { name: /^Escalar/ }).map((b) => b.getAttribute('aria-label'));
    expect(nomes.sort()).toEqual([expect.stringMatching(/^Escalar [^ ]+ [^ ]+ às 08h–20h$/), expect.stringMatching(/^Escalar [^ ]+ [^ ]+ às 20h–08h$/)]);
    expect(new Set(nomes).size).toBe(nomes.length);
  });

  it('a lista da vaga ocupa a largura toda, numa linha abaixo da faixa e do botão (o painel é estreito)', async () => {
    const { p } = await abrirAdicionar(COM_ABAS);
    const linha = linhaDe(p, '08h–20h');
    const vaga = within(linha).getByLabelText('Vaga de 08h–20h');
    const escalar = within(linha).getByRole('button', { name: /^Escalar/ });
    expect(vaga).toHaveClass('w-full');
    expect(vaga.parentElement).not.toBe(escalar.parentElement);
    // a faixa, o serviço e o botão ficam juntos em cima
    expect(within(linha).getByLabelText('Serviço de 08h–20h').parentElement).toBe(escalar.parentElement);
  });

  it('"Escalar" manda a vaga e o serviço escolhidos', async () => {
    const { f, p } = await abrirAdicionar(COM_ABAS, { [POST]: { status: 201, corpo: ESCALA }, [ROTA_LINHAS]: LINHAS_DO_CABO });
    await userEvent.selectOptions(within(linhaDe(p, '20h–08h')).getByLabelText('Vaga de 20h–08h'), 'Resgate · Chefe');
    await userEvent.click(within(linhaDe(p, '20h–08h')).getByRole('button', { name: /^Escalar/ }));
    await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ militarId: 'm-CABO', data: DIA, turnoId: 't-b', guarnicaoId: 'g-res', funcaoId: 'f-chefe' }));
    // 6.251: só a linha do CABO é relida; o mês inteiro não
    await waitFor(() => expect(chamadasA(f, ROTA_LINHAS)).toBe(1));
    expect(chamadasA(f, ROTA_GRADE)).toBe(1);
  });

  it('a resposta com o aviso do adjunto de dia (6.163) mostra a frase no aviso de atenção', async () => {
    const FRASE = 'SD CABO é mais antigo que o graduado de dia (SD ROCHA).';
    const { p } = await abrirAdicionar(COM_ABAS, { [POST]: { status: 201, corpo: { ...ESCALA, aviso: FRASE } } });
    await userEvent.click(within(linhaDe(p, '20h–08h')).getByRole('button', { name: /^Escalar/ }));
    expect((await screen.findByText(FRASE)).closest('[role="status"]')).toHaveAttribute('data-tom', 'atencao');
  });

  it('o serviço lançado sem escala também mostra o aviso do adjunto de dia, no aviso de atenção (6.163.1)', async () => {
    const FRASE = 'SD CABO é mais antigo que o graduado de dia (SD ROCHA).';
    const POST_SEM = 'POST /api/unidades/u-1sb/alocacoes-sem-escala';
    const sobreaviso = opcao({ escalaId: null, escala: 'Sem escala', semEscala: true, inicio: '21:00', fim: '23:00', servicos: [{ servicoId: 's-sobre', turnoId: 't-sobre', nome: 'Sobreaviso', letra: 'A', semVoluntariado: false }] });
    const { f, p } = await abrirAdicionar({ ...PAINEL, opcoes: [sobreaviso] }, { [POST_SEM]: { status: 201, corpo: { alocacaoId: 'a-nova', aviso: FRASE } } });
    await userEvent.click(within(linhaDe(p, '21h–23h')).getByRole('button', { name: /^Escalar/ }));
    expect((await screen.findByText(FRASE)).closest('[role="status"]')).toHaveAttribute('data-tom', 'atencao');
    expect(corpoEnviado(f, POST_SEM)).toEqual({ militarId: 'm-CABO', data: DIA, turnoId: 't-sobre' });
  });

  it('o serviço escolhido fica quando a vaga muda de "Sem guarnição" para a função na guarnição, e é o que o "Escalar" grava (6.201)', async () => {
    const comJes: PainelDoDia = { ...PAINEL, opcoes: [opcao({ ...dia, ...vaga('g-abt', 'ABT', 'f-comb', 'Combatente'), servicos: [pronto('t-a'), jes] }), opcao({ ...dia, servicos: [pronto('t-a'), jes] })] };
    const { f, p } = await abrirAdicionar(comJes, { [POST]: { status: 201, corpo: ESCALA } });
    const linha = linhaDe(p, '08h–20h');
    await userEvent.selectOptions(within(linha).getByLabelText('Serviço de 08h–20h'), 't-jes');
    await userEvent.selectOptions(within(linha).getByLabelText('Vaga de 08h–20h'), 'Combatente');
    expect(within(linha).getByLabelText('Serviço de 08h–20h')).toHaveValue('t-jes');
    expect(within(linha).getByText('não marcou')).toBeInTheDocument();
    await userEvent.click(within(linha).getByRole('button', { name: /^Escalar/ }));
    await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ militarId: 'm-CABO', data: DIA, turnoId: 't-jes', guarnicaoId: 'g-abt', funcaoId: 'f-comb' }));
  });

  it('a vaga que não aceita o serviço escolhido mostra o primeiro dela; de volta a uma que aceita, o escolhido reaparece (6.201)', async () => {
    const { f, p } = await abrirAdicionar(COM_ABAS, { [POST]: { status: 201, corpo: ESCALA } });
    const linha = linhaDe(p, '08h–20h');
    const servico = () => within(linha).queryByLabelText('Serviço de 08h–20h');
    expect(textos(servico()!)).toEqual(['Pronto', 'JES']);
    expect(within(linha).queryByText('não marcou')).toBeNull();
    await userEvent.selectOptions(servico()!, 't-jes');
    expect(within(linha).getByText('não marcou')).toHaveClass('text-pendencia');
    expect(within(p).queryByText('Não marcou voluntariado neste horário.')).toBeNull();
    // outra vaga, em que só o Pronto é possível: a lista do serviço some (o nome fica como texto, 6.97) e a etiqueta também
    await userEvent.selectOptions(within(linha).getByLabelText('Vaga de 08h–20h'), 'Resgate · Chefe');
    expect(servico()).toBeNull();
    expect(within(linha).getByText('Pronto')).toBeInTheDocument();
    expect(within(linha).queryByText('não marcou')).toBeNull();
    // de volta à primeira vaga, que aceita JES, o JES reaparece sem escolher de novo
    await userEvent.selectOptions(within(linha).getByLabelText('Vaga de 08h–20h'), 'ABT · Combatente');
    expect(servico()).toHaveValue('t-jes');
    expect(within(linha).getByText('não marcou')).toBeInTheDocument();
    await userEvent.click(within(linha).getByRole('button', { name: /^Escalar/ }));
    await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ militarId: 'm-CABO', data: DIA, turnoId: 't-jes', guarnicaoId: 'g-abt', funcaoId: 'f-comb' }));
  });

  it('na vaga que não aceita o serviço escolhido, o "Escalar" grava o serviço que a tela mostra (6.201)', async () => {
    const { f, p } = await abrirAdicionar(COM_ABAS, { [POST]: { status: 201, corpo: ESCALA } });
    const linha = linhaDe(p, '08h–20h');
    await userEvent.selectOptions(within(linha).getByLabelText('Serviço de 08h–20h'), 't-jes');
    await userEvent.selectOptions(within(linha).getByLabelText('Vaga de 08h–20h'), 'Resgate · Chefe');
    await userEvent.click(within(linha).getByRole('button', { name: /^Escalar/ }));
    await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ militarId: 'm-CABO', data: DIA, turnoId: 't-a', guarnicaoId: 'g-res', funcaoId: 'f-chefe' }));
  });

  it('com um serviço só, o nome aparece em Adicionar serviço, no lugar do seletor (6.97)', async () => {
    const cheio: PainelDoDia = { ...PAINEL, opcoes: [opcao({ ...noite, servicos: [pronto('t-b')] })] };
    const { p } = await abrirAdicionar(cheio);
    const linha = linhaDe(p, '20h–08h');
    expect(within(linha).queryByLabelText('Serviço de 20h–08h')).toBeNull();
    const nome = within(linha).getByText('Pronto');
    // no mesmo lugar do seletor: na linha de cima, com a faixa e o botão
    expect(nome.parentElement).toBe(within(linha).getByRole('button', { name: /^Escalar/ }).parentElement);
  });

  it('turno com todas as vagas cheias mostra só "Sem guarnição" (Review Focus 3)', async () => {
    const cheio: PainelDoDia = { ...PAINEL, opcoes: [opcao({ ...noite, servicos: [pronto('t-b')] })] };
    const { f, p } = await abrirAdicionar(cheio, { [POST]: { status: 201, corpo: ESCALA } });
    const linha = linhaDe(p, '20h–08h');
    expect(textos(within(linha).getByLabelText('Vaga de 20h–08h'))).toEqual(['Sem guarnição']);
    await userEvent.click(within(linha).getByRole('button', { name: /^Escalar/ }));
    await waitFor(() => expect(corpoEnviado(f, POST)).toEqual({ militarId: 'm-CABO', data: DIA, turnoId: 't-b', guarnicaoId: null, funcaoId: null }));
  });

  it('a recusa 409 aparece dentro do painel e a grade volta a ser buscada (Review Focus 5)', async () => {
    const { f, p } = await abrirAdicionar(PAINEL, { [POST]: { status: 409, corpo: { erro: 'Este militar já está escalado neste turno.' } } });
    await userEvent.click(within(linhaDe(p, '20h–08h')).getByRole('button', { name: /^Escalar/ }));
    expect(await within(p).findByRole('alert')).toHaveTextContent('Este militar já está escalado neste turno.');
    await waitFor(() => expect(chamadasA(f, ROTA_GRADE)).toBe(2));
  });

  it('a aba aberta que fica sem opções passa sozinha para a outra; sem nenhuma, vale a frase (Review Focus 3)', async () => {
    // depois de uma recusa 409 as opções são buscadas de novo e podem ter mudado
    const escalar = () => {};
    const { rerender } = render(<AdicionarServico opcoes={COM_ABAS.opcoes} salvando={false} aoEscolher={escalar} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Operações (1)' }));
    expect(screen.getByRole('tab', { name: 'Operações (1)' })).toHaveAttribute('aria-selected', 'true');
    rerender(<AdicionarServico opcoes={COM_ABAS.opcoes.filter((o) => o.ordinario)} salvando={false} aoEscolher={escalar} />);
    expect(screen.getByRole('tab', { name: 'Ordinário (2)' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Operações (0)' })).toBeDisabled();
    expect(screen.getByRole('heading', { name: 'Ordinário' })).toBeInTheDocument();
    // a escolha da pessoa continua valendo enquanto a aba tem opções, e a volta é possível
    rerender(<AdicionarServico opcoes={COM_ABAS.opcoes} salvando={false} aoEscolher={escalar} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Operações (1)' }));
    rerender(<AdicionarServico opcoes={COM_ABAS.opcoes} salvando={false} aoEscolher={escalar} />);
    expect(screen.getByRole('tab', { name: 'Operações (1)' })).toHaveAttribute('aria-selected', 'true');
    rerender(<AdicionarServico opcoes={[]} salvando={false} aoEscolher={escalar} />);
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

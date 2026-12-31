import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BlocoDaGrade, GradeDoMes, LinhaDaGrade, OutroMesDaPermuta, ServicoDeOutroMes } from 'contratos';
import { describe, expect, it, vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { abrir, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.325 (item 276): o "Outro mês" do Registrar permuta. A chave dos meses diferentes liga um link discreto na procura pelo nome; o gestor digita o dia de outro mês, escolhe o militar e o serviço dele,
// sem carregar a Grade do outro mês. Dados fictícios (D7), dezembro de 2026 na Grade; os serviços escolhidos são de janeiro de 2027.
fixarHoje();

const MES = '2026-12';
const DIAS = Array.from({ length: 31 }, (_, i) => ({ data: `${MES}-${String(i + 1).padStart(2, '0')}`, diaDaSemana: (2 + i) % 7, feriado: null }));
const PRONTO = { id: 's-pronto', nome: 'Pronto', cor: '#2F8F5B', tipo: 'ordinario' as const };
const bloco = (id: string): BlocoDaGrade => ({ alocacaoId: id, servico: PRONTO, letra: 'A', inicio: '08:00', fim: '20:00', permuta: null });
const linha = (nome: string, posto: string, dias: LinhaDaGrade['dias']): LinhaDaGrade => ({ militarId: `m-${nome}`, posto, nomeGuerra: nome, matricula: '100001-1', jornada: 'pronto', dias, choques: [], paresDeChoque: [], afastamentos: [], motorista: false, cnh: null, unidadeId: 'u-1sb', unidadeSigla: '1ª SB', pjes: 0, diarias: 0, horasTiradas: 0, horasPedidas: 0 });
const GRADE: GradeDoMes = {
  mes: MES, dias: DIAS,
  grupos: [{ chave: 'eq', nome: 'Alfa', linhas: [linha('TAVARES', 'CB', { [`${MES}-14`]: [bloco('a-t14')] }), linha('NUNES', '3º SGT', { [`${MES}-20`]: [bloco('a-n20')] })] }],
};
const GESTOR: EuDaApi = {
  ...EU_EXEMPLO,
  papeis: [{ papel: 'gestor', unidadeId: 'u-gb', unidadeSigla: '2º GB' }],
  unidades: [{ id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null }, ...EU_EXEMPLO.unidades],
};
const OK = { pode: true, recusa: null, avisos: [], resumo: 'Mesmo mês, mesmo serviço (Pronto) e mesma duração (12 h).' };
const OPCOES = { 'GET /api/permutas/opcoes': { status: 200, corpo: [{ alocacaoId: 'a-n20', motivo: null }] } };
const UNIDADES_DO_GB = { 'GET /api/consulta/unidades': { status: 200, corpo: [{ id: 'u-gb', sigla: '2º GB', nivel: 3, maeId: null }, { id: 'u-1sb', sigla: '1ª SB', nivel: 4, maeId: 'u-gb' }] } };

const doDia = (alocacaoId: string, militar: string, nome: string, matricula: string, letra: 'A' | 'B', motivo: string | null, unidadeSigla = '1ª SB'): ServicoDeOutroMes => ({
  alocacaoId, data: '2027-01-07', letra, inicio: letra === 'A' ? '08:00' : '20:00', fim: letra === 'A' ? '20:00' : '08:00', servico: 'Pronto', cor: '#2F8F5B', vaga: null,
  militar: { id: militar, nome, matricula, unidadeSigla }, motivo,
});
const DIA_DE_JANEIRO: OutroMesDaPermuta = {
  ligada: true,
  servicos: [
    doDia('o-a1', 'm-ARAUJO', 'SD ARAUJO', '100201-1', 'A', null),
    doDia('o-a2', 'm-ARAUJO', 'SD ARAUJO', '100201-1', 'B', 'Já está numa permuta.'),
    doDia('o-s1', 'm-SOUZA', 'CB SOUZA', '100202-2', 'A', null),
  ],
};
const OUTRO_MES = (corpo: OutroMesDaPermuta) => ({ 'GET /api/permutas/outro-mes': { status: 200, corpo } });

const servicoDe = (nome: string, dia: number) => within(screen.getByRole('group', { name: new RegExp(`${nome}, dia ${dia}:`) })).getByRole('button');
const chamadasDoOutroMes = (f: ReturnType<typeof simularApi>) => f.mock.calls.map(([e]) => String(e instanceof Request ? e.url : e)).filter((u) => u.includes('/api/permutas/outro-mes'));

async function abrirAJanela(outroMes: OutroMesDaPermuta, extra: Parameters<typeof simularApi>[0] = {}, subordinadas = false) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: GESTOR },
    [`GET /api/unidades/u-gb/grade/${MES}`]: { status: 200, corpo: GRADE },
    [`GET /api/unidades/u-gb/permutas`]: { status: 200, corpo: [] },
    ...OPCOES, ...OUTRO_MES(outroMes), 'POST /api/permutas/conferir': { status: 200, corpo: OK }, ...UNIDADES_DO_GB, ...extra,
  });
  abrir(`/grade?mes=${MES}`);
  if (subordinadas) await userEvent.click(await screen.findByRole('button', { name: 'Unidades subordinadas' }));
  await userEvent.click(await screen.findByRole('button', { name: /^Permutas/ }));
  await userEvent.click(await screen.findByRole('button', { name: 'Registrar permuta' }));
  await screen.findByText('Clique no serviço que sai.');
  await userEvent.click(servicoDe('TAVARES', 14));
  await screen.findByText('Agora o serviço do colega.');
  await userEvent.click(servicoDe('NUNES', 20));
  return { f, janela: within(await screen.findByRole('dialog', { name: 'Registrar permuta' })) };
}
const abrirOutroMes = async (janela: Awaited<ReturnType<typeof abrirAJanela>>['janela']) => {
  await userEvent.click(janela.getByRole('button', { name: 'ou procure pelo nome' }));
  await userEvent.click(await janela.findByRole('button', { name: 'Outro mês' }));
};
const digitarODia = (janela: Awaited<ReturnType<typeof abrirAJanela>>['janela'], dia: string) => fireEvent.change(janela.getByLabelText('Dia'), { target: { value: dia } });
/** O dia de janeiro, o militar ARAUJO e as plaquinhas dele. */
async function ateAsPlaquinhas(janela: Awaited<ReturnType<typeof abrirAJanela>>['janela']) {
  await abrirOutroMes(janela);
  digitarODia(janela, '2027-01-07');
  await userEvent.type(await janela.findByLabelText('Militar (nome de guerra ou matrícula)'), 'ara');
  await userEvent.click(await janela.findByRole('button', { name: 'SD ARAUJO' }));
}

describe('o "Outro mês" no Registrar permuta (6.325)', () => {
  it('sem a chave, não há "Outro mês"', async () => {
    const { f, janela } = await abrirAJanela({ ligada: false, servicos: [] });
    await userEvent.click(janela.getByRole('button', { name: 'ou procure pelo nome' }));
    await waitFor(() => expect(chamadasDoOutroMes(f)).toHaveLength(1));
    expect(janela.getByLabelText('Buscar por nome ou matrícula')).toBeInTheDocument();
    expect(janela.queryByRole('button', { name: 'Outro mês' })).toBeNull();
  });

  it('com a chave, o link abre o formulário e o dia do mesmo mês é recusado, sem buscar', async () => {
    const { f, janela } = await abrirAJanela({ ligada: true, servicos: [] });
    await abrirOutroMes(janela);
    expect(chamadasDoOutroMes(f)).toHaveLength(1);
    digitarODia(janela, '2026-12-22');
    expect(await janela.findByText('Escolha um dia de outro mês: os deste mês estão na Grade.')).toBeInTheDocument();
    expect(chamadasDoOutroMes(f)).toHaveLength(1);
    // o formulário trocou a busca de hoje; "Voltar" a devolve
    expect(janela.queryByLabelText('Buscar por nome ou matrícula')).toBeNull();
    await userEvent.click(janela.getByRole('button', { name: 'Voltar' }));
    expect(janela.getByLabelText('Buscar por nome ou matrícula')).toBeInTheDocument();
    expect(janela.getByRole('button', { name: 'Outro mês' })).toBeInTheDocument();
  });

  it('o dia de outro mês busca na API; só os militares com serviço nele entram, e o serviço com motivo fica desabilitado', async () => {
    const { f, janela } = await abrirAJanela(DIA_DE_JANEIRO);
    await abrirOutroMes(janela);
    digitarODia(janela, '2027-01-07');
    await waitFor(() => expect(chamadasDoOutroMes(f)).toHaveLength(2));
    expect(chamadasDoOutroMes(f)[1]).toContain('alocacaoId=a-t14');
    expect(chamadasDoOutroMes(f)[1]).toContain('data=2027-01-07');
    expect(chamadasDoOutroMes(f)[1]).not.toContain('unidade=');
    const campo = await janela.findByLabelText('Militar (nome de guerra ou matrícula)');
    // pelo nome, sem acento nem maiúscula; pela matrícula, só os dígitos
    await userEvent.type(campo, 'SOU');
    expect(await janela.findByRole('button', { name: 'CB SOUZA' })).toBeInTheDocument();
    expect(janela.queryByRole('button', { name: 'SD ARAUJO' })).toBeNull();
    await userEvent.clear(campo);
    await userEvent.type(campo, '100201');
    expect(await janela.findByRole('button', { name: 'SD ARAUJO' })).toBeInTheDocument();
    expect(janela.queryByRole('button', { name: 'CB SOUZA' })).toBeNull();
    // quem não tem serviço no dia não aparece
    await userEvent.clear(campo);
    await userEvent.type(campo, 'tavares');
    expect(await janela.findByText('Ninguém com esse nome ou matrícula neste dia.')).toBeInTheDocument();
    await userEvent.clear(campo);
    await userEvent.type(campo, 'ara');
    await userEvent.click(await janela.findByRole('button', { name: 'SD ARAUJO' }));
    const placas = within(janela.getByRole('list', { name: 'Serviços de SD ARAUJO em qui 07/01' })).getAllByRole('button');
    expect(placas).toHaveLength(2);
    expect(placas[0]).toHaveAccessibleName('Pronto A, 8h às 20h');
    expect(placas[0]).not.toHaveAttribute('aria-disabled');
    // o que não pode trocar fica à vista, desabilitado, com o motivo na dica
    expect(placas[1]).toHaveAttribute('aria-disabled', 'true');
    expect(placas[1]).toHaveAttribute('title', 'Já está numa permuta.');
    expect(placas[1]).toHaveAccessibleName('Pronto B, 20h às 8h: não pode trocar. Já está numa permuta.');
    // clicar na travada não escolhe nada: a conferência continua com o colega de antes
    await userEvent.click(placas[1]!);
    expect(corpoEnviado(f, 'POST /api/permutas/conferir')).toEqual({ alocacaoA: 'a-t14', alocacaoB: 'a-n20' });
  });

  // revisão final (Opus, I4): o campo de data passa por 0002, 0020 e 0202 enquanto o ano é digitado, e cada um é uma data bem formada que a API recusa
  it('enquanto o ano é digitado (0202-02-03), não busca nem mostra erro; com o ano inteiro, busca', async () => {
    const { f, janela } = await abrirAJanela(DIA_DE_JANEIRO);
    await abrirOutroMes(janela);
    for (const parcial of ['0002-02-03', '0020-02-03', '0202-02-03']) digitarODia(janela, parcial);
    await new Promise((r) => setTimeout(r, 100));
    expect(chamadasDoOutroMes(f)).toHaveLength(1);
    expect(janela.queryByRole('alert')).toBeNull();
    digitarODia(janela, '2027-02-03');
    await waitFor(() => expect(chamadasDoOutroMes(f)).toHaveLength(2));
    expect(chamadasDoOutroMes(f)[1]).toContain('data=2027-02-03');
  });

  it('um dia sem serviço diz "Nenhum serviço neste dia."', async () => {
    const { janela } = await abrirAJanela({ ligada: true, servicos: [] });
    await abrirOutroMes(janela);
    digitarODia(janela, '2027-03-02');
    expect(await janela.findByText('Nenhum serviço neste dia.')).toBeInTheDocument();
    expect(janela.queryByLabelText('Militar (nome de guerra ou matrícula)')).toBeNull();
  });

  it('escolher o serviço mostra "deixa qui 07/01, Pronto A" nos dois lados e confere com o id dele', async () => {
    const { f, janela } = await abrirAJanela(DIA_DE_JANEIRO);
    await ateAsPlaquinhas(janela);
    await userEvent.click(within(janela.getByRole('list', { name: 'Serviços de SD ARAUJO em qui 07/01' })).getByRole('button', { name: 'Pronto A, 8h às 20h' }));
    const lados = within(janela.getByRole('list', { name: 'Os dois serviços' }));
    expect(await lados.findByText(/deixa qui 07\/01, Pronto A/)).toBeInTheDocument();
    expect(lados.getByText(/CB TAVARES/).closest('li')).toHaveTextContent('CB TAVARES deixa seg 14/12, Pronto A → assume qui 07/01, Pronto A');
    expect(lados.getByText(/SD ARAUJO/).closest('li')).toHaveTextContent('SD ARAUJO deixa qui 07/01, Pronto A → assume seg 14/12, Pronto A');
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/permutas/conferir')).toEqual({ alocacaoA: 'a-t14', alocacaoB: 'o-a1' }));
    expect(await janela.findByText(OK.resumo)).toBeInTheDocument();
  });

  it('"Trocar" no lado do colega esquece o serviço do outro mês: a conferência não fica com o id velho', async () => {
    const original = window.matchMedia;
    // no celular a janela fica aberta e volta à procura; é onde o serviço velho poderia sobrar
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('max-width'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as never;
    try {
      const f = simularApi({
        '/api/eu': { status: 200, corpo: GESTOR },
        [`GET /api/unidades/u-gb/grade/${MES}`]: { status: 200, corpo: GRADE },
        [`GET /api/unidades/u-gb/permutas`]: { status: 200, corpo: [] },
        ...OPCOES, ...OUTRO_MES(DIA_DE_JANEIRO), 'POST /api/permutas/conferir': { status: 200, corpo: OK },
      });
      abrir(`/grade?mes=${MES}`);
      await userEvent.click(await screen.findByRole('button', { name: /^Permutas/ }));
      await userEvent.click(await screen.findByRole('button', { name: 'Registrar permuta' }));
      await screen.findByText('Clique no serviço que sai.');
      await userEvent.click(servicoDe('TAVARES', 14));
      const janela = within(await screen.findByRole('dialog', { name: 'Registrar permuta' }));
      await userEvent.click(await janela.findByRole('button', { name: 'Outro mês' }));
      digitarODia(janela, '2027-01-07');
      await userEvent.type(await janela.findByLabelText('Militar (nome de guerra ou matrícula)'), 'ara');
      await userEvent.click(await janela.findByRole('button', { name: 'SD ARAUJO' }));
      await userEvent.click(within(janela.getByRole('list', { name: 'Serviços de SD ARAUJO em qui 07/01' })).getByRole('button', { name: 'Pronto A, 8h às 20h' }));
      await waitFor(() => expect(corpoEnviado(f, 'POST /api/permutas/conferir')).toEqual({ alocacaoA: 'a-t14', alocacaoB: 'o-a1' }));
      await userEvent.click(await janela.findByRole('button', { name: /^Trocar o serviço de SD ARAUJO/ }));
      expect(await janela.findByText('Falta escolher o serviço do colega.')).toBeInTheDocument();
      expect(janela.queryByText(/deixa qui 07\/01/)).toBeNull();
      expect(janela.getByRole('button', { name: 'Registrar e autorizar' })).toBeDisabled();
      // outro colega, pela busca de hoje: a conferência volta a usar o id novo
      await userEvent.click(janela.getByRole('button', { name: 'Voltar' }));
      await userEvent.type(janela.getByLabelText('Buscar por nome ou matrícula'), 'nunes');
      await userEvent.click(await janela.findByRole('button', { name: '3º SGT NUNES' }));
      await userEvent.click(within(janela.getByRole('list', { name: 'Serviços de 3º SGT NUNES' })).getByRole('button'));
      await waitFor(() => expect(corpoEnviado(f, 'POST /api/permutas/conferir')).toEqual({ alocacaoA: 'a-t14', alocacaoB: 'a-n20' }));
      expect(janela.queryByText(/deixa qui 07\/01/)).toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });

  it('com "Unidades subordinadas", a busca do dia leva a unidade da Grade', async () => {
    const { f, janela } = await abrirAJanela(DIA_DE_JANEIRO, {}, true);
    await abrirOutroMes(janela);
    digitarODia(janela, '2027-01-07');
    await waitFor(() => expect(chamadasDoOutroMes(f)).toHaveLength(2));
    // as duas, a que pergunta se a chave vale e a do dia, levam a unidade de cima
    expect(chamadasDoOutroMes(f)[0]).toContain('unidade=u-gb');
    expect(chamadasDoOutroMes(f)[1]).toContain('unidade=u-gb');
  });

  it('um militar de outra seção leva a sigla dela na escolha', async () => {
    const { janela } = await abrirAJanela({ ligada: true, servicos: [doDia('o-x1', 'm-XAVIER', 'SD XAVIER', '100203-3', 'A', null, '2ª SB')] });
    await abrirOutroMes(janela);
    digitarODia(janela, '2027-01-07');
    await userEvent.type(await janela.findByLabelText('Militar (nome de guerra ou matrícula)'), 'xav');
    expect(await janela.findByRole('button', { name: 'SD XAVIER (2ª SB)' })).toBeInTheDocument();
  });

  it('um erro da busca do dia aparece, sem travar a janela', async () => {
    const { janela } = await abrirAJanela({ ligada: true, servicos: [] }, { });
    await abrirOutroMes(janela);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ erro: 'A troca entre meses está desligada nesta unidade em janeiro de 2027.' }), { status: 400, headers: { 'Content-Type': 'application/json' } })));
    digitarODia(janela, '2027-01-07');
    expect(await janela.findByRole('alert')).toHaveTextContent('A troca entre meses está desligada nesta unidade em janeiro de 2027.');
  });
});

// 6.325.1 (item B da revisão da 6.325): o "Outro mês" também na faixa "Agora o serviço do colega.", sem escolher antes um colega do mês. A ação abre a janela já no formulário.
async function ateAFaixaDoColega(outroMes: OutroMesDaPermuta) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: GESTOR },
    [`GET /api/unidades/u-gb/grade/${MES}`]: { status: 200, corpo: GRADE },
    [`GET /api/unidades/u-gb/permutas`]: { status: 200, corpo: [] },
    ...OPCOES, ...OUTRO_MES(outroMes), 'POST /api/permutas/conferir': { status: 200, corpo: OK }, ...UNIDADES_DO_GB,
  });
  abrir(`/grade?mes=${MES}`);
  await userEvent.click(await screen.findByRole('button', { name: /^Permutas/ }));
  await userEvent.click(await screen.findByRole('button', { name: 'Registrar permuta' }));
  await screen.findByText('Clique no serviço que sai.');
  await userEvent.click(servicoDe('TAVARES', 14));
  await screen.findByText('Agora o serviço do colega.');
  return f;
}
const faixa = () => within(screen.getByRole('region', { name: 'Escolha na grade' }));

describe('o "Outro mês" da faixa da Grade (6.325.1)', () => {
  it('sem a chave, a faixa não tem "Outro mês"', async () => {
    const f = await ateAFaixaDoColega({ ligada: false, servicos: [] });
    await waitFor(() => expect(chamadasDoOutroMes(f)).toHaveLength(1));
    expect(faixa().getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(faixa().queryByRole('button', { name: 'Outro mês' })).toBeNull();
  });

  it('com a chave, "Outro mês" da faixa abre a janela no formulário, sem colega, e "Voltar" leva à busca pelo nome', async () => {
    const f = await ateAFaixaDoColega(DIA_DE_JANEIRO);
    await userEvent.click(await faixa().findByRole('button', { name: 'Outro mês' }));
    const janela = within(await screen.findByRole('dialog', { name: 'Registrar permuta' }));
    expect(janela.getByLabelText('Dia')).toBeInTheDocument();
    expect(janela.queryByLabelText('Buscar por nome ou matrícula')).toBeNull();
    expect(janela.getByText('Falta escolher o serviço do colega.')).toBeInTheDocument();
    expect(janela.getByRole('button', { name: 'Registrar e autorizar' })).toBeDisabled();
    // a chave foi lida uma vez só: a janela aproveita a resposta da faixa
    expect(chamadasDoOutroMes(f)).toHaveLength(1);
    await userEvent.click(janela.getByRole('button', { name: 'Voltar' }));
    expect(janela.getByLabelText('Buscar por nome ou matrícula')).toBeInTheDocument();
    expect(janela.getByRole('button', { name: 'Outro mês' })).toBeInTheDocument();
  });

  it('pela faixa, escolher o dia, o militar e o serviço preenche o colega e confere com o id dele', async () => {
    const f = await ateAFaixaDoColega(DIA_DE_JANEIRO);
    await userEvent.click(await faixa().findByRole('button', { name: 'Outro mês' }));
    const janela = within(await screen.findByRole('dialog', { name: 'Registrar permuta' }));
    digitarODia(janela, '2027-01-07');
    await userEvent.type(await janela.findByLabelText('Militar (nome de guerra ou matrícula)'), 'ara');
    await userEvent.click(await janela.findByRole('button', { name: 'SD ARAUJO' }));
    await userEvent.click(within(janela.getByRole('list', { name: 'Serviços de SD ARAUJO em qui 07/01' })).getByRole('button', { name: 'Pronto A, 8h às 20h' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/permutas/conferir')).toEqual({ alocacaoA: 'a-t14', alocacaoB: 'o-a1' }));
    expect(await janela.findByText(OK.resumo)).toBeInTheDocument();
  });

  it('no celular, com a janela fechada antes do colega, "Outro mês" da faixa a abre de novo no formulário', async () => {
    const original = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({ matches: q.includes('max-width'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn() })) as never;
    try {
      await ateAFaixaDoColega(DIA_DE_JANEIRO);
      // no celular a janela já abriu, pela procura pelo nome; fechada, a faixa continua pedindo o colega
      const primeira = within(await screen.findByRole('dialog', { name: 'Registrar permuta' }));
      expect(primeira.getByLabelText('Buscar por nome ou matrícula')).toBeInTheDocument();
      await userEvent.click(primeira.getByRole('button', { name: 'Cancelar' }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Registrar permuta' })).toBeNull());
      await userEvent.click(await faixa().findByRole('button', { name: 'Outro mês' }));
      const janela = within(await screen.findByRole('dialog', { name: 'Registrar permuta' }));
      expect(janela.getByLabelText('Dia')).toBeInTheDocument();
      expect(janela.queryByLabelText('Buscar por nome ou matrícula')).toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });
});

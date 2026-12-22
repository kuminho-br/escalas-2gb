import type { FichaMilitar, VoluntariadoDoMilitar } from 'contratos';
import { somarMeses } from 'contratos';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { mesAtual } from '@/lib/meses';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.115: a seção Voluntariado da ficha (a caixa "Voluntariado PJES", o número do processo, o "Conferido" e o calendário do mês, só para ler). Dados fictícios (D7).
const MES = mesAtual();
const SEM_VOLUNTARIADO = { pjes: false, processo: null, conferido: false, conferidoPor: null, conferidoEm: null };
const FICHA: FichaMilitar = {
  id: 'm1', matricula: '100001-1', posto: 'SD', quadro: { id: 'q-qbmg', sigla: 'QBMG' }, nomeGuerra: 'ANDRADE', equipe: 'Alfa', jornada: 'pronto', motorista: null,
  voluntarioPjes: false, ativo: true, situacao: 'Disponível', pendencias: [],
  podeEditar: { peculio: true, escala: true },
  postoGradId: 'p-sd', veDadosRestritos: true, cpf: null, endereco: { cep: null, logradouro: null, numero: null, complemento: null, bairro: null, cidade: null, uf: null },
  situacaoDoMilitar: { id: 'sit-ativa', nome: 'Ativa', escalavel: true }, nomeCompleto: 'João da Silva Andrade', sexo: 'M', nascimento: { dia: 15, mes: 3 }, telefone: '(81) 99999-0000',
  email: 'andrade@bombeiros.pe.gov.br', comportamento: 'Bom', comportamentoBoletim: 'BG 01/2026', antiguidade: 3, antiguidadeRepetidaCom: [], funcao: null, funcaoMilitarId: null,
  abonoPermanencia: false, noQuadroDeMotoristas: false, cnh: [], cnhPorHierarquia: [],
  voluntariado: SEM_VOLUNTARIADO,
  rastreio: [{ id: 'l1', unidadeId: 'u-1sb', lotacao: '1ª SB', alteradoPor: null, alteradoEm: null, podeMexer: false, equipe: 'Alfa', jornada: 'pronto', desde: '2026-01-01', quadro: 'QBMG', situacao: 'Ativa', ate: null }],
  afastamentos: [],
};
const BLOCOS = [{ inicio: '00:00', fim: '08:00' }, { inicio: '08:00', fim: '16:00' }, { inicio: '16:00', fim: '24:00' }];
const dia = (n: number, mes = MES) => `${mes}-${String(n).padStart(2, '0')}`;
const DO_MES = (mes: string, faixas: VoluntariadoDoMilitar['faixas'] = []): VoluntariadoDoMilitar => ({ militarId: 'm1', mes, faixas, marcacoes: [], doMesAnterior: [], blocos: BLOCOS, folgas: null, servicos: [], editavel: null, podeEditar: true, motivoDaEdicao: null, militar: { posto: 'Sd', nomeGuerra: 'FICTICIO', matricula: '000000-0', lotacao: '1ª SB' } });
const PATCH = 'PATCH /api/militares/m1';
const CONFERIR = 'PUT /api/militares/m1/voluntariado/conferido';

function api(ficha: FichaMilitar = FICHA, extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    'GET /api/postos': { status: 200, corpo: [{ id: 'p-sd', sigla: 'SD', nome: 'Soldado', ordem: 1 }] },
    'GET /api/quadros': { status: 200, corpo: [] },
    'GET /api/funcoes-do-militar': { status: 200, corpo: [] },
    'GET /api/situacoes-do-militar': { status: 200, corpo: [{ id: 'sit-ativa', nome: 'Ativa', escalavel: true, ativo: true }] },
    'GET /api/sistema/tipos-afastamento': { status: 200, corpo: [] },
    'GET /api/militares/m1': { status: 200, corpo: ficha },
    'GET /api/militares/m1/voluntariado': { status: 200, corpo: DO_MES(MES, [{ data: dia(5), inicio: '08:00', fim: '16:00' }]) },
    ...extra,
  });
}
const secao = async () => within((await screen.findByRole('heading', { name: 'Voluntariado' })).closest('section')!);
const aposEste = (a: HTMLElement, b: HTMLElement) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

afterEach(() => {
  cleanup();
  try {
    window.localStorage.clear();
  } catch {
    /* sem armazenamento */
  }
});

describe('a seção Voluntariado da ficha', () => {
  it('tem os quatro itens, nesta ordem: a caixa, o número do processo, o "Conferido" e o calendário do mês', async () => {
    api();
    abrir('/militares/m1');
    const s = await secao();
    const caixa = s.getByRole('checkbox', { name: 'Voluntariado PJES' });
    const processo = s.getByLabelText('Número do processo');
    const conferido = s.getByRole('checkbox', { name: 'Conferido' });
    const calendario = await s.findByRole('group', { name: 'Calendário do voluntariado' });
    expect(aposEste(caixa, processo) && aposEste(processo, conferido) && aposEste(conferido, calendario)).toBe(true);
    expect(s.getByLabelText('Mês anterior', { selector: 'button' })).toBeInTheDocument();
    expect(s.getByLabelText('Próximo mês', { selector: 'button' })).toBeInTheDocument();
  });

  // 6.295 (item 256): quem saiu mantém o processo de entrada, e a seção diz o dia da saída
  it('quem saiu do voluntariado mostra "Saiu em" com o dia, e o processo segue no campo; quem é voluntário ou nunca foi não mostra', async () => {
    api({ ...FICHA, voluntariado: { ...SEM_VOLUNTARIADO, processo: '10/2026', saiuEm: '2026-12-20' } });
    abrir('/militares/m1');
    const s = await secao();
    expect(s.getByLabelText('Número do processo')).toHaveValue('10/2026');
    expect(s.getByText('Saiu em 20/12/2026')).toBeInTheDocument();
    cleanup();
    api({ ...FICHA, voluntariado: { ...SEM_VOLUNTARIADO, pjes: true, processo: '10/2026', saiuEm: null } });
    abrir('/militares/m1');
    expect((await secao()).queryByText(/Saiu em/)).toBeNull();
    cleanup();
    api();
    abrir('/militares/m1');
    expect((await secao()).queryByText(/Saiu em/)).toBeNull();
  });

  it('a caixa saiu da Identificação (a marca de hoje mora só aqui)', async () => {
    api();
    abrir('/militares/m1');
    const identificacao = within((await screen.findByRole('heading', { name: 'Identificação' })).closest('section')!);
    expect(identificacao.queryByRole('checkbox', { name: /Volunt/ })).toBeNull();
    expect(screen.getAllByRole('checkbox', { name: 'Voluntariado PJES' })).toHaveLength(1);
  });

  it('grava a caixa e o número do processo juntos, e só o que mudou; o processo vazio vira nada', async () => {
    const f = api(FICHA, { [PATCH]: { status: 200, corpo: { ...FICHA, voluntariado: { ...SEM_VOLUNTARIADO, pjes: true, processo: '10/2026' } } } });
    abrir('/militares/m1');
    const s = await secao();
    await userEvent.click(s.getByRole('checkbox', { name: 'Voluntariado PJES' }));
    fireEvent.change(s.getByLabelText('Número do processo'), { target: { value: '  10/2026 ' } });
    await userEvent.click(s.getByRole('button', { name: 'Salvar voluntariado' }));
    await waitFor(() => expect(chamadasA(f, PATCH)).toBe(1));
    expect(corpoEnviado(f, PATCH)).toEqual({ voluntarioPjes: true, voluntarioPjesProcesso: '10/2026' });
    expect(await s.findByText('Alterações salvas.')).toBeInTheDocument();
  });

  it('o número do processo aceita até 60 caracteres', async () => {
    api();
    abrir('/militares/m1');
    const s = await secao();
    expect(s.getByLabelText('Número do processo')).toHaveAttribute('maxlength', '60');
  });

  it('mostra a recusa do servidor no campo do processo', async () => {
    api(FICHA, { [PATCH]: { status: 400, corpo: { erro: 'Use até 60 caracteres.', campos: { voluntarioPjesProcesso: 'Use até 60 caracteres.' } } } });
    abrir('/militares/m1');
    const s = await secao();
    fireEvent.change(s.getByLabelText('Número do processo'), { target: { value: '1/2026' } });
    await userEvent.click(s.getByRole('button', { name: 'Salvar voluntariado' }));
    expect(await s.findAllByText('Use até 60 caracteres.')).not.toHaveLength(0);
  });
});

describe('o "Conferido"', () => {
  const CONFERIDO = { ...FICHA, voluntariado: { pjes: true, processo: '10/2026', conferido: true, conferidoPor: 'SD ANDRADE', conferidoEm: '2026-12-06' } };

  it('quem cuida do Pecúlio marca e a tela grava na hora (sem o botão de salvar), com o que o servidor devolveu', async () => {
    const f = api(FICHA, { [CONFERIR]: { status: 200, corpo: CONFERIDO } });
    abrir('/militares/m1');
    const s = await secao();
    const caixa = s.getByRole('checkbox', { name: 'Conferido' });
    expect(caixa).toBeEnabled();
    expect(s.queryByText(/Conferido por/)).toBeNull();
    await userEvent.click(caixa);
    await waitFor(() => expect(chamadasA(f, CONFERIR)).toBe(1));
    expect(corpoEnviado(f, CONFERIR)).toEqual({ conferido: true });
  });

  it('marcado, a linha ao lado diz quem e quando: "Conferido por SD ANDRADE em 06/12/2026"; sem a conta de quem conferiu, só o dia', async () => {
    api(CONFERIDO);
    abrir('/militares/m1');
    const s = await secao();
    expect(s.getByRole('checkbox', { name: 'Conferido' })).toBeChecked();
    expect(s.getByText('Conferido por SD ANDRADE em 06/12/2026')).toBeInTheDocument();
    cleanup();
    api({ ...CONFERIDO, voluntariado: { ...CONFERIDO.voluntariado, conferidoPor: null } });
    abrir('/militares/m1');
    expect(await (await secao()).findByText('Conferido em 06/12/2026')).toBeInTheDocument();
  });

  it('quem não cuida do Pecúlio vê o "Conferido" desligado, com a dica "Quem confere é quem cuida do Pecúlio."', async () => {
    api({ ...CONFERIDO, podeEditar: { peculio: false, escala: true } });
    abrir('/militares/m1');
    const s = await secao();
    expect(s.getByRole('checkbox', { name: 'Conferido' })).toBeDisabled();
    expect(s.getByRole('checkbox', { name: 'Voluntariado PJES' })).toBeDisabled();
    expect(s.getByLabelText('Número do processo')).toBeDisabled();
    expect(s.getByText('Quem confere é quem cuida do Pecúlio.')).toBeInTheDocument();
  });

  it('com a caixa ou o processo mudados e ainda não salvos, o "Conferido" espera: salvar desmarcaria, e a tela diz para salvar antes', async () => {
    api(CONFERIDO);
    abrir('/militares/m1');
    const s = await secao();
    fireEvent.change(s.getByLabelText('Número do processo'), { target: { value: '11/2026' } });
    expect(s.getByRole('checkbox', { name: 'Conferido' })).toBeDisabled();
    expect(s.getByText('Salve as alterações antes de conferir.')).toBeInTheDocument();
  });

  it('salvar uma mudança que desmarca o "Conferido" tira a marca e a linha de quem conferiu (a ficha volta do servidor já sem elas)', async () => {
    const DESMARCADO = { ...CONFERIDO, voluntariado: { pjes: true, processo: '11/2026', conferido: false, conferidoPor: null, conferidoEm: null } };
    const f = api(CONFERIDO, { [PATCH]: { status: 200, corpo: DESMARCADO } });
    // depois do PATCH, o servidor passa a devolver a ficha já sem o "Conferido"
    const padrao = f.getMockImplementation()!;
    let gravou = false;
    f.mockImplementation(async (entrada, init) => {
      const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
      const metodo = (init?.method ?? 'GET').toUpperCase();
      if (metodo === 'PATCH') gravou = true;
      if (gravou && metodo === 'GET' && new URL(url, 'http://localhost').pathname === '/api/militares/m1') return new Response(JSON.stringify(DESMARCADO), { status: 200, headers: { 'Content-Type': 'application/json' } });
      return padrao(entrada, init);
    });
    abrir('/militares/m1');
    const s = await secao();
    expect(s.getByRole('checkbox', { name: 'Conferido' })).toBeChecked();
    fireEvent.change(s.getByLabelText('Número do processo'), { target: { value: '11/2026' } });
    await userEvent.click(s.getByRole('button', { name: 'Salvar voluntariado' }));
    await waitFor(() => expect(s.getByRole('checkbox', { name: 'Conferido' })).not.toBeChecked());
    expect(s.queryByText(/Conferido por/)).toBeNull();
  });
});

describe('o calendário do voluntariado do mês', () => {
  const pedidos = (f: ReturnType<typeof simularApi>) => f.mock.calls.map(([e]) => String(e)).filter((u) => u.includes('/api/militares/m1/voluntariado') && !u.includes('conferido'));

  it('mostra só o que foi marcado no mês, sem botões de marcar (só leitura) nem "Salvar"', async () => {
    api();
    abrir('/militares/m1');
    const s = await secao();
    const calendario = within(await s.findByRole('group', { name: 'Calendário do voluntariado' }));
    expect(calendario.getByRole('img', { name: 'Dia 5, 08h às 16h: marcado' })).toBeInTheDocument();
    expect(calendario.getByRole('img', { name: 'Dia 5, 00h às 08h: não marcado' })).toBeInTheDocument();
    expect(calendario.queryByRole('button')).toBeNull();
    expect(s.queryByRole('button', { name: /^Salvar$|Salvar e ir/ })).toBeNull();
    expect(s.queryByRole('button', { name: 'Como marcar' })).toBeNull();
  });

  it('as setas trocam o mês e cada mês é pedido ao servidor', async () => {
    const proximo = somarMeses(MES, 1);
    const f = api(FICHA, {});
    abrir('/militares/m1');
    const s = await secao();
    await s.findByRole('group', { name: 'Calendário do voluntariado' });
    expect(pedidos(f)[0]).toContain(`mes=${MES}`);
    await userEvent.click(s.getByRole('button', { name: 'Próximo mês' }));
    await waitFor(() => expect(pedidos(f).some((u) => u.includes(`mes=${proximo}`))).toBe(true));
    await userEvent.click(s.getByRole('button', { name: 'Mês anterior' }));
    await waitFor(() => expect(pedidos(f).filter((u) => u.includes(`mes=${MES}`)).length).toBeGreaterThan(0));
  });

  it('Review Focus 4: o mês sem voluntariado mostra o calendário vazio com "Nenhum dia marcado neste mês."', async () => {
    api(FICHA, { 'GET /api/militares/m1/voluntariado': { status: 200, corpo: DO_MES(MES) } });
    abrir('/militares/m1');
    const s = await secao();
    expect(await s.findByText('Nenhum dia marcado neste mês.')).toBeInTheDocument();
    expect(s.getByRole('group', { name: 'Calendário do voluntariado' })).toBeInTheDocument();
  });

  it('se o calendário não carrega, a seção diz isso sem derrubar o resto da ficha', async () => {
    api(FICHA, { 'GET /api/militares/m1/voluntariado': { status: 500, corpo: { erro: 'Erro interno.' } } });
    abrir('/militares/m1');
    const s = await secao();
    expect(await s.findByRole('alert')).toBeInTheDocument();
    expect(s.getByRole('checkbox', { name: 'Voluntariado PJES' })).toBeEnabled();
  });
});

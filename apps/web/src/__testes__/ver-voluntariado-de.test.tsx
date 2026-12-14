import type { FaixaDeDisponibilidade, MeuVoluntariado, MilitarParaVerVoluntariado, RegistroDeAlteracao, VoluntariadoDoMilitar } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MENSAGEM_PENDENTE } from '@/componentes/AlteracoesPendentes';
import type { EuDaApi } from '@/api/eu';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, responderConfirmacao, simularApi } from './apoio';
import { fixarHoje } from './relogio-fixo';

// 6.186.1, Tarefa 2: "Ver o voluntariado de" e as Correções. Dados fictícios: hoje é 13/12/2026.
fixarHoje('2026-12-13');
const MES = '2026-12';
const UNIDADE = EU_EXEMPLO.unidades[0]!;
const COMUM: EuDaApi = { ...EU_EXEMPLO, papeis: [], unidades: [UNIDADE], lotacao: UNIDADE };
const BLOCOS = [{ inicio: '00:00', fim: '08:00' }, { inicio: '08:00', fim: '16:00' }, { inicio: '16:00', fim: '24:00' }];
const dia = (n: number, mes = MES) => `${mes}-${String(n).padStart(2, '0')}`;
const faixa = (n: number, inicio: string, fim: string): FaixaDeDisponibilidade => ({ data: dia(n), inicio, fim });
const base = (extra: Partial<VoluntariadoDoMilitar> = {}): VoluntariadoDoMilitar => ({
  militarId: 'm-eu', mes: MES, faixas: [], doMesAnterior: [], blocos: BLOCOS, folgas: null, servicos: [], editavel: { de: dia(13), ate: dia(31) }, podeEditar: true, motivoDaEdicao: null,
  militar: { posto: 'Sd', nomeGuerra: 'FICTICIO', matricula: EU_EXEMPLO.militar.matricula, lotacao: '1ª SB / 2º GB' }, ...extra,
});
const MEU: MeuVoluntariado = { ...base(), coletaAberta: false, podeMarcar: true, motivo: null, voluntarioPjes: true, lotacao: '1ª SB / 2º GB' };
const FONSECA = base({
  militarId: 'm2', faixas: [faixa(20, '08:00', '16:00')], folgas: [dia(14)], motivoDaEdicao: 'Você pode editar: o Sd FONSECA é da sua seção.',
  militar: { posto: 'Sd', nomeGuerra: 'FONSECA', matricula: '102744-8', lotacao: '1ª SB / 2º GB' },
});
const DANTAS = base({
  militarId: 'm3', faixas: [faixa(20, '08:00', '16:00')], podeEditar: false, motivoDaEdicao: 'Só para ver: quem edita é ele ou quem cuida das escalas dele.',
  militar: { posto: 'Cb', nomeGuerra: 'DANTAS', matricula: '102508-1', lotacao: '1ª SB / 3º GB' },
});
const ACHADOS: MilitarParaVerVoluntariado[] = [
  { militarId: 'm2', posto: 'Sd', nomeGuerra: 'FONSECA', matricula: '102744-8', lotacao: '1ª SB / 2º GB', podeEditar: true },
  { militarId: 'm3', posto: 'Cb', nomeGuerra: 'DANTAS', matricula: '102508-1', lotacao: '1ª SB / 3º GB', podeEditar: false },
];
const REGISTRO: RegistroDeAlteracao[] = [
  { id: 'r3', em: '2026-12-11T19:02:00.000Z', por: { patente: '2º Sgt', nomeGuerra: 'BARRETO' }, tipo: 'voluntariado_apagado', data: dia(21), antes: [], depois: null, justificativa: null, texto: 'Dia 21: o Pronto 08h–08h ocupou o horário e apagou a marca das 08h às 16h.' },
  { id: 'r2', em: '2026-12-10T12:41:00.000Z', por: { patente: '2º Sgt', nomeGuerra: 'BARRETO' }, tipo: 'voluntariado_corrigido', data: dia(23), antes: [], depois: [], justificativa: null, texto: 'Dia 23: marcou das 16h às 00h.' },
  { id: 'r1', em: '2026-12-08T17:20:00.000Z', por: null, tipo: 'voluntariado_apagado', data: dia(20), antes: [], depois: null, justificativa: null, texto: 'Dia 20: o Pronto 08h–08h ocupou o horário e apagou a marca das 16h às 00h.' },
];

function api(extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: COMUM },
    [`GET /api/eu/voluntariado/${MES}`]: { status: 200, corpo: MEU },
    [`GET /api/militares/m-eu/voluntariado/${MES}/registro`]: { status: 200, corpo: [] },
    'GET /api/voluntariado/militares': { status: 200, corpo: ACHADOS },
    [`GET /api/militares/m2/voluntariado/${MES}`]: { status: 200, corpo: FONSECA },
    [`GET /api/militares/m3/voluntariado/${MES}`]: { status: 200, corpo: DANTAS },
    [`GET /api/militares/m2/voluntariado/${MES}/registro`]: { status: 200, corpo: [] },
    [`GET /api/militares/m3/voluntariado/${MES}/registro`]: { status: 200, corpo: [] },
    ...extra,
  });
}
const campo = () => screen.getByRole('combobox', { name: 'Ver o voluntariado de' });
const calendario = () => screen.getByRole('group', { name: 'Calendário do voluntariado' });
const abrirTela = async (caminho = `/meu-voluntariado?mes=${MES}`) => {
  const router = abrir(caminho);
  await screen.findByRole('group', { name: 'Calendário do voluntariado' });
  return router;
};
const escolher = async (nome: RegExp, titulo: string) => {
  await userEvent.type(campo(), 'sd f');
  await userEvent.click(await screen.findByRole('option', { name: nome }));
  await screen.findByRole('heading', { name: titulo });
};
const buscas = (f: ReturnType<typeof simularApi>) => f.mock.calls.map(([u]) => String(u)).filter((u) => u.includes('/api/voluntariado/militares'));

afterEach(() => window.localStorage.clear());

describe('"Ver o voluntariado de" (6.186.1)', () => {
  it('com menos de 3 letras não busca; com 3 mostra quem se pode editar e quem é só para ver', async () => {
    const f = api();
    await abrirTela();
    await userEvent.type(campo(), 'fo');
    expect(screen.getByText('Digite ao menos 3 letras ou a matrícula.')).toBeInTheDocument();
    expect(screen.queryByRole('option')).toBeNull();
    // passada a pausa da digitação, nada foi pedido à API (ela recusa menos de 3 letras)
    await new Promise((r) => setTimeout(r, 400));
    expect(buscas(f)).toHaveLength(0);
    await userEvent.type(campo(), 'n');
    const opcoes = await screen.findAllByRole('option');
    expect(opcoes).toHaveLength(2);
    expect(opcoes[0]).toHaveTextContent('SdFONSECA');
    expect(opcoes[0]).toHaveTextContent('102744-8 · 1ª SB / 2º GB');
    expect(opcoes[0]).toHaveTextContent('Você pode editar');
    expect(opcoes[1]).toHaveTextContent('Só para ver');
    // só a busca do texto pronto, e não uma por letra
    expect(buscas(f)).toHaveLength(1);
    expect(buscas(f)[0]).toContain('texto=fon');
  });

  it('sem resultado, diz que não há ninguém', async () => {
    api({ 'GET /api/voluntariado/militares': { status: 200, corpo: [] } });
    await abrirTela();
    await userEvent.type(campo(), 'zzz');
    expect(await screen.findByText('Ninguém com esse nome ou matrícula.')).toBeInTheDocument();
  });

  it('pelo teclado: as setas escolhem, Enter abre, Esc fecha a lista', async () => {
    api();
    await abrirTela();
    await userEvent.type(campo(), 'sd f');
    await screen.findAllByRole('option');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('option')).toBeNull();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    expect(await screen.findByRole('heading', { name: 'Cb DANTAS' })).toBeInTheDocument();
  });

  it('escolher troca a frase e o calendário, mostra o motivo, e o "X" volta ao meu', async () => {
    api();
    const router = await abrirTela();
    await escolher(/FONSECA/, 'Sd FONSECA');
    expect(screen.getByText('Você está no voluntariado de Sd FONSECA. Dá para mudar de hoje, 13/12, até 31 de janeiro. Dia que passou não muda.')).toBeInTheDocument();
    expect(screen.getByText('Você pode editar: o Sd FONSECA é da sua seção.')).toBeInTheDocument();
    expect((router.state.location.search as { de?: string }).de).toBe('m2');
    expect(screen.queryByRole('combobox', { name: 'Ver o voluntariado de' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Dias de folga da equipe dele' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao meu voluntariado' }));
    expect(await screen.findByText(/^Marque os dias e horários/)).toBeInTheDocument();
    expect(campo()).toHaveValue('');
  });

  it('escolher a si mesmo na busca fica no próprio voluntariado', async () => {
    api({ 'GET /api/voluntariado/militares': { status: 200, corpo: [{ militarId: 'm-eu', posto: 'Sd', nomeGuerra: 'ANDRADE', matricula: EU_EXEMPLO.militar.matricula, lotacao: '1ª SB', podeEditar: true }] } });
    const router = await abrirTela();
    await userEvent.type(campo(), 'and');
    await userEvent.click(await screen.findByRole('option', { name: /ANDRADE/ }));
    expect((router.state.location.search as { de?: string }).de).toBeUndefined();
    expect(campo()).toHaveValue('');
    expect(screen.getByText(/^Marque os dias e horários/)).toBeInTheDocument();
  });

  it('"Só para ver": sem teclas, atalhos, "Limpar" nem "Salvar", e nada é gravado (Review Focus 4)', async () => {
    const f = api();
    await abrirTela(`/meu-voluntariado?mes=${MES}&de=m3`);
    await screen.findByRole('heading', { name: 'Cb DANTAS' });
    expect(screen.getByText('Você está vendo o voluntariado de Cb DANTAS, em dezembro.')).toBeInTheDocument();
    expect(screen.getByText('Só para ver: quem edita é ele ou quem cuida das escalas dele.')).toBeInTheDocument();
    expect(within(calendario()).queryAllByRole('button')).toHaveLength(0);
    for (const nome of [/^Salvar/, 'Limpar', /Todos os sábados/, /Dias de folga/, /^Copiar de/, 'Como marcar']) expect(screen.queryByRole('button', { name: nome })).toBeNull();
    expect(f.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
  });

  it('num mês que passou, a frase é a do mês', async () => {
    api({ [`GET /api/militares/m2/voluntariado/2026-11`]: { status: 200, corpo: { ...FONSECA, mes: '2026-11', faixas: [], editavel: null } }, [`GET /api/militares/m2/voluntariado/2027-02`]: { status: 200, corpo: { ...FONSECA, mes: '2027-02', faixas: [], editavel: null } } });
    await abrirTela('/meu-voluntariado?mes=2026-11&de=m2');
    expect(screen.getByText('Novembro já passou: fica só para ver.')).toBeInTheDocument();
  });

  it('num mês que ainda não dá para marcar, a frase diz quando abre', async () => {
    api({ [`GET /api/militares/m2/voluntariado/2027-02`]: { status: 200, corpo: { ...FONSECA, mes: '2027-02', faixas: [], editavel: null } } });
    await abrirTela('/meu-voluntariado?mes=2027-02&de=m2');
    expect(screen.getByText('Fevereiro ainda não dá para marcar. Abre em 1º de janeiro.')).toBeInTheDocument();
  });

  it('salvar o de outro pede confirmação e só grava em "Alterar"', async () => {
    const f = api({ [`PATCH /api/militares/m2/voluntariado/${MES}`]: { status: 200, corpo: { ...FONSECA, faixas: [faixa(19, '08:00', '16:00'), faixa(20, '08:00', '16:00')] } } });
    await abrirTela();
    await escolher(/FONSECA/, 'Sd FONSECA');
    await userEvent.click(within(calendario()).getByRole('button', { name: 'Dia 19, 08h às 16h' }));
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    const dialogo = await screen.findByRole('dialog');
    expect(dialogo).toHaveTextContent('Alterar o voluntariado de Sd FONSECA?');
    expect(dialogo).toHaveTextContent('A sua alteração fica no registro, com o seu nome.');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chamadasA(f, `PATCH /api/militares/m2/voluntariado/${MES}`)).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await responderConfirmacao('Alterar');
    expect(await screen.findByText('Voluntariado de dezembro salvo: 1 dia mudado.')).toBeInTheDocument();
    expect(corpoEnviado(f, `PATCH /api/militares/m2/voluntariado/${MES}`)).toEqual({ dias: [{ data: dia(19), faixas: [{ inicio: '08:00', fim: '16:00' }] }] });
  });

  it('com mudança por salvar, voltar ao meu pergunta antes de descartar', async () => {
    api();
    await abrirTela();
    await escolher(/FONSECA/, 'Sd FONSECA');
    await userEvent.click(within(calendario()).getByRole('button', { name: 'Dia 19, 08h às 16h' }));
    const pergunta = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao meu voluntariado' }));
    await waitFor(() => expect(pergunta).toHaveBeenCalledWith(MENSAGEM_PENDENTE));
    expect(screen.getByRole('heading', { name: 'Sd FONSECA' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Alterações' })).toHaveTextContent('1 dia');
    pergunta.mockRestore();
  });
});

describe('as Correções embaixo do calendário (6.186.1)', () => {
  it('no voluntariado de outro: a frase, o dia em negrito e quem fez, ou "ao ser escalado por" no que um serviço apagou', async () => {
    api({ [`GET /api/militares/m2/voluntariado/${MES}/registro`]: { status: 200, corpo: REGISTRO } });
    await abrirTela(`/meu-voluntariado?mes=${MES}&de=m2`);
    const secao = await screen.findByRole('region', { name: 'Correções' });
    expect(within(secao).getByText('O que outra pessoa mudou no voluntariado do Sd FONSECA em dezembro, e o que um serviço apagou.')).toBeInTheDocument();
    const itens = within(secao).getAllByRole('listitem');
    expect(itens).toHaveLength(3);
    expect(within(itens[0]!).getByText('Dia 21:').tagName).toBe('STRONG');
    expect(itens[0]).toHaveTextContent('Dia 21: o Pronto 08h–08h ocupou o horário e apagou a marca das 08h às 16h.');
    expect(itens[0]).toHaveTextContent('ao ser escalado por 2º Sgt BARRETO · 11/12/2026 às 16:02');
    expect(itens[1]).toHaveTextContent('por 2º Sgt BARRETO · 10/12/2026 às 09:41');
    expect(itens[1]).not.toHaveTextContent('ao ser escalado');
    // sem sessão (carga): só a data
    expect(within(itens[2]!).getByText('08/12/2026 às 14:20')).toBeInTheDocument();
  });

  it('no meu voluntariado, a frase fala do meu', async () => {
    api({ [`GET /api/militares/m-eu/voluntariado/${MES}/registro`]: { status: 200, corpo: REGISTRO } });
    await abrirTela();
    expect(await screen.findByText('O que outra pessoa mudou no seu voluntariado em dezembro, e o que um serviço apagou.')).toBeInTheDocument();
  });

  it('sem linhas, ou sem poder ler o registro, o quadro não aparece', async () => {
    const f = api({ [`GET /api/militares/m-eu/voluntariado/${MES}/registro`]: { status: 403, corpo: { erro: 'Sem permissão.' } } });
    await abrirTela();
    await waitFor(() => expect(chamadasA(f, `GET /api/militares/m-eu/voluntariado/${MES}/registro`)).toBe(1));
    expect(screen.queryByRole('region', { name: 'Correções' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

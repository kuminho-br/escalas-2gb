import type { ArvoreDoEfetivo, DocumentoNoHistorico, EfetivoDaCorporacao, EfetivoDoDia, GuarnicaoNaCorporacao } from 'contratos';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { blocosDaArvore, estadoDaMarca, alternarMarca, unidadesDoPdf } from '@/lib/efetivo-subordinadas';
import { abrir, abrirComClient, chamadasA, corpoEnviado, EU_EXEMPLO, simularApi } from './apoio';

// 6.255: o Efetivo do dia com as unidades de baixo, em blocos, e o PDF de várias unidades num arquivo só. Dados fictícios: a 1ª SB (a da conta) com a "SB Alfa" (2 guarnições; dentro dela, a "Seç Alfa 1", com 1),
// a "SB Bravo" (nada no dia) e a "SB Charlie" (1). Dia 12/12/2026.
const DIA = '2026-12-12';
const ARVORE: ArvoreDoEfetivo = {
  // a unidade de cima (a 1ª SB) tem uma guarnição no dia; a conta confecciona nela
  proprias: 1,
  podeGerarPdf: true,
  unidades: [
    { id: 'u-alfa', sigla: 'SB Alfa', maeId: 'u-1sb', guarnicoes: 2 },
    { id: 'u-alfa1', sigla: 'Seç Alfa 1', maeId: 'u-alfa', guarnicoes: 1 },
    { id: 'u-bravo', sigla: 'SB Bravo', maeId: 'u-1sb', guarnicoes: 0 },
    { id: 'u-charlie', sigla: 'SB Charlie', maeId: 'u-1sb', guarnicoes: 1 },
  ],
};
const guarnicao = (nome: string, chefe: string): GuarnicaoNaCorporacao => ({
  guarnicaoId: `g-${nome}`, nome, descricao: null, viatura: null, ativada: true, escala: { escalaId: 'e1', nome: 'Ordinário', estado: 'publicada' },
  linhas: [{ funcao: 'Chefe', vaga: false, posto: 'SD', nomeGuerra: chefe, matricula: '100001-1', servico: { nome: 'Pronto', cor: '#2F8F5B' } }],
});
const blocoDe = (id: string, sigla: string, guarnicoes: GuarnicaoNaCorporacao[]): EfetivoDaCorporacao => ({
  dia: DIA, unidadeId: id, unidadeSigla: sigla,
  turnos: [{ letra: 'A', inicio: '08:00', fim: '20:00', fimNoDiaSeguinte: false, desde: 0, guarnicoes }],
  escalas: [{ escalaId: 'e1', nome: 'Ordinário', cor: '#2F8F5B', estado: 'publicada', emRetificacao: false }],
});
const rotaBloco = (u: string) => `GET /api/visualizacao/unidades/${u}/efetivo/${DIA}`;
const ROTA_ARVORE = `GET /api/visualizacao/unidades/u-1sb/efetivo/${DIA}/arvore`;
const BLOCOS = {
  [rotaBloco('u-alfa')]: { status: 200, corpo: blocoDe('u-alfa', 'SB Alfa', [guarnicao('ABT-ALFA', 'ALFINO'), guarnicao('APH-ALFA', 'ALFONSO')]) },
  [rotaBloco('u-alfa1')]: { status: 200, corpo: blocoDe('u-alfa1', 'Seç Alfa 1', [guarnicao('ABT-SEC', 'SECUNDINO')]) },
  [rotaBloco('u-charlie')]: { status: 200, corpo: blocoDe('u-charlie', 'SB Charlie', [guarnicao('ABT-CHARLIE', 'CARLINHOS')]) },
};
const guarnicaoDoEscalante = (g: string) => ({ guarnicaoId: g, nome: g, viatura: null, ordem: 1, ativada: true, horarios: [{ inicio: '08:00', fim: '20:00' }], faltas: [], funcoes: [], alocados: 0 });
const EFETIVO: EfetivoDoDia = { data: DIA, meta: { origem: 'padrao', total: 1, ativadas: 1 }, guarnicoes: [guarnicaoDoEscalante('g1')], desativadas: [], cotas: [], semEscala: [], semFuncao: [] };
const SEM_GUARNICAO: EfetivoDoDia = { ...EFETIVO, meta: { origem: 'padrao', total: 0, ativadas: 0 }, guarnicoes: [] };
const GERADO: DocumentoNoHistorico = { id: 'd1', tipo: 'efetivo_do_dia', titulo: 'Efetivo do dia · 1ª SB (4 unidades)', referencia: DIA, previa: false, geradoEm: '2026-12-12T15:00:00.000Z', por: 'SD ANDRADE', desatualizado: false };

function api(arvore: ArvoreDoEfetivo | 'erro' = ARVORE, efetivo: EfetivoDoDia = EFETIVO, extra: Parameters<typeof simularApi>[0] = {}) {
  return simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    [`GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`]: { status: 200, corpo: efetivo },
    'GET /api/unidades/u-1sb/guarnicoes': { status: 200, corpo: [] },
    [ROTA_ARVORE]: arvore === 'erro' ? { status: 404 } : { status: 200, corpo: arvore },
    ...BLOCOS,
    'POST /api/visualizacao/documentos': { status: 201, corpo: GERADO },
    ...extra,
  });
}
const abrirTela = async () => {
  const f = api();
  abrir(`/efetivo-por-dia?data=${DIA}`);
  await screen.findByRole('region', { name: 'Unidades de baixo' });
  return f;
};
const bloco = (sigla: string) => within(screen.getByRole('region', { name: sigla }));
const marca = (sigla: string) => screen.getByRole('checkbox', { name: `${sigla} entra no PDF` }) as HTMLInputElement;
const botaoPdf = () => screen.getByRole('button', { name: /^Gerar PDF/ });

afterEach(() => window.localStorage.clear());

describe('o que o Efetivo do dia faz com as unidades de baixo (a lógica)', () => {
  it('monta os blocos aninhados na ordem da árvore e põe as unidades sem nada numa linha no fim', () => {
    const b = blocosDaArvore(ARVORE, 'u-1sb');
    expect(b.raizes.map((r) => [r.sigla, r.nivel, r.filhos.map((f) => f.sigla)])).toEqual([['SB Alfa', 1, ['Seç Alfa 1']], ['SB Charlie', 1, []]]);
    expect(b.semGuarnicao).toEqual(['SB Bravo']);
  });

  it('a unidade com guarnição só nas de dentro vira bloco (de passagem); a que não tem nada dentro dela, nem ela, vai para a linha, com as de dentro', () => {
    const b = blocosDaArvore(
      { unidades: [
        { id: 'a', sigla: 'Passagem', maeId: 'raiz', guarnicoes: 0 }, { id: 'a1', sigla: 'Dentro com guarnição', maeId: 'a', guarnicoes: 1 },
        { id: 'b', sigla: 'Vazia', maeId: 'raiz', guarnicoes: 0 }, { id: 'b1', sigla: 'Vazia dentro', maeId: 'b', guarnicoes: 0 },
      ] },
      'raiz',
    );
    expect(b.raizes.map((r) => r.sigla)).toEqual(['Passagem']);
    expect(b.raizes[0]!.filhos.map((f) => f.sigla)).toEqual(['Dentro com guarnição']);
    expect(b.semGuarnicao).toEqual(['Vazia', 'Vazia dentro']);
  });

  it('a unidade de uma mãe que não está na árvore (extinta no dia) sobe para a primeira camada: não some da tela nem do PDF', () => {
    const b = blocosDaArvore({ unidades: [{ id: 'orfa', sigla: 'Órfã', maeId: 'extinta', guarnicoes: 1 }, { id: 'normal', sigla: 'Normal', maeId: 'raiz', guarnicoes: 1 }] }, 'raiz');
    expect(b.raizes.map((r) => r.sigla)).toEqual(['Órfã', 'Normal']);
  });

  it('marcar um bloco marca tudo o que está dentro; desmarcar um de dentro deixa o de fora a meio; o PDF sai na ordem da tela, sem o desmarcado', () => {
    const { raizes } = blocosDaArvore(ARVORE, 'u-1sb');
    const [alfa, charlie] = raizes as [(typeof raizes)[number], (typeof raizes)[number]];
    let tiradas = new Set<string>();
    expect(estadoDaMarca(alfa, tiradas)).toBe('marcado');
    tiradas = alternarMarca(alfa.filhos[0]!, tiradas);
    expect(estadoDaMarca(alfa, tiradas)).toBe('parcial');
    expect(unidadesDoPdf(raizes, tiradas)).toEqual(['u-alfa', 'u-charlie']);
    // a meio, tocar liga tudo; ligado, tocar desliga tudo o que está dentro
    tiradas = alternarMarca(alfa, tiradas);
    expect(estadoDaMarca(alfa, tiradas)).toBe('marcado');
    tiradas = alternarMarca(alfa, tiradas);
    expect(estadoDaMarca(alfa, tiradas)).toBe('nao');
    expect(estadoDaMarca(charlie, tiradas)).toBe('marcado');
    expect(unidadesDoPdf(raizes, tiradas)).toEqual(['u-charlie']);
  });
});

describe('o Efetivo do dia do escalante com as unidades de baixo (6.255)', () => {
  it('a unidade sem unidades de baixo fica igual à de hoje: nada de blocos, e o botão é só "Gerar PDF", com o pedido de sempre', async () => {
    const f = api({ unidades: [], proprias: 1, podeGerarPdf: false });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    expect(await screen.findByText(/Meta do dia/)).toBeInTheDocument();
    await waitFor(() => expect(chamadasA(f, ROTA_ARVORE)).toBe(1));
    expect(screen.queryByRole('region', { name: 'Unidades de baixo' })).toBeNull();
    const pdf = screen.getByRole('button', { name: 'Gerar PDF' });
    await userEvent.click(pdf);
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/visualizacao/documentos')).toEqual({ tipo: 'efetivo_do_dia', unidadeId: 'u-1sb', dia: DIA }));
  });

  it('se a árvore não vem (erro), a tela é a de sempre, sem blocos nem mensagem', async () => {
    api('erro');
    abrir(`/efetivo-por-dia?data=${DIA}`);
    expect(await screen.findByText(/Meta do dia/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Unidades de baixo' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Gerar PDF' })).toBeInTheDocument();
  });

  it('os blocos das unidades logo abaixo aparecem abertos, cada um com as guarnições do dia; os de dentro e a linha "Sem guarnição neste dia" ficam depois', async () => {
    const f = await abrirTela();
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label')).filter((n) => n && /^(SB|Seç)/.test(n))).toEqual(['SB Alfa', 'Seç Alfa 1', 'SB Charlie']);
    // as de baixo logo abaixo abertas: o efetivo delas foi lido; a Seç Alfa 1 (de dentro) ainda não
    await waitFor(() => expect(bloco('SB Alfa').getByText('ABT-ALFA')).toBeInTheDocument());
    expect(bloco('SB Charlie').getByText('ABT-CHARLIE')).toBeInTheDocument();
    expect(chamadasA(f, rotaBloco('u-alfa'))).toBe(1);
    expect(chamadasA(f, rotaBloco('u-charlie'))).toBe(1);
    expect(chamadasA(f, rotaBloco('u-alfa1'))).toBe(0);
    expect(screen.queryByText('ABT-SEC')).toBeNull();
    // a unidade sem guarnição não tem bloco: só a linha do fim; e não foi lida
    expect(screen.queryByRole('region', { name: 'SB Bravo' })).toBeNull();
    expect(screen.getByText('Sem guarnição neste dia: SB Bravo.')).toBeInTheDocument();
    expect(chamadasA(f, rotaBloco('u-bravo'))).toBe(0);
    // só a árvore foi pedida ao abrir: uma vez
    expect(chamadasA(f, ROTA_ARVORE)).toBe(1);
  });

  it('o bloco de dentro só lê quando é aberto, e fecha de novo sem ler outra vez', async () => {
    const f = await abrirTela();
    const dentro = within(screen.getByRole('region', { name: 'Seç Alfa 1' }));
    const abrirDentro = dentro.getByRole('button', { name: /Seç Alfa 1/ });
    expect(abrirDentro).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(abrirDentro);
    expect(await screen.findByText('ABT-SEC')).toBeInTheDocument();
    expect(chamadasA(f, rotaBloco('u-alfa1'))).toBe(1);
    await userEvent.click(abrirDentro);
    expect(screen.queryByText('ABT-SEC')).toBeNull();
    await userEvent.click(abrirDentro);
    expect(await screen.findByText('ABT-SEC')).toBeInTheDocument();
    expect(chamadasA(f, rotaBloco('u-alfa1'))).toBe(1);
  });

  it('as marcas começam todas ligadas e o botão diz quantas: a unidade de cima (tem guarnição) e as três com guarnição', async () => {
    await abrirTela();
    for (const s of ['SB Alfa', 'Seç Alfa 1', 'SB Charlie']) expect(marca(s)).toBeChecked();
    expect(botaoPdf()).toHaveTextContent('Gerar PDF (4)');
  });

  it('desmarcar um bloco de dentro deixa o de fora a meio (indeterminado) e o PDF sai sem ele; tocar no de fora liga tudo e, ligado, desliga tudo', async () => {
    const f = await abrirTela();
    await userEvent.click(marca('Seç Alfa 1'));
    expect(marca('Seç Alfa 1')).not.toBeChecked();
    expect(marca('SB Alfa').indeterminate).toBe(true);
    expect(botaoPdf()).toHaveTextContent('Gerar PDF (3)');
    await userEvent.click(botaoPdf());
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/visualizacao/documentos')).toEqual({ tipo: 'efetivo_do_dia', unidadeId: 'u-1sb', dia: DIA, unidades: ['u-1sb', 'u-alfa', 'u-charlie'] }));
    expect(await screen.findByText('PDF gerado')).toBeInTheDocument();
    // a meio, tocar no de fora liga tudo; ligado, desliga tudo o que está dentro dele
    await userEvent.keyboard('{Escape}');
    await userEvent.click(marca('SB Alfa'));
    expect(marca('Seç Alfa 1')).toBeChecked();
    expect(botaoPdf()).toHaveTextContent('Gerar PDF (4)');
    await userEvent.click(marca('SB Alfa'));
    expect(marca('SB Alfa')).not.toBeChecked();
    expect(marca('Seç Alfa 1')).not.toBeChecked();
    expect(botaoPdf()).toHaveTextContent('Gerar PDF (2)');
  });

  it('o PDF inclui o que está marcado mesmo que o bloco não tenha sido aberto (a Seç Alfa 1 está fechada)', async () => {
    const f = await abrirTela();
    expect(chamadasA(f, rotaBloco('u-alfa1'))).toBe(0);
    await userEvent.click(botaoPdf());
    await waitFor(() => expect((corpoEnviado(f, 'POST /api/visualizacao/documentos') as { unidades: string[] }).unidades).toEqual(['u-1sb', 'u-alfa', 'u-alfa1', 'u-charlie']));
    expect(chamadasA(f, rotaBloco('u-alfa1'))).toBe(0);
  });

  it('a unidade de cima só entra no PDF se o servidor diz que ela tem guarnição no dia de serviço (e não pelo que a tela da Confecção mostra)', async () => {
    const f = api({ ...ARVORE, proprias: 0 });
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('region', { name: 'Unidades de baixo' });
    expect(botaoPdf()).toHaveTextContent('Gerar PDF (3)');
    await userEvent.click(botaoPdf());
    await waitFor(() => expect((corpoEnviado(f, 'POST /api/visualizacao/documentos') as { unidades: string[] }).unidades).toEqual(['u-alfa', 'u-alfa1', 'u-charlie']));
  });

  it('com mais de 30 marcadas o botão fica desligado e a frase do limite aparece', async () => {
    const muitas: ArvoreDoEfetivo = { proprias: 1, podeGerarPdf: true, unidades: Array.from({ length: 30 }, (_, i) => ({ id: `u-m${i}`, sigla: `SB Muitas ${i + 1}`, maeId: 'u-1sb', guarnicoes: 1 })) };
    api(muitas, EFETIVO, Object.fromEntries(muitas.unidades.map((u) => [rotaBloco(u.id), { status: 200, corpo: blocoDe(u.id, u.sigla, [guarnicao(`G-${u.sigla}`, 'NOME')]) }])));
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('region', { name: 'Unidades de baixo' });
    // 30 de baixo e a de cima (tem guarnição): 31
    expect(botaoPdf()).toHaveTextContent('Gerar PDF (31)');
    expect(botaoPdf()).toBeDisabled();
    expect(screen.getByText('Marque até 30 unidades para gerar o PDF.')).toBeInTheDocument();
    await userEvent.click(marca('SB Muitas 1'));
    expect(botaoPdf()).toHaveTextContent('Gerar PDF (30)');
    expect(botaoPdf()).toBeEnabled();
    expect(screen.queryByText('Marque até 30 unidades para gerar o PDF.')).toBeNull();
  });

  it('a unidade de cima sem guarnição própria abre direto nos blocos, sem o "Nenhuma guarnição neste dia"; e o PDF não leva a de cima', async () => {
    const f = api({ ...ARVORE, proprias: 0 }, SEM_GUARNICAO);
    abrir(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('region', { name: 'Unidades de baixo' });
    expect(screen.queryByText('Nenhuma guarnição neste dia')).toBeNull();
    expect(botaoPdf()).toHaveTextContent('Gerar PDF (3)');
    await userEvent.click(botaoPdf());
    await waitFor(() => expect((corpoEnviado(f, 'POST /api/visualizacao/documentos') as { unidades: string[] }).unidades).toEqual(['u-alfa', 'u-alfa1', 'u-charlie']));
  });

  it('lançar na unidade de cima (que invalida o efetivo do dia) não lê de novo os blocos das de baixo nem a árvore', async () => {
    const f = api();
    const { queryClient } = abrirComClient(`/efetivo-por-dia?data=${DIA}`);
    await screen.findByRole('region', { name: 'Unidades de baixo' });
    await waitFor(() => expect(bloco('SB Alfa').getByText('ABT-ALFA')).toBeInTheDocument());
    const antes = chamadasA(f, `GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`);
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ['efetivo-do-dia'] });
    });
    await waitFor(() => expect(chamadasA(f, `GET /api/unidades/u-1sb/efetivo-do-dia/${DIA}`)).toBe(antes + 1));
    expect(chamadasA(f, rotaBloco('u-alfa'))).toBe(1);
    expect(chamadasA(f, rotaBloco('u-charlie'))).toBe(1);
    expect(chamadasA(f, ROTA_ARVORE)).toBe(1);
  });

  it('os blocos são só para ler: sem meta, sem "Adicionar guarnição" nem escalar neles', async () => {
    await abrirTela();
    await waitFor(() => expect(bloco('SB Alfa').getByText('ABT-ALFA')).toBeInTheDocument());
    for (const s of ['SB Alfa', 'SB Charlie']) {
      expect(bloco(s).queryByRole('button', { name: /Adicionar guarnição|Voltar ao padrão|Desativar/ })).toBeNull();
    }
    // o "Adicionar guarnição" da tela é um só (o da unidade de cima)
    expect(screen.getAllByRole('button', { name: 'Adicionar guarnição' })).toHaveLength(1);
  });
});

describe('o Efetivo do dia da Visualização com as unidades de baixo (6.255)', () => {
  const EU_COMUM = { ...EU_EXEMPLO, papeis: [], lotacao: { id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', '2º GB', '1ª SB'], nivel: 2, tipo: 'secao', maeId: null } };
  const UNIDADES = [{ id: 'u-gb', sigla: '2º GB', nivel: 1, maeId: null }, { id: 'u-1sb', sigla: '1ª SB', nivel: 2, maeId: 'u-gb' }];
  const aVisualizacao = (eu: unknown, pode = true) =>
    simularApi({
      '/api/eu': { status: 200, corpo: eu },
      'GET /api/consulta/unidades': { status: 200, corpo: UNIDADES },
      [rotaBloco('u-1sb')]: { status: 200, corpo: blocoDe('u-1sb', '1ª SB', [guarnicao('ABT-CIMA', 'CIMINO')]) },
      [ROTA_ARVORE]: { status: 200, corpo: pode ? ARVORE : { ...ARVORE, podeGerarPdf: false } },
      ...BLOCOS,
      'POST /api/visualizacao/documentos': { status: 201, corpo: GERADO },
    });

  it('qualquer conta vê os blocos; quem não confecciona na unidade não tem a marca nem o "Gerar PDF" (o servidor diz isso na árvore)', async () => {
    aVisualizacao(EU_COMUM, false);
    abrir(`/efetivo-da-corporacao?dia=${DIA}&unidade=u-1sb`);
    await screen.findByRole('region', { name: 'Unidades de baixo' });
    await waitFor(() => expect(within(screen.getByRole('region', { name: 'SB Alfa' })).getByText('ABT-ALFA')).toBeInTheDocument());
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Gerar PDF/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'PDFs gerados' })).toBeInTheDocument();
    expect(screen.getByText('Sem guarnição neste dia: SB Bravo.')).toBeInTheDocument();
  });

  it('quem confecciona vê a marca de cada bloco e o "Gerar PDF (N)", e o pedido leva as unidades na ordem da tela', async () => {
    const f = aVisualizacao(EU_EXEMPLO);
    abrir(`/efetivo-da-corporacao?dia=${DIA}&unidade=u-1sb`);
    await screen.findByRole('region', { name: 'Unidades de baixo' });
    await userEvent.click(marca('SB Charlie'));
    expect(botaoPdf()).toHaveTextContent('Gerar PDF (3)');
    await userEvent.click(botaoPdf());
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/visualizacao/documentos')).toEqual({ tipo: 'efetivo_do_dia', unidadeId: 'u-1sb', dia: DIA, unidades: ['u-1sb', 'u-alfa', 'u-alfa1'] }));
  });
});

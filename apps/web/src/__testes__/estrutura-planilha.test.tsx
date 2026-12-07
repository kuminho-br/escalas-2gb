import type { EfeitoDeMover, NoDaArvore, PreviaDaEstrutura } from 'contratos';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, EU_EXEMPLO, simularApi } from './apoio';

// 6.124, Task 5: carregar a planilha da Estrutura na tela, com a prévia linha a linha. Dados fictícios.
const GB = { id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null };
const GESTOR = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-gb', unidadeSigla: '2º GB' }], unidades: [GB] };
const ARVORE: NoDaArvore = {
  id: 'u-gb', sigla: '2º GB', nome: '2º Grupamento de Bombeiros', tipo: { codigo: 'grupamento', nome: 'Grupamento', ordem: 3 }, desde: '2026-01-01', ate: null, filhas: [], podeEditar: true, podeReorganizar: false,
  ligados: { unidades: 0, militaresHoje: 0, militaresNaArvore: 0, historico: [] },
};
const EFEITO: EfeitoDeMover = {
  passamAAlcancar: [{ nome: 'SD LATERAL', papel: 'gestor', unidadeSigla: 'DivOp' }], deixamDeAlcancar: [{ nome: 'CB FULANO', papel: 'gestor', unidadeSigla: 'DA' }],
  deixaDeHerdar: [], passaAHerdar: [{ unidadeSigla: 'DivOp', parametros: 0, feriados: 1, funcoes: 0 }], irmasNovas: ['4ª SB'],
};
const PREVIA: PreviaDaEstrutura = {
  linhas: [
    { linha: 4, sigla: 'SPW', caminhoMinimo: 'SPW / DA', acoes: ['nova'], mudancas: ['Nova, debaixo de DA'], efeito: null, avisos: [], erro: null },
    { linha: 7, sigla: 'SPZ', caminhoMinimo: 'SPZ / DivOp', acoes: ['mover'], mudancas: ['Posição: SPZ → SPZ / DivOp'], efeito: EFEITO, avisos: [], erro: null },
    { linha: 9, sigla: 'SPM', caminhoMinimo: 'SPM', acoes: ['mudar'], mudancas: ['Nome: Seção de Material → Seção de Material e Patrimônio'], efeito: null, avisos: [], erro: null },
    { linha: 12, sigla: 'SPX', caminhoMinimo: 'SPX', acoes: ['extinguir'], mudancas: ['Extinta no dia 31/12/2027'], efeito: null, avisos: [], erro: null },
    { linha: 2, sigla: '2º GB', caminhoMinimo: '2º GB', acoes: [], mudancas: [], efeito: null, avisos: [], erro: null },
    { linha: 3, sigla: 'DA', caminhoMinimo: 'DA', acoes: [], mudancas: [], efeito: null, avisos: [], erro: null },
  ],
  resumo: { novas: 1, iguais: 2, mudadas: 1, movidas: 1, extintas: 1, comErro: 0 },
  podeGravar: true,
};
const COM_ERRO: PreviaDaEstrutura = {
  linhas: [
    PREVIA.linhas[0]!,
    { linha: 5, sigla: 'TIP1', caminhoMinimo: 'TIP1 / DA', acoes: [], mudancas: [], efeito: null, avisos: [], erro: 'O tipo "Tipo inventado" não existe. Use um destes: Grupamento, Divisão, Seção.' },
    { linha: 6, sigla: 'DA', caminhoMinimo: 'DA', acoes: ['extinguir'], mudancas: ['Extinta no dia 31/12/2027'], efeito: null, avisos: ['Antes de extinguir, mova 1 unidades e 0 militares lotados.'], erro: 'Antes de extinguir, mova 1 unidades e 0 militares lotados.' },
  ],
  resumo: { novas: 1, iguais: 0, mudadas: 0, movidas: 0, extintas: 0, comErro: 2 },
  podeGravar: false,
};

const PREVIA_ROTA = 'POST /api/estrutura/planilha/previa';
const CARGA_ROTA = 'POST /api/estrutura/planilha';
const arquivo = () => new File([new Uint8Array(8)], 'estrutura.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
function montar(extra: Parameters<typeof simularApi>[0] = {}, arvore: NoDaArvore = ARVORE) {
  return simularApi({ '/api/eu': { status: 200, corpo: GESTOR }, 'GET /api/estrutura': { status: 200, corpo: arvore }, 'GET /api/tipos-de-unidade': { status: 200, corpo: [] }, ...extra });
}
const entrar = async () => {
  abrir('/estrutura');
  await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
};
const escolher = async (a: File = arquivo()) => {
  await userEvent.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, a);
};
const janela = () => screen.findByRole('dialog', { name: 'Prévia da planilha' });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('carregar a planilha da Estrutura (6.124)', () => {
  it('"Carregar planilha" só aparece para quem edita a árvore', async () => {
    montar({}, { ...ARVORE, podeEditar: false });
    await entrar();
    expect(screen.queryByRole('button', { name: 'Carregar planilha' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Baixar planilha' })).toBeInTheDocument();
  });

  it('escolher o arquivo pede a prévia (sem gravar) e a mostra numa janela, com o resumo e só as linhas que mudam algo', async () => {
    const f = montar({ [PREVIA_ROTA]: { status: 200, corpo: PREVIA } });
    await entrar();
    await userEvent.click(screen.getByRole('button', { name: 'Carregar planilha' }));
    await escolher();
    const j = within(await janela());
    expect(chamadasA(f, PREVIA_ROTA)).toBe(1);
    expect(chamadasA(f, CARGA_ROTA)).toBe(0);
    // o resumo, em palavras
    expect(j.getByText('1 nova')).toBeInTheDocument();
    expect(j.getByText('1 muda de posição')).toBeInTheDocument();
    expect(j.getByText('1 muda')).toBeInTheDocument();
    expect(j.getByText('1 extinta')).toBeInTheDocument();
    expect(j.getByText('2 unidades sem mudança')).toBeInTheDocument();
    // só as quatro linhas que fazem algo, na ordem da planilha, cada uma com a linha e a ação
    const itens = [...j.getByRole('list', { name: 'Linhas da planilha' }).children] as HTMLElement[];
    expect(itens.map((i) => i.getAttribute('data-sigla'))).toEqual(['SPW', 'SPZ', 'SPM', 'SPX']);
    expect(within(itens[0]!).getByText('Nova')).toBeInTheDocument();
    expect(within(itens[0]!).getByText('Linha 4')).toBeInTheDocument();
    expect(within(itens[0]!).getByText('Nova, debaixo de DA')).toBeInTheDocument();
    expect(within(itens[1]!).getByText('Muda de posição')).toBeInTheDocument();
    expect(within(itens[1]!).getByText('Posição: SPZ → SPZ / DivOp')).toBeInTheDocument();
    expect(within(itens[2]!).getByText('Muda')).toBeInTheDocument();
    expect(within(itens[3]!).getByText('Extingue')).toBeInTheDocument();
    // a coluna do arquivo é "caminho mínimo", e a tela fala em posição
    expect(j.queryByText(/caminho mínimo/i)).toBeNull();
  });

  it('a linha que muda de posição mostra o efeito da tela (quem passa a alcançar, a herança e as irmãs), recolhido até pedirem', async () => {
    montar({ [PREVIA_ROTA]: { status: 200, corpo: PREVIA } });
    await entrar();
    await escolher();
    const j = within(await janela());
    const mover = j.getByRole('listitem', { name: /SPZ/ });
    const resumo = within(mover).getByText('O que muda ao mover SPZ');
    expect(resumo.closest('details')).not.toHaveAttribute('open');
    await userEvent.click(resumo);
    expect(resumo.closest('details')).toHaveAttribute('open');
    expect(within(mover).getByText('SD LATERAL, Gestor em DivOp')).toBeInTheDocument();
    expect(within(mover).getByText('CB FULANO, Gestor em DA')).toBeInTheDocument();
    expect(within(mover).getByText('4ª SB')).toBeInTheDocument();
    // as outras linhas não têm esse bloco
    expect(j.getAllByText(/^O que muda ao mover/)).toHaveLength(1);
  });

  it('sem erro, "Gravar planilha" grava, fecha a janela, diz quantas unidades mudaram e busca a árvore de novo', async () => {
    const f = montar({ [PREVIA_ROTA]: { status: 200, corpo: PREVIA }, [CARGA_ROTA]: { status: 200, corpo: { ...PREVIA, gravadas: 4 } } });
    await entrar();
    await escolher();
    const j = within(await janela());
    const antes = chamadasA(f, 'GET /api/estrutura');
    await userEvent.click(j.getByRole('button', { name: 'Gravar planilha' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chamadasA(f, CARGA_ROTA)).toBe(1);
    expect(await screen.findByRole('status')).toHaveTextContent('Planilha carregada: 4 unidades criadas ou mudadas.');
    await waitFor(() => expect(chamadasA(f, 'GET /api/estrutura')).toBeGreaterThan(antes));
  });

  it('Review Focus 4: com erro de linha, a prévia diz a linha e o erro, e "Gravar planilha" não deixa gravar', async () => {
    const f = montar({ [PREVIA_ROTA]: { status: 200, corpo: COM_ERRO } });
    await entrar();
    await escolher();
    const j = within(await janela());
    expect(j.getByText('2 com erro')).toBeInTheDocument();
    const erros = j.getAllByRole('alert').map((a) => a.textContent);
    expect(erros).toEqual(expect.arrayContaining(['O tipo "Tipo inventado" não existe. Use um destes: Grupamento, Divisão, Seção.', 'Antes de extinguir, mova 1 unidades e 0 militares lotados.']));
    const tip = j.getByRole('listitem', { name: /TIP1/ });
    expect(within(tip).getByText('Linha 5')).toBeInTheDocument();
    expect(j.getByRole('button', { name: 'Gravar planilha' })).toBeDisabled();
    expect(j.getByText('Corrija as linhas com erro e carregue o arquivo de novo. Nada é gravado enquanto houver erro.')).toBeInTheDocument();
    await userEvent.click(j.getByRole('button', { name: 'Gravar planilha' }));
    expect(chamadasA(f, CARGA_ROTA)).toBe(0);
  });

  it('Review Focus 5: a extinção que a árvore de baixo impede aparece como erro da linha, com a frase da tela', async () => {
    montar({ [PREVIA_ROTA]: { status: 200, corpo: COM_ERRO } });
    await entrar();
    await escolher();
    const da = within(await janela()).getByRole('listitem', { name: /DA/ });
    expect(within(da).getByText('Extingue')).toBeInTheDocument();
    expect(within(da).getByRole('alert')).toHaveTextContent('Antes de extinguir, mova 1 unidades e 0 militares lotados.');
  });

  it('o erro do arquivo (sem a aba ou a coluna) aparece na tela, sem abrir a prévia', async () => {
    montar({ [PREVIA_ROTA]: { status: 400, corpo: { erro: 'A planilha não tem a coluna "TIPO". Baixe a planilha ou o modelo na tela da Estrutura e não mude o cabeçalho.' } } });
    await entrar();
    await escolher();
    expect(await screen.findByRole('alert')).toHaveTextContent('A planilha não tem a coluna "TIPO"');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('cancelar fecha a janela e não grava nada', async () => {
    const f = montar({ [PREVIA_ROTA]: { status: 200, corpo: PREVIA } });
    await entrar();
    await escolher();
    await userEvent.click(within(await janela()).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chamadasA(f, CARGA_ROTA)).toBe(0);
  });

  it('a gravação que o servidor recusa (outra pessoa mexeu na estrutura) fica na janela, com a frase, e a prévia continua à vista', async () => {
    montar({ [PREVIA_ROTA]: { status: 200, corpo: PREVIA }, [CARGA_ROTA]: { status: 409, corpo: { erro: 'A planilha tem linhas com erro. Nada foi gravado: corrija e carregue de novo.' } } });
    await entrar();
    await escolher();
    const j = within(await janela());
    await userEvent.click(j.getByRole('button', { name: 'Gravar planilha' }));
    expect(await j.findByText('A planilha tem linhas com erro. Nada foi gravado: corrija e carregue de novo.')).toBeInTheDocument();
    expect(j.getByRole('list', { name: 'Linhas da planilha' })).toBeInTheDocument();
  });

  it('a planilha sem nenhuma mudança diz isso, e o botão de gravar não é oferecido', async () => {
    const igual: PreviaDaEstrutura = { linhas: PREVIA.linhas.filter((l) => l.acoes.length === 0), resumo: { novas: 0, iguais: 2, mudadas: 0, movidas: 0, extintas: 0, comErro: 0 }, podeGravar: true };
    montar({ [PREVIA_ROTA]: { status: 200, corpo: igual } });
    await entrar();
    await escolher();
    const j = within(await janela());
    expect(j.getByText('A planilha não muda nada na estrutura.')).toBeInTheDocument();
    expect(j.queryByRole('button', { name: 'Gravar planilha' })).toBeNull();
    expect(j.queryByRole('list', { name: 'Linhas da planilha' })).toBeNull();
  });
});

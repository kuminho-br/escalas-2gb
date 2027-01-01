import type { EfeitoDeMover, NoDaArvore, TipoDeUnidadeComUso } from 'contratos';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, nosDaArvore, simularApi, cartasProntas } from './apoio';

// Entrega 6.25, Task 4: a árvore de unidades, editável. Dados fictícios.
const GB = { id: 'u-gb', sigla: '2º GB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB'], nivel: 3, tipo: 'grupamento', maeId: null };
const SB1 = EU_EXEMPLO.unidades[0]!;
const GESTOR_GB = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-gb', unidadeSigla: '2º GB' }], unidades: [GB, SB1] };
const ADMIN = { ...EU_EXEMPLO, papeis: [{ papel: 'administrador' as const, unidadeId: 'raiz', unidadeSigla: 'CBMPE' }], unidades: [{ id: 'raiz', sigla: 'CBMPE', caminho: ['CBMPE'], nivel: 0, tipo: 'corporacao', maeId: null }, GB, SB1] };

const TIPOS: TipoDeUnidadeComUso[] = [
  { id: 't-gb', codigo: 'grupamento', nome: 'Grupamento', ordem: 3, unidades: 1, apareceNaLotacao: true, mostraUnidadeDeCima: false },
  { id: 't-div', codigo: 'divisao', nome: 'Divisão', ordem: 4, unidades: 2, apareceNaLotacao: true, mostraUnidadeDeCima: false },
  { id: 't-sec', codigo: 'secao', nome: 'Seção', ordem: 5, unidades: 3, apareceNaLotacao: true, mostraUnidadeDeCima: false },
];
const tipo = (codigo: string) => { const t = TIPOS.find((x) => x.codigo === codigo)!; return { codigo: t.codigo, nome: t.nome, ordem: t.ordem }; };

type Extra = Partial<NoDaArvore> & { filhas?: NoDaArvore[] };
/** Um nó que a pessoa edita e reorganiza, sem nada ligado; `extra` muda o que for preciso. */
const no = (id: string, sigla: string, nome: string, codigoDoTipo: string, extra: Extra = {}): NoDaArvore => ({
  id, sigla, nome, tipo: tipo(codigoDoTipo), desde: '2026-01-01', ate: null, filhas: [], podeEditar: true, podeReorganizar: true,
  ligados: { unidades: 0, militaresHoje: 0, militaresNaArvore: 0, historico: [] }, ...extra,
});
const ARVORE: NoDaArvore = no('u-gb', '2º GB', '2º Grupamento de Bombeiros', 'grupamento', {
  podeReorganizar: false,
  ligados: { unidades: 4, militaresHoje: 2, militaresNaArvore: 62, historico: ['3 unidades abaixo'] },
  filhas: [
    no('u-1sb', '1ª SB', '1ª Seção de Bombeiros', 'secao', { ligados: { unidades: 0, militaresHoje: 12, militaresNaArvore: 12, historico: ['12 militares que já foram lotados'] } }),
    no('u-da', 'DA', 'Divisão Administrativa', 'divisao', { ligados: { unidades: 1, militaresHoje: 0, militaresNaArvore: 0, historico: ['1 unidade abaixo'] }, filhas: [no('u-3sb', '3ª SB', '3ª Seção de Bombeiros', 'secao')] }),
    no('u-divop', 'DivOp', 'Divisão Operacional', 'divisao'),
  ],
});
const EFEITO: EfeitoDeMover = {
  passamAAlcancar: [{ nome: 'SD LATERAL', papel: 'gestor', unidadeSigla: 'DivOp' }],
  deixamDeAlcancar: [{ nome: 'CB FULANO', papel: 'gestor', unidadeSigla: 'DA' }],
  deixaDeHerdar: [], passaAHerdar: [{ unidadeSigla: 'DivOp', parametros: 0, feriados: 1, funcoes: 0 }], irmasNovas: ['4ª SB'],
};

const ESTRUTURA = 'GET /api/estrutura';
function comEstrutura(extra: Parameters<typeof simularApi>[0] = {}, eu: typeof EU_EXEMPLO = GESTOR_GB, arvore: NoDaArvore = ARVORE) {
  return simularApi({ '/api/eu': { status: 200, corpo: eu }, [ESTRUTURA]: { status: 200, corpo: arvore }, 'GET /api/tipos-de-unidade': { status: 200, corpo: TIPOS }, ...extra });
}
const siglas = (lista: HTMLElement) => [...lista.querySelectorAll('[data-sigla]')].map((l) => l.getAttribute('data-sigla'));
const abrirMenu = async (sigla: string) => userEvent.click(await screen.findByRole('button', { name: `Ações de ${sigla}` }));

describe('a árvore de unidades (6.25)', () => {
  it('mostra a árvore com recuo: sigla, nome, o tipo numa etiqueta neutra e quantos militares estão lotados hoje', async () => {
    comEstrutura();
    abrir('/estrutura');
    const arvore = await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
    // 6.124: a árvore abre recolhida (só o 2º GB, que é a unidade do cabeçalho); a DA abre a pedido
    expect(siglas(arvore)).toEqual(['2º GB', '1ª SB', 'DA', 'DivOp']);
    await userEvent.click(screen.getByRole('button', { name: 'Abrir DA' }));
    expect(siglas(arvore)).toEqual(['2º GB', '1ª SB', 'DA', '3ª SB', 'DivOp']);
    // o recuo: a 3ª SB está numa lista dentro da DA, que está numa lista dentro do 2º GB
    expect(within(screen.getByRole('list', { name: 'Dentro de DA' })).getByText('3ª SB')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Dentro de 2º GB' })).toBeInTheDocument();
    const sb1 = arvore.querySelector('[data-sigla="1ª SB"]') as HTMLElement;
    expect(within(sb1).getByText('1ª Seção de Bombeiros')).toBeInTheDocument();
    expect(within(sb1).getByText('Seção')).toBeInTheDocument();
    expect(within(sb1).getByText('12 lotados')).toBeInTheDocument();
    // sem militares lotados, nada dito; com um só, no singular
    expect(within(arvore.querySelector('[data-sigla="DivOp"]') as HTMLElement).queryByText(/lotado/)).toBeNull();
    // a contagem soma a unidade e tudo o que há abaixo dela ("62 lotados" no 2º GB); a dica diz quantos estão nela mesma
    const contagem = within(arvore.querySelector('[data-sigla="2º GB"]')!.firstElementChild as HTMLElement).getByText('62 lotados');
    expect(contagem).toHaveAttribute('title', '2 lotados aqui');
    expect(within(sb1).getByText('12 lotados')).toHaveAttribute('title', '12 lotados aqui');
    // uma unidade com um só militar nela diz "1 lotado aqui"
    expect(within(arvore.querySelector('[data-sigla="3ª SB"]') as HTMLElement).queryByText(/lotado/)).toBeNull();
  });

  it('recolhe e abre por unidade', async () => {
    comEstrutura();
    abrir('/estrutura');
    const arvore = await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
    // abre recolhida (6.124): a DA começa fechada
    expect(siglas(arvore)).toEqual(['2º GB', '1ª SB', 'DA', 'DivOp']);
    expect(screen.getByRole('button', { name: 'Abrir DA' })).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(screen.getByRole('button', { name: 'Abrir DA' }));
    expect(siglas(arvore)).toEqual(['2º GB', '1ª SB', 'DA', '3ª SB', 'DivOp']);
    await userEvent.click(screen.getByRole('button', { name: 'Recolher DA' }));
    expect(siglas(arvore)).toEqual(['2º GB', '1ª SB', 'DA', 'DivOp']);
    // a unidade sem filhas não tem o botão
    expect(screen.queryByRole('button', { name: /(Recolher|Abrir) DivOp/ })).toBeNull();
  });

  it('em 390 px nada rola de lado: a linha quebra em vez de empurrar a página', async () => {
    comEstrutura();
    abrir('/estrutura');
    const arvore = await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
    expect(arvore.className).not.toMatch(/overflow-x/);
    const linha = (arvore.querySelector('[data-sigla="1ª SB"]') as HTMLElement).firstElementChild as HTMLElement;
    expect(linha.className).toContain('flex-wrap');
  });

  it('o menu da linha tem só o que a pessoa pode fazer: na unidade dela, nova e renomear; nas de baixo, também mover, extinguir e excluir', async () => {
    comEstrutura();
    abrir('/estrutura');
    await abrirMenu('2º GB');
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Nova unidade abaixo', 'Renomear', 'Endereço', 'Equivalência no ESE', 'Competências']);
    await userEvent.keyboard('{Escape}');
    await abrirMenu('DivOp');
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Nova unidade abaixo', 'Renomear', 'Endereço', 'Equivalência no ESE', 'Competências', 'Mover para…', 'Extinguir', 'Excluir']);
  });

  it('"Excluir" só aparece quando não há nada ligado: com histórico, só "Extinguir"', async () => {
    comEstrutura();
    abrir('/estrutura');
    for (const sigla of ['1ª SB', 'DA']) {
      await abrirMenu(sigla);
      expect(screen.getAllByRole('menuitem').map((m) => m.textContent), sigla).toEqual(['Nova unidade abaixo', 'Renomear', 'Endereço', 'Equivalência no ESE', 'Competências', 'Mover para…', 'Extinguir']);
      await userEvent.keyboard('{Escape}');
    }
  });

  it('"Extinguir" diz o que está ligado e o que falta mover', async () => {
    comEstrutura();
    abrir('/estrutura');
    await abrirMenu('DA');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Extinguir' }));
    const janela = await screen.findByRole('dialog', { name: 'Extinguir DA?' });
    expect(within(janela).getByText(/Ligado a esta unidade: 1 unidade abaixo\./)).toBeInTheDocument();
    expect(within(janela).getByText('Antes de extinguir, mova a unidade de baixo.')).toBeInTheDocument();
  });

  // 9.4 (P10): no notebook de 1366 × 768 o "Mover <sigla> para…" passava da tela; as janelas da Árvore têm altura máxima e rolam por dentro, com o título e os botões à vista
  it('as janelas das ações da Árvore têm altura máxima e rolam por dentro, com o título e os botões sempre à vista', async () => {
    comEstrutura();
    abrir('/estrutura');
    for (const [item, nome, botao] of [['Mover para…', 'Mover DA para…', 'Mover'], ['Extinguir', 'Extinguir DA?', 'Extinguir']] as const) {
      await abrirMenu('DA');
      await userEvent.click(screen.getByRole('menuitem', { name: item }));
      const janela = await screen.findByRole('dialog', { name: nome });
      expect(janela.className, nome).toContain('max-h-[90dvh]');
      expect(janela.className, nome).toContain('overflow-hidden');
      // o título fica fora do miolo que rola; o miolo traz o formulário, e os botões ficam colados no fim dele
      const miolo = janela.querySelector('[data-slot="janela-da-arvore-miolo"]');
      expect(miolo, nome).not.toBeNull();
      expect(miolo!.className, nome).toContain('overflow-y-auto');
      expect(miolo!.contains(within(janela).getByRole('heading', { name: nome }))).toBe(false);
      const rodape = within(janela).getByRole('button', { name: botao }).closest('[data-slot="dialog-footer"]')!;
      expect(miolo!.contains(rodape), nome).toBe(true);
      // os botões ficam colados no fim da área visível do miolo (a regra é do miolo, que não tem como o jsdom calcular: confere-se a classe)
      expect(miolo!.className, nome).toContain('[&_[data-slot=dialog-footer]]:sticky');
      expect(miolo!.className, nome).toContain('[&_[data-slot=dialog-footer]]:bottom-0');
      // 9.4.1: o rodapé tem folga embaixo (4 px = o contorno de foco de 2 px mais o afastamento de 2 px), para o contorno de "Cancelar" e do botão aparecer inteiro
      expect(miolo!.className, nome).toContain('[&_[data-slot=dialog-footer]]:pb-1');
      await userEvent.click(within(janela).getByRole('button', { name: 'Cancelar' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });

  it('extingue pela data do último dia, e a árvore é buscada de novo', async () => {
    const f = comEstrutura({ 'POST /api/unidades/u-divop/extinguir': { status: 200, corpo: { id: 'u-divop', ate: '2026-12-31' } } });
    abrir('/estrutura');
    await abrirMenu('DivOp');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Extinguir' }));
    const janela = await screen.findByRole('dialog', { name: 'Extinguir DivOp?' });
    const data = within(janela).getByLabelText('Último dia da unidade');
    await userEvent.clear(data);
    await userEvent.type(data, '2026-12-31');
    await userEvent.click(within(janela).getByRole('button', { name: 'Extinguir' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-divop/extinguir')).toEqual({ ate: '2026-12-31' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chamadasA(f, ESTRUTURA)).toBeGreaterThan(1);
  });

  it('o 409 de extinguir aparece na janela, que continua aberta', async () => {
    comEstrutura({ 'POST /api/unidades/u-divop/extinguir': { status: 409, corpo: { erro: 'Antes de extinguir, mova a unidade de baixo e os 2 militares lotados.' } } });
    abrir('/estrutura');
    await abrirMenu('DivOp');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Extinguir' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(within(janela).getByRole('button', { name: 'Extinguir' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Antes de extinguir, mova a unidade de baixo e os 2 militares lotados.');
  });

  it('exclui a unidade sem nada ligado, depois de confirmar', async () => {
    const f = comEstrutura({ 'DELETE /api/unidades/u-divop': { status: 204 } });
    abrir('/estrutura');
    await abrirMenu('DivOp');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Excluir' }));
    const janela = await screen.findByRole('dialog', { name: 'Excluir DivOp?' });
    expect(chamadasA(f, 'DELETE /api/unidades/u-divop')).toBe(0);
    await userEvent.click(within(janela).getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/unidades/u-divop')).toBe(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('com a lista de tipos fora do ar, "Criar unidade" apagado diz por quê: a lista não carregou (6.220)', async () => {
    comEstrutura({ 'GET /api/tipos-de-unidade': { status: 500, corpo: { erro: 'Falha.' } } });
    abrir('/estrutura');
    await abrirMenu('2º GB');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Nova unidade abaixo' }));
    const janela = await screen.findByRole('dialog', { name: 'Nova unidade abaixo de 2º GB' });
    expect(await within(janela).findByText('Não deu para carregar a lista. Recarregue a página.')).toBeInTheDocument();
    expect(within(janela).getByLabelText('Tipo')).toHaveAccessibleDescription('Não deu para carregar a lista. Recarregue a página.');
    expect(within(janela).getByRole('button', { name: 'Criar unidade' })).toBeDisabled();
  });

  it('"Nova unidade" aberta antes de a lista de tipos chegar: quando ela chega o tipo é preenchido e o "Criar unidade" acende (6.223)', async () => {
    const tipos = { status: 200, corpo: [] as TipoDeUnidadeComUso[] };
    comEstrutura({ 'GET /api/tipos-de-unidade': tipos });
    const router = abrir('/estrutura');
    await abrirMenu('2º GB');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Nova unidade abaixo' }));
    const janela = await screen.findByRole('dialog', { name: 'Nova unidade abaixo de 2º GB' });
    await userEvent.type(within(janela).getByLabelText('Sigla'), 'DEns');
    await userEvent.type(within(janela).getByLabelText('Nome'), 'Divisão de Ensino');
    expect(within(janela).getByRole('button', { name: 'Criar unidade' })).toBeDisabled();
    // a lista chega depois
    tipos.corpo = TIPOS;
    const queryClient = (router.options.context as { queryClient: import('@tanstack/react-query').QueryClient }).queryClient;
    await queryClient.invalidateQueries({ queryKey: ['tipos-de-unidade'] });
    await waitFor(() => expect(within(janela).getByRole('button', { name: 'Criar unidade' })).toBeEnabled());
    expect((within(janela).getByLabelText('Tipo') as HTMLSelectElement).value).not.toBe('');
    // o que a pessoa já tinha digitado continua lá
    expect(within(janela).getByLabelText('Sigla')).toHaveValue('DEns');
  });

  it('a escolha do tipo vale quando a lista recarrega com ele; se o tipo saiu da lista, volta ao padrão (6.223)', async () => {
    const tipos = { status: 200, corpo: TIPOS };
    comEstrutura({ 'GET /api/tipos-de-unidade': tipos });
    const router = abrir('/estrutura');
    await abrirMenu('2º GB');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Nova unidade abaixo' }));
    const janela = await screen.findByRole('dialog', { name: 'Nova unidade abaixo de 2º GB' });
    const seletor = within(janela).getByLabelText('Tipo') as HTMLSelectElement;
    const codigos = [...seletor.options].map((o) => o.value);
    const outro = codigos.find((c) => c !== seletor.value)!;
    await userEvent.selectOptions(seletor, outro);
    const queryClient = (router.options.context as { queryClient: import('@tanstack/react-query').QueryClient }).queryClient;
    await queryClient.invalidateQueries({ queryKey: ['tipos-de-unidade'] });
    expect((within(janela).getByLabelText('Tipo') as HTMLSelectElement).value).toBe(outro);
    // o tipo escolhido sai da lista: o select volta a um tipo que existe
    tipos.corpo = TIPOS.filter((t) => t.codigo !== outro);
    await queryClient.invalidateQueries({ queryKey: ['tipos-de-unidade'] });
    await waitFor(() => expect((within(janela).getByLabelText('Tipo') as HTMLSelectElement).value).not.toBe(outro));
    expect((within(janela).getByLabelText('Tipo') as HTMLSelectElement).value).not.toBe('');
  });

  it('cria uma unidade abaixo de outra: sigla, nome, tipo e o mês em que passa a valer', async () => {
    const f = comEstrutura({ 'POST /api/unidades': { status: 201, corpo: no('u-nova', 'DEns', 'Divisão de Ensino', 'divisao') } });
    abrir('/estrutura');
    await abrirMenu('2º GB');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Nova unidade abaixo' }));
    const janela = await screen.findByRole('dialog', { name: 'Nova unidade abaixo de 2º GB' });
    await userEvent.type(within(janela).getByLabelText('Sigla'), 'DEns');
    await userEvent.type(within(janela).getByLabelText('Nome'), 'Divisão de Ensino');
    await userEvent.selectOptions(within(janela).getByLabelText('Tipo'), 'divisao');
    const mes = within(janela).getByLabelText('Vale a partir de');
    await userEvent.clear(mes);
    await userEvent.type(mes, '2026-12');
    await userEvent.click(within(janela).getByRole('button', { name: 'Criar unidade' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades')).toEqual({ maeId: 'u-gb', tipo: 'divisao', sigla: 'DEns', nome: 'Divisão de Ensino', desde: '2026-12-01' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(chamadasA(f, ESTRUTURA)).toBeGreaterThan(1);
  });

  it('a sigla repetida entre irmãs aparece no campo da janela', async () => {
    const aviso = 'Já existe 1ª SB abaixo de 2º GB.';
    comEstrutura({ 'POST /api/unidades': { status: 409, corpo: { erro: aviso, campos: { sigla: aviso } } } });
    abrir('/estrutura');
    await abrirMenu('2º GB');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Nova unidade abaixo' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.type(within(janela).getByLabelText('Sigla'), '1ª SB');
    await userEvent.type(within(janela).getByLabelText('Nome'), 'Repetida');
    await userEvent.click(within(janela).getByRole('button', { name: 'Criar unidade' }));
    await waitFor(() => expect(within(janela).getByLabelText('Sigla')).toHaveAccessibleDescription(aviso));
  });

  it('renomeia sigla, nome e tipo, mandando só o que mudou', async () => {
    const f = comEstrutura({ 'PATCH /api/unidades/u-da': { status: 200, corpo: no('u-da', 'DAdm', 'Divisão Administrativa', 'divisao') } });
    abrir('/estrutura');
    await abrirMenu('DA');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Renomear' }));
    const janela = await screen.findByRole('dialog', { name: 'Renomear DA' });
    expect(within(janela).getByRole('button', { name: 'Salvar' })).toBeDisabled();
    const sigla = within(janela).getByLabelText('Sigla');
    await userEvent.clear(sigla);
    await userEvent.type(sigla, 'DAdm');
    await userEvent.selectOptions(within(janela).getByLabelText('Tipo'), 'secao');
    await userEvent.click(within(janela).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/unidades/u-da')).toEqual({ sigla: 'DAdm', tipo: 'secao' }));
  });
});

/** Os destinos que se pode escolher em "Mover para…": os nós da árvore que não são só passagem, com todos os níveis abertos. */
async function destinos(janela: HTMLElement) {
  const abrirTudo = within(janela).queryByRole('button', { name: 'Abrir tudo' });
  if (abrirTudo) await userEvent.click(abrirTudo);
  localStorage.removeItem('arvore:aberta-toda');
  return within(janela).getAllByRole('treeitem').filter((i) => !i.getAttribute('aria-disabled')).map((i) => i.getAttribute('data-no'));
}

describe('mover para… (6.25)', () => {
  it('6.98.5: o efeito diz também os serviços, as guarnições e as escalas que passam a valer e que deixam de valer', async () => {
    const efeitoComCadastros: EfeitoDeMover = {
      ...EFEITO,
      passaAHerdar: [{ unidadeSigla: 'DivOp', parametros: 0, feriados: 1, funcoes: 0, servicos: 2, guarnicoes: 3, escalas: 4 }],
      deixaDeHerdar: [{ unidadeSigla: 'DA', parametros: 0, feriados: 0, funcoes: 0, escalas: 1 }],
    };
    comEstrutura({ 'GET /api/unidades/u-da/efeito-de-mover': { status: 200, corpo: efeitoComCadastros } });
    abrir('/estrutura');
    await abrirMenu('DA');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Mover para…' }));
    const janela = await screen.findByRole('dialog', { name: 'Mover DA para…' });
    await destinos(janela);
    await userEvent.click(within(janela).getByRole('treeitem', { name: /^DivOp/ }));
    const efeito = await within(janela).findByLabelText('O que muda');
    expect(within(efeito).getByText('DivOp: 1 feriado, 2 serviços, 3 guarnições, 4 escalas')).toBeInTheDocument();
    expect(within(efeito).getByText('DA: 1 escala')).toBeInTheDocument();
  });

  it('abre a árvore de destino só com as unidades permitidas (sem a própria unidade e as de baixo) e mostra o efeito antes de salvar', async () => {
    const f = comEstrutura({ 'GET /api/unidades/u-da/efeito-de-mover': { status: 200, corpo: EFEITO }, 'PATCH /api/unidades/u-da': { status: 200, corpo: ARVORE } });
    abrir('/estrutura');
    await abrirMenu('DA');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Mover para…' }));
    const janela = await screen.findByRole('dialog', { name: 'Mover DA para…' });
    // 6.45: o destino se escolhe pela árvore, e não numa lista com recuo; a DA e a 3ª SB (dentro dela) não são destino
    expect(within(janela).queryAllByRole('radio')).toEqual([]);
    expect(await destinos(janela)).toEqual(['u-gb', 'u-1sb', 'u-divop']);
    // sem escolher, não há o que confirmar
    expect(within(janela).getByRole('button', { name: 'Mover' })).toBeDisabled();
    await userEvent.click(within(janela).getByRole('treeitem', { name: /^DivOp/ }));
    const efeito = await within(janela).findByLabelText('O que muda');
    expect(within(efeito).getByText('Passam a alcançar a unidade')).toBeInTheDocument();
    expect(within(efeito).getByText('SD LATERAL, Gestor em DivOp')).toBeInTheDocument();
    expect(within(efeito).getByText('Deixam de alcançar a unidade')).toBeInTheDocument();
    expect(within(efeito).getByText('CB FULANO, Gestor em DA')).toBeInTheDocument();
    expect(within(efeito).getByText('DivOp: 1 feriado')).toBeInTheDocument();
    expect(within(efeito).getByText('4ª SB')).toBeInTheDocument();
    // só o "Mover" grava
    expect(chamadasA(f, 'PATCH /api/unidades/u-da')).toBe(0);
    await userEvent.click(within(janela).getByRole('button', { name: 'Mover' }));
    await waitFor(() => expect(corpoEnviado(f, 'PATCH /api/unidades/u-da')).toEqual({ maeId: 'u-divop' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // o que a unidade herda mudou: tudo o que já foi carregado é buscado de novo
    expect(chamadasA(f, ESTRUTURA)).toBeGreaterThan(1);
  });

  it('só oferece de destino as unidades que a pessoa edita', async () => {
    const parcial = no('u-gb', '2º GB', '2º Grupamento de Bombeiros', 'grupamento', {
      podeReorganizar: false,
      filhas: [no('u-1sb', '1ª SB', '1ª Seção', 'secao'), no('u-fora', 'FORA', 'Fora da árvore dele', 'secao', { podeEditar: false }), no('u-da', 'DA', 'Divisão', 'divisao')],
    });
    comEstrutura({}, GESTOR_GB, parcial);
    abrir('/estrutura');
    await abrirMenu('DA');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Mover para…' }));
    const janela = await screen.findByRole('dialog');
    expect(await destinos(janela)).toEqual(['u-gb', 'u-1sb']);
    // a que ele não edita não é destino nem aparece (não está no caminho de nenhuma que ele edita)
    expect(within(janela).queryByRole('treeitem', { name: /FORA/ })).toBeNull();
  });

  it('o erro ao mover aparece na janela, que continua aberta', async () => {
    comEstrutura({ 'GET /api/unidades/u-da/efeito-de-mover': { status: 200, corpo: EFEITO }, 'PATCH /api/unidades/u-da': { status: 400, corpo: { erro: 'Uma unidade não pode ficar abaixo de si mesma.' } } });
    abrir('/estrutura');
    await abrirMenu('DA');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Mover para…' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(within(janela).getByRole('treeitem', { name: /^DivOp/ }));
    await within(janela).findByLabelText('O que muda');
    await userEvent.click(within(janela).getByRole('button', { name: 'Mover' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent('Uma unidade não pode ficar abaixo de si mesma.');
  });
});

describe('mover para onde o nome se repete (6.306.2)', () => {
  it('a recusa mostra a frase e, com vários nomes, a lista de quem repete: o nome, o cadastro e as duas unidades; a janela continua aberta', async () => {
    const erro = 'Não dá para mover: 2 nomes já existem na nova linha da árvore. Troque os nomes antes de mover.';
    const nomesRepetidos = [
      { cadastro: 'servico', nome: 'PE Seguro', unidadeDeBaixo: 'DA', unidadeDeCima: 'DivOp' },
      { cadastro: 'equipe', nome: 'Plantão', unidadeDeBaixo: '3ª SB', unidadeDeCima: '2º GB' },
      // 9.1.1: o cadastro do modelo de guarnição vem da API com o nome da tabela, `modelo_guarnicao`
      { cadastro: 'modelo_guarnicao', nome: 'ABT', unidadeDeBaixo: '2ª SB', unidadeDeCima: '2º GB' },
    ];
    comEstrutura({ 'GET /api/unidades/u-da/efeito-de-mover': { status: 200, corpo: EFEITO }, 'PATCH /api/unidades/u-da': { status: 409, corpo: { erro, campos: { maeId: erro }, nomesRepetidos } } });
    abrir('/estrutura');
    await abrirMenu('DA');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Mover para…' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(within(janela).getByRole('treeitem', { name: /^DivOp/ }));
    await within(janela).findByLabelText('O que muda');
    await userEvent.click(within(janela).getByRole('button', { name: 'Mover' }));
    expect(await within(janela).findByText(erro)).toBeInTheDocument();
    const lista = within(janela).getByRole('list', { name: 'Nomes que se repetem' });
    expect(within(lista).getAllByRole('listitem').map((l) => l.textContent)).toEqual([
      'PE Seguro (serviço): DA e DivOp',
      'Plantão (equipe): 3ª SB e 2º GB',
      'ABT (guarnição): 2ª SB e 2º GB',
    ]);
  });
});

describe('trocar o destino depois da recusa por nome repetido (6.311)', () => {
  it('trocarODestinoLimpaOErro: ao escolher outra unidade de cima, a frase da recusa e a lista dos nomes repetidos saem da janela', async () => {
    const erro = 'Não dá para mover: 2 nomes já existem na nova linha da árvore. Troque os nomes antes de mover.';
    const nomesRepetidos = [
      { cadastro: 'servico', nome: 'PE Seguro', unidadeDeBaixo: 'DA', unidadeDeCima: 'DivOp' },
      { cadastro: 'equipe', nome: 'Plantão', unidadeDeBaixo: '3ª SB', unidadeDeCima: '2º GB' },
    ];
    comEstrutura({ 'GET /api/unidades/u-da/efeito-de-mover': { status: 200, corpo: EFEITO }, 'PATCH /api/unidades/u-da': { status: 409, corpo: { erro, campos: { maeId: erro }, nomesRepetidos } } });
    abrir('/estrutura');
    await abrirMenu('DA');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Mover para…' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(within(janela).getByRole('treeitem', { name: /^DivOp/ }));
    await within(janela).findByLabelText('O que muda');
    await userEvent.click(within(janela).getByRole('button', { name: 'Mover' }));
    expect(await within(janela).findByText(erro)).toBeInTheDocument();
    expect(within(janela).getByRole('list', { name: 'Nomes que se repetem' })).toBeInTheDocument();
    // outra unidade de cima: o motivo da recusa era do destino antigo e some
    await userEvent.click(within(janela).getByRole('treeitem', { name: /^1ª SB/ }));
    await waitFor(() => expect(within(janela).queryByText(erro)).toBeNull());
    expect(within(janela).queryByRole('list', { name: 'Nomes que se repetem' })).toBeNull();
    expect(within(janela).queryByRole('alert')).toBeNull();
  });
});

describe('erros que a API aponta num campo sem campo na janela (revisão final)', () => {
  it('mover para onde já existe a sigla mostra o aviso na janela, que continua aberta', async () => {
    const aviso = 'Já existe DA abaixo de DivOp.';
    comEstrutura({ 'GET /api/unidades/u-da/efeito-de-mover': { status: 200, corpo: EFEITO }, 'PATCH /api/unidades/u-da': { status: 409, corpo: { erro: aviso, campos: { sigla: aviso } } } });
    abrir('/estrutura');
    await abrirMenu('DA');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Mover para…' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(within(janela).getByRole('treeitem', { name: /^DivOp/ }));
    await within(janela).findByLabelText('O que muda');
    await userEvent.click(within(janela).getByRole('button', { name: 'Mover' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent(aviso);
  });

  it('extinguir com o último dia antes do início mostra o aviso na janela', async () => {
    const aviso = 'A unidade não pode terminar antes de começar.';
    comEstrutura({ 'POST /api/unidades/u-divop/extinguir': { status: 400, corpo: { erro: aviso, campos: { ate: aviso } } } });
    abrir('/estrutura');
    await abrirMenu('DivOp');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Extinguir' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(within(janela).getByRole('button', { name: 'Extinguir' }));
    expect(await within(janela).findByRole('alert')).toHaveTextContent(aviso);
  });
});

describe('quem vê o módulo Estrutura (6.26)', () => {
  it('o militar comum não vê o cartão; o auxiliar, o gestor e o administrador veem, e o cartão leva a /estrutura', async () => {
    for (const [eu, aparece] of [[{ ...EU_EXEMPLO, papeis: [] }, false], [EU_EXEMPLO, true], [GESTOR_GB, true], [ADMIN, true]] as const) {
      comEstrutura({}, eu as typeof EU_EXEMPLO);
      abrir('/');
      await screen.findByRole('heading', { level: 1 });
      await cartasProntas();
      const cartao = screen.queryByRole('link', { name: /^Árvore hierárquica/ });
      expect(cartao !== null, JSON.stringify(eu.papeis)).toBe(aparece);
      if (cartao) expect(cartao).toHaveAttribute('href', '/estrutura');
      cleanup();
    }
  });

  it('o endereço antigo da aba (/configuracoes?aba=estrutura) leva ao módulo', async () => {
    comEstrutura();
    const router = abrir('/estrutura');
    await waitFor(() => expect(router.state.location.pathname).toBe('/estrutura'));
    await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
  });

  it('o módulo não tem trilho, e o trilho de escalas não tem mais o item "Estrutura"', async () => {
    comEstrutura();
    abrir('/estrutura');
    await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
    expect(screen.queryByRole('navigation', { name: 'Navegação principal' })).toBeNull();
    cleanup();
    comEstrutura();
    abrir('/grade');
    const trilho = await screen.findByRole('navigation', { name: 'Navegação principal' });
    expect(within(trilho).queryByText('Estrutura')).toBeNull();
  });

  it('só o administrador tem o menu com "Tipos de unidade"; os outros veem a árvore direto, sem menu', async () => {
    comEstrutura({}, GESTOR_GB);
    abrir('/estrutura');
    await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    cleanup();
    comEstrutura({}, ADMIN);
    abrir('/estrutura');
    await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Árvore de unidades', 'Tipos de unidade']);
  });
});

describe('o auxiliar na Estrutura (6.25)', () => {
  it('o auxiliar vê a árvore e, no menu, só as Competências (para ler)', async () => {
    comEstrutura({}, EU_EXEMPLO, no('u-1sb', '1ª SB', '1ª Seção', 'secao', { podeEditar: false, podeReorganizar: false }));
    abrir('/estrutura');
    await screen.findByRole('list', { name: 'Estrutura de 1ª SB' });
    await userEvent.click(screen.getByRole('button', { name: 'Ações de 1ª SB' }));
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Competências']);
    expect(screen.getByText(/Você só consulta/)).toBeInTheDocument();
  });

  it('quem tem nível em duas árvores separadas escolhe de qual quer ver', async () => {
    const dois = { ...GESTOR_GB, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-gb', unidadeSigla: '2º GB' }, { papel: 'gestor' as const, unidadeId: 'u-gb9', unidadeSigla: '9º GB' }], unidades: [GB, { id: 'u-gb9', sigla: '9º GB', caminho: ['CBMPE', 'DGO', 'DInter/9', '9º GB'], nivel: 3, tipo: 'grupamento', maeId: null }] };
    const f = comEstrutura({}, dois);
    abrir('/estrutura');
    const seletor = await screen.findByLabelText('Árvore de');
    // 6.45: as árvores que a pessoa pode ver também se escolhem pela árvore, e não numa lista plana
    expect(seletor.tagName).not.toBe('SELECT');
    await userEvent.click(seletor);
    await screen.findByRole('tree', { name: 'Árvore de' });
    expect(nosDaArvore()).toEqual(['2º GB', '9º GB']);
    await userEvent.click(screen.getByRole('treeitem', { name: '9º GB' }));
    await waitFor(() => expect(f.mock.calls.map(([e]) => String(e)).filter((e) => e.includes('estrutura'))).toContain('/api/estrutura?raiz=u-gb9'));
  });
});

describe('o endereço da unidade (6.87)', () => {
  const ROTA = 'GET /api/unidades/u-1sb/endereco';
  const CARUARU = { cep: '55000000', logradouro: 'Avenida Exemplo', numero: '100', complemento: null, bairro: 'Centro', cidade: 'Caruaru', uf: 'PE' };
  const abrirEndereco = async () => {
    await abrirMenu('1ª SB');
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Endereço' }));
    return within(await screen.findByRole('dialog', { name: 'Endereço da 1ª SB' }));
  };

  it('a tela mostra "Usando o endereço da unidade de cima (2º GB)." quando a unidade não tem o próprio, com "Cadastrar o próprio"', async () => {
    comEstrutura({ [ROTA]: { status: 200, corpo: { proprio: null, emVigor: CARUARU, daUnidade: { id: 'u-gb', sigla: '2º GB' } } } });
    abrir('/estrutura');
    const janela = await abrirEndereco();
    expect(await janela.findByText('Usando o endereço da unidade de cima (2º GB).')).toBeInTheDocument();
    expect(janela.getByText(/Caruaru/)).toBeInTheDocument();
    expect(janela.getByRole('button', { name: 'Cadastrar o próprio' })).toBeInTheDocument();
    expect(janela.queryByLabelText('CEP')).toBeNull();
  });

  it('sem nenhum endereço na cadeia, diz que o documento sai sem a cidade', async () => {
    comEstrutura({ [ROTA]: { status: 200, corpo: { proprio: null, emVigor: null, daUnidade: null } } });
    abrir('/estrutura');
    const janela = await abrirEndereco();
    expect(await janela.findByText('Nenhum endereço cadastrado. O documento da permuta sai sem a cidade.')).toBeInTheDocument();
  });

  it('cadastrar o próprio: os sete campos, a máscara do CEP, a UF em lista; grava o endereço todo', async () => {
    const f = comEstrutura({
      [ROTA]: { status: 200, corpo: { proprio: null, emVigor: null, daUnidade: null } },
      'PUT /api/unidades/u-1sb/endereco': { status: 200, corpo: { proprio: CARUARU, emVigor: CARUARU, daUnidade: { id: 'u-1sb', sigla: '1ª SB' } } },
    });
    abrir('/estrutura');
    const janela = await abrirEndereco();
    await userEvent.click(await janela.findByRole('button', { name: 'Cadastrar o próprio' }));
    await userEvent.type(janela.getByLabelText('CEP'), '55000000');
    expect(janela.getByLabelText('CEP')).toHaveValue('55000-000');
    await userEvent.type(janela.getByLabelText('Logradouro'), 'Avenida Exemplo');
    await userEvent.type(janela.getByLabelText('Número'), '100');
    await userEvent.type(janela.getByLabelText('Bairro'), 'Centro');
    await userEvent.type(janela.getByLabelText('Cidade'), 'Caruaru');
    await userEvent.selectOptions(janela.getByLabelText('UF'), 'PE');
    await userEvent.click(janela.getByRole('button', { name: 'Salvar endereço' }));
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/unidades/u-1sb/endereco')).toEqual({ cep: '55000000', logradouro: 'Avenida Exemplo', numero: '100', complemento: null, bairro: 'Centro', cidade: 'Caruaru', uf: 'PE', latitude: null, longitude: null }));
  });

  it('a posição no mapa (6.102.7): a latitude e a longitude com vírgula vão com ponto, e a dica do Google Maps aparece', async () => {
    const f = comEstrutura({
      [ROTA]: { status: 200, corpo: { proprio: CARUARU, emVigor: CARUARU, daUnidade: { id: 'u-1sb', sigla: '1ª SB' }, posicao: null } },
      'PUT /api/unidades/u-1sb/endereco': { status: 200, corpo: { proprio: CARUARU, emVigor: CARUARU, daUnidade: { id: 'u-1sb', sigla: '1ª SB' }, posicao: { latitude: -8.283271, longitude: -35.975614 } } },
    });
    abrir('/estrutura');
    const janela = await abrirEndereco();
    expect(await janela.findByText('No Google Maps, toque e segure no ponto: os dois números aparecem em cima.')).toBeInTheDocument();
    await userEvent.type(janela.getByLabelText('Latitude'), '-8,283271');
    await userEvent.type(janela.getByLabelText('Longitude'), ' -35,975614 ');
    await userEvent.click(janela.getByRole('button', { name: 'Salvar endereço' }));
    await waitFor(() => expect(corpoEnviado(f, 'PUT /api/unidades/u-1sb/endereco')).toMatchObject({ cidade: 'Caruaru', latitude: -8.283271, longitude: -35.975614 }));
  });

  it('a posição que já está gravada vem nos campos; só uma das duas não vai e mostra a frase', async () => {
    const f = comEstrutura({
      [ROTA]: { status: 200, corpo: { proprio: CARUARU, emVigor: CARUARU, daUnidade: { id: 'u-1sb', sigla: '1ª SB' }, posicao: { latitude: -8.28, longitude: -35.97 } } },
    });
    abrir('/estrutura');
    const janela = await abrirEndereco();
    expect(await janela.findByLabelText('Latitude')).toHaveValue('-8.28');
    expect(janela.getByLabelText('Longitude')).toHaveValue('-35.97');
    await userEvent.clear(janela.getByLabelText('Longitude'));
    await userEvent.click(janela.getByRole('button', { name: 'Salvar endereço' }));
    expect(await janela.findByText('Preencha a latitude e a longitude, ou nenhuma das duas.')).toBeInTheDocument();
    expect(chamadasA(f, 'PUT /api/unidades/u-1sb/endereco')).toBe(0);
  });

  it('com endereço próprio, "Voltar a usar o da unidade de cima" tira o próprio', async () => {
    const f = comEstrutura({
      [ROTA]: { status: 200, corpo: { proprio: CARUARU, emVigor: CARUARU, daUnidade: { id: 'u-1sb', sigla: '1ª SB' } } },
      'DELETE /api/unidades/u-1sb/endereco': { status: 200, corpo: { proprio: null, emVigor: null, daUnidade: null } },
    });
    abrir('/estrutura');
    const janela = await abrirEndereco();
    expect(await janela.findByLabelText('Cidade')).toHaveValue('Caruaru');
    await userEvent.click(janela.getByRole('button', { name: 'Voltar a usar o da unidade de cima' }));
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/unidades/u-1sb/endereco')).toBe(1));
  });

  it('o menu só traz "Endereço" para quem pode editar a unidade', async () => {
    comEstrutura({}, GESTOR_GB, { ...ARVORE, filhas: [{ ...ARVORE.filhas[0]!, podeEditar: false, podeReorganizar: true }, ...ARVORE.filhas.slice(1)] });
    abrir('/estrutura');
    await abrirMenu('1ª SB');
    expect(screen.queryByRole('menuitem', { name: 'Endereço' })).toBeNull();
  });
});

describe('a árvore abre recolhida (6.124)', () => {
  // o 2º GB com três ramos de dois níveis: o cabeçalho decide qual caminho vem aberto
  const GRANDE: NoDaArvore = no('u-gb', '2º GB', '2º Grupamento de Bombeiros', 'grupamento', {
    podeReorganizar: false,
    filhas: [
      no('u-1sb', '1ª SB', '1ª Seção de Bombeiros', 'secao', { filhas: [no('u-sub1', 'SUB1', 'Subseção 1', 'secao')] }),
      no('u-da', 'DA', 'Divisão Administrativa', 'divisao', { filhas: [no('u-3sb', '3ª SB', '3ª Seção de Bombeiros', 'secao', { filhas: [no('u-sub3', 'SUB3', 'Subseção 3', 'secao')] })] }),
      no('u-divop', 'DivOp', 'Divisão Operacional', 'divisao', { filhas: [no('u-4sb', '4ª SB', '4ª Seção de Bombeiros', 'secao')] }),
    ],
  });
  const unidade = (id: string, sigla: string, nivel: number) => ({ id, sigla, caminho: ['CBMPE', '2º GB', sigla], nivel, tipo: 'secao', maeId: null });
  const GESTOR = { ...EU_EXEMPLO, papeis: [{ papel: 'gestor' as const, unidadeId: 'u-gb', unidadeSigla: '2º GB' }], unidades: [GB, unidade('u-3sb', '3ª SB', 4), unidade('u-4sb', '4ª SB', 4)] };

  it('ao entrar, só a raiz e o caminho até a unidade do cabeçalho estão abertos (e a própria unidade do cabeçalho)', async () => {
    localStorage.setItem('unidade-de-trabalho', 'u-3sb');
    comEstrutura({}, GESTOR, GRANDE);
    abrir('/estrutura');
    const arvore = await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
    expect(siglas(arvore)).toEqual(['2º GB', '1ª SB', 'DA', '3ª SB', 'SUB3', 'DivOp']);
    for (const sigla of ['2º GB', 'DA', '3ª SB']) expect(screen.getByRole('button', { name: `Recolher ${sigla}` })).toHaveAttribute('aria-expanded', 'true');
  });

  it('as unidades irmãs do caminho continuam recolhidas, e abrem quando a pessoa pede', async () => {
    localStorage.setItem('unidade-de-trabalho', 'u-3sb');
    comEstrutura({}, GESTOR, GRANDE);
    abrir('/estrutura');
    const arvore = await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
    for (const sigla of ['1ª SB', 'DivOp']) expect(screen.getByRole('button', { name: `Abrir ${sigla}` })).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(screen.getByRole('button', { name: 'Abrir DivOp' }));
    expect(siglas(arvore)).toEqual(['2º GB', '1ª SB', 'DA', '3ª SB', 'SUB3', 'DivOp', '4ª SB']);
  });

  it('Review Focus 1: com a unidade do cabeçalho na raiz, abre só a raiz, sem erro', async () => {
    localStorage.setItem('unidade-de-trabalho', 'u-gb');
    comEstrutura({}, GESTOR, GRANDE);
    abrir('/estrutura');
    const arvore = await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
    expect(siglas(arvore)).toEqual(['2º GB', '1ª SB', 'DA', 'DivOp']);
    for (const sigla of ['1ª SB', 'DA', 'DivOp']) expect(screen.getByRole('button', { name: `Abrir ${sigla}` })).toHaveAttribute('aria-expanded', 'false');
  });

  it('a unidade do cabeçalho que não está nesta árvore: abre só a raiz, sem erro', async () => {
    localStorage.setItem('unidade-de-trabalho', 'u-4sb');
    const so = { ...GESTOR, unidades: [GB, unidade('u-4sb', '4ª SB', 4)] };
    // a árvore devolvida não tem a 4ª SB (ela é de outra árvore)
    const semAQuarta: NoDaArvore = { ...GRANDE, filhas: GRANDE.filhas.filter((f) => f.id !== 'u-divop') };
    comEstrutura({}, so, semAQuarta);
    abrir('/estrutura');
    const arvore = await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
    expect(siglas(arvore)).toEqual(['2º GB', '1ª SB', 'DA']);
  });

  it('uma árvore pequena também abre recolhida (o tamanho não decide mais)', async () => {
    localStorage.setItem('unidade-de-trabalho', 'u-gb');
    comEstrutura({}, GESTOR, ARVORE);
    abrir('/estrutura');
    const arvore = await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
    expect(siglas(arvore)).toEqual(['2º GB', '1ª SB', 'DA', 'DivOp']);
    expect(screen.getByRole('button', { name: 'Abrir DA' })).toBeInTheDocument();
  });
});

describe('a planilha da Estrutura: baixar (6.124)', () => {
  const baixados = (f: ReturnType<typeof simularApi>) => f.mock.calls.map(([e]) => (typeof e === 'string' ? e : e instanceof URL ? e.href : e.url)).filter((u) => u.includes('/api/estrutura/planilha'));
  const comDownload = () => vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:fake'), revokeObjectURL: vi.fn() }));
  afterEach(() => { vi.unstubAllGlobals(); });

  it('"Baixar planilha" pede a planilha da árvore que está na tela, e "Baixar modelo" pede o modelo', async () => {
    comDownload();
    const f = comEstrutura({ 'GET /api/estrutura/planilha': { status: 200, corpo: {} }, 'GET /api/estrutura/planilha/modelo': { status: 200, corpo: {} } });
    abrir('/estrutura');
    await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
    await userEvent.click(screen.getByRole('button', { name: 'Baixar planilha' }));
    await waitFor(() => expect(baixados(f)).toEqual(['/api/estrutura/planilha?raiz=u-gb']));
    await userEvent.click(screen.getByRole('button', { name: 'Baixar modelo' }));
    await waitFor(() => expect(baixados(f)).toEqual(['/api/estrutura/planilha?raiz=u-gb', '/api/estrutura/planilha/modelo']));
  });

  it('a recusa da API aparece na tela, no lugar dos botões', async () => {
    comDownload();
    comEstrutura({ 'GET /api/estrutura/planilha': { status: 403, corpo: { erro: 'Esta tela é dos auxiliares administrativos e gestores.' } } });
    abrir('/estrutura');
    await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
    await userEvent.click(screen.getByRole('button', { name: 'Baixar planilha' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esta tela é dos auxiliares administrativos e gestores.');
  });

  it('quem só consulta também baixa (a planilha é a árvore que a pessoa já vê)', async () => {
    comEstrutura({}, { ...GESTOR_GB }, { ...ARVORE, podeEditar: false });
    abrir('/estrutura');
    await screen.findByRole('list', { name: 'Estrutura de 2º GB' });
    expect(screen.getByRole('button', { name: 'Baixar planilha' })).toBeInTheDocument();
  });
});

import type { AchadoNoAcervo, BaralhoDeBaixo, CartaoDoQuiz, ConteudoDaPasta, MaterialNoAcervo, PastaNoAcervo, QuemCriou } from 'contratos';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { abrir, chamadasA, corpoEnviado, EU_EXEMPLO, responderConfirmacao, simularApi } from './apoio';

// 6.245.1: a tela do Acervo (Instruções › Acervo): as pastas que descem na hierarquia, o material por link e os baralhos do quiz. Dados fictícios (D7).
const quem = (pessoa: string | null, unidade: string): QuemCriou => ({ pessoa, unidade });
const pasta = (id: string, nome: string, extra: Partial<PastaNoAcervo> = {}): PastaNoAcervo => ({
  id, nome, nomeOriginal: null, adaptadoPor: null, dona: '2º GB', quemCriou: quem('1º SGT FICTÍCIO', '2º GB'), deBaixo: false, espalhadaPor: null, espalhadaAquiId: null, podeMudar: true, travada: false, travadaPor: null, travadaAqui: false, podeAdaptar: false, adaptadaAqui: false, ...extra,
});
const material = (id: string, titulo: string, extra: Partial<MaterialNoAcervo> = {}): MaterialNoAcervo => ({
  id, titulo, link: `https://exemplo.test/${id}`, descricao: null, tags: [], quemCriou: quem('SD BRAVO', '1ª SB'), deBaixo: false, espalhadoPor: null, espalhadoAquiId: null, podeMudar: true, ...extra,
});
const DOUTRINA = pasta('p1', 'Doutrina');
const SOCORROS = pasta('p2', 'Primeiros socorros', { dona: '1ª SB', quemCriou: quem('2º SGT ALFA', '1ª SB') });
const RAIZ: ConteudoDaPasta = { pasta: null, caminho: [], pastas: [DOUTRINA, pasta('p3', 'Ética', { deBaixo: true, dona: '1ª SB', podeMudar: false })], materiais: [], baralhos: [], podeMontar: true };
const DENTRO_DA_DOUTRINA: ConteudoDaPasta = {
  pasta: DOUTRINA,
  caminho: [{ id: 'p1', nome: 'Doutrina' }],
  pastas: [SOCORROS],
  materiais: [
    material('m1', 'Manual de abordagem', { tags: ['operacionalidade', 'militarismo'], descricao: 'O básico, em vídeo.' }),
    material('m2', 'Regulamento', { quemCriou: quem(null, '2º GB'), deBaixo: true, podeMudar: false }),
  ],
  baralhos: [{ id: 'b1', nome: 'Abordagem da vítima', quemCriou: quem('3º SGT CHARLIE', '1ª SB'), podeMudar: true }],
  podeMontar: true,
};
const PASTAS: Record<string, ConteudoDaPasta> = { p1: DENTRO_DA_DOUTRINA, p2: { pasta: SOCORROS, caminho: [{ id: 'p1', nome: 'Doutrina' }, { id: 'p2', nome: 'Primeiros socorros' }], pastas: [], materiais: [], baralhos: [], podeMontar: true } };
const DE_BAIXO: BaralhoDeBaixo[] = [{ id: 'b9', nome: 'Nós e amarrações', cartoes: 6, unidadeSigla: '2ª SB', pasta: 'Doutrina', mesmaPasta: true, jaCopiado: false }];
const CARTOES: CartaoDoQuiz[] = [{ id: 'c1', ordem: 1, pergunta: 'O que levar na aproximação?', tipo: 'multipla', a: 'Nada', b: 'Um flutuador', c: null, d: null, certa: 'B', tempoSegundos: 20 }];
const ACHADOS: AchadoNoAcervo[] = [{ tipo: 'material', id: 'm1', nome: 'Manual de abordagem', pastaId: 'p1', caminho: 'Doutrina', deBaixo: false }];

/** A API do acervo: a raiz ou a pasta pedida (o `simularApi` só olha o caminho, não a query). */
function api(extra: Parameters<typeof simularApi>[0] = {}, raiz: ConteudoDaPasta = RAIZ) {
  const f = simularApi({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    '/api/unidades/u-1sb/acervo/busca': { status: 200, corpo: ACHADOS },
    '/api/quiz/baralhos-de-baixo': { status: 200, corpo: DE_BAIXO },
    '/api/quiz/baralhos/b1': { status: 200, corpo: { baralho: { id: 'b1', pastaId: 'p1', nome: 'Abordagem da vítima', unidadeId: 'u-1sb', unidadeSigla: '1ª SB', cartoes: 1, copia: null, usadoEm: null }, cartoes: CARTOES } },
    ...extra,
  });
  const padrao = f.getMockImplementation()!;
  f.mockImplementation(async (entrada, init) => {
    const url = new URL(typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url, 'http://localhost');
    if (url.pathname === '/api/unidades/u-1sb/acervo' && (init?.method ?? 'GET') === 'GET') {
      const id = url.searchParams.get('pasta');
      return new Response(JSON.stringify(id ? PASTAS[id] : raiz), { status: id && !PASTAS[id] ? 404 : 200, headers: { 'Content-Type': 'application/json' } });
    }
    return padrao(entrada, init);
  });
  return f;
}
const arvore = () => screen.findByRole('navigation', { name: 'Pastas' });

beforeEach(() => sessionStorage.clear());
afterEach(() => sessionStorage.clear());

describe('o Acervo das Instruções', () => {
  it('a raiz lista as pastas e abrir uma pasta pede só ela (um pedido por pasta aberta)', async () => {
    const f = api();
    abrir('/instrucoes/acervo');
    const nav = await arvore();
    expect(within(nav).getAllByRole('link').map((l) => l.textContent)).toEqual(['Acervo', 'Doutrina', 'Éticade baixo']);
    expect(chamadasA(f, 'GET /api/unidades/u-1sb/acervo')).toBe(1);
    await userEvent.click(within(nav).getByRole('link', { name: 'Doutrina' }));
    expect(await screen.findByRole('heading', { name: 'Doutrina' })).toBeInTheDocument();
    expect(chamadasA(f, 'GET /api/unidades/u-1sb/acervo')).toBe(2);
    expect(f.mock.calls.filter(([u]) => String(u).includes('pasta=p1'))).toHaveLength(1);
  });

  it('o caminho até a pasta aberta fica na árvore e volta às pastas de cima', async () => {
    api();
    abrir('/instrucoes/acervo?pasta=p2');
    const nav = await arvore();
    expect(within(nav).getAllByRole('link').map((l) => l.textContent)).toEqual(['Acervo', 'Doutrina', 'Primeiros socorros']);
    expect(within(nav).getByRole('link', { name: 'Primeiros socorros' })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(within(nav).getByRole('link', { name: 'Doutrina' }));
    expect(await screen.findByRole('heading', { name: 'Doutrina' })).toBeInTheDocument();
    await userEvent.click(within(await arvore()).getByRole('link', { name: 'Acervo' }));
    expect(await screen.findByText('Escolha uma pasta ao lado para ver o que tem dentro.')).toBeInTheDocument();
  });

  it('quem criou aparece na pasta, no material e no baralho; o de baixo vem marcado', async () => {
    api();
    abrir('/instrucoes/acervo?pasta=p1');
    expect(await screen.findByText('Pasta de 1º SGT FICTÍCIO · 2º GB')).toBeInTheDocument();
    const materiais = within(await screen.findByRole('list', { name: 'Materiais' })).getAllByRole('listitem');
    expect(materiais[0]).toHaveTextContent('SD BRAVO · 1ª SB');
    expect(materiais[0]).toHaveTextContent('Operacionalidade');
    expect(materiais[0]).toHaveTextContent('Militarismo');
    expect(materiais[0]).toHaveTextContent('O básico, em vídeo.');
    // a conta que saiu fica só com a unidade; o de baixo vem marcado e sem os botões de mudar
    expect(materiais[1]).toHaveTextContent('2º GB');
    expect(materiais[1]).toHaveTextContent('de baixo');
    // sem editar nem apagar (o de baixo só se espalha)
    expect(within(materiais[1]!).queryByRole('button', { name: /Editar|Apagar/ })).toBeNull();
    const baralho = within(screen.getByRole('list', { name: 'Baralhos' })).getByRole('listitem');
    expect(baralho).toHaveTextContent('Baralho do quiz · 3º SGT CHARLIE · 1ª SB');
  });

  it('o material abre o link em nova aba, sem entregar a janela de origem', async () => {
    api();
    abrir('/instrucoes/acervo?pasta=p1');
    const link = await screen.findByRole('link', { name: 'Manual de abordagem' });
    expect(link).toHaveAttribute('href', 'https://exemplo.test/m1');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('quem não monta não vê "Nova pasta", "Novo material" nem "Novo baralho", nem os botões de mudar', async () => {
    api({}, RAIZ);
    PASTAS.p1 = { ...DENTRO_DA_DOUTRINA, podeMontar: false, pasta: { ...DOUTRINA, podeMudar: false }, materiais: DENTRO_DA_DOUTRINA.materiais.map((m) => ({ ...m, podeMudar: false })), baralhos: DENTRO_DA_DOUTRINA.baralhos.map((b) => ({ ...b, podeMudar: false })) };
    try {
      abrir('/instrucoes/acervo?pasta=p1');
      await screen.findByRole('heading', { name: 'Doutrina' });
      for (const nome of ['Nova pasta', 'Novo material', 'Novo baralho', 'Renomear', 'Apagar pasta', 'Ver perguntas']) expect(screen.queryByRole('button', { name: nome }), nome).toBeNull();
      expect(screen.getByRole('link', { name: 'Manual de abordagem' })).toBeInTheDocument();
    } finally {
      PASTAS.p1 = DENTRO_DA_DOUTRINA;
    }
  });

  it('dentro de uma pasta de baixo não há onde criar; o baralho de outra unidade não mostra perguntas nem planilha', async () => {
    api();
    PASTAS.p2 = { ...PASTAS.p2!, pasta: { ...SOCORROS, deBaixo: true, podeMudar: false } };
    PASTAS.p1 = { ...DENTRO_DA_DOUTRINA, baralhos: [{ id: 'b1', nome: 'Abordagem da vítima', quemCriou: quem('3º SGT CHARLIE', '2º GB'), podeMudar: false }] };
    try {
      abrir('/instrucoes/acervo?pasta=p2');
      await screen.findByRole('heading', { name: 'Primeiros socorros' });
      for (const nome of ['Nova pasta', 'Novo material', 'Novo baralho']) expect(screen.queryByRole('button', { name: nome }), nome).toBeNull();
      expect(screen.queryByRole('button', { name: 'Ver e pegar' })).toBeNull();
      cleanup();
      abrir('/instrucoes/acervo?pasta=p1');
      const baralho = within(await screen.findByRole('list', { name: 'Baralhos' })).getByRole('listitem');
      expect(within(baralho).queryByRole('button', { name: 'Ver perguntas' })).toBeNull();
      expect(within(baralho).queryByRole('button', { name: 'Carregar planilha' })).toBeNull();
    } finally {
      PASTAS.p1 = DENTRO_DA_DOUTRINA;
      PASTAS.p2 = { pasta: SOCORROS, caminho: [{ id: 'p1', nome: 'Doutrina' }, { id: 'p2', nome: 'Primeiros socorros' }], pastas: [], materiais: [], baralhos: [], podeMontar: true };
    }
  });

  it('a busca e o filtro de tag mostram os achados e levam à pasta em que estão', async () => {
    const f = api();
    abrir('/instrucoes/acervo');
    await arvore();
    await userEvent.type(screen.getByLabelText('Buscar no acervo'), 'abord');
    const achados = await screen.findByRole('list', { name: 'Achados' });
    expect(within(achados).getByRole('link')).toHaveTextContent('Manual de abordagem');
    expect(within(achados).getByRole('link')).toHaveTextContent('Material · Doutrina');
    expect(f.mock.calls.some(([u]) => String(u).includes('/acervo/busca?q=abord'))).toBe(true);
    // a árvore sai da frente enquanto se busca
    expect(screen.queryByRole('navigation', { name: 'Pastas' })).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText('Tag'), 'administrativo');
    await waitFor(() => expect(f.mock.calls.some(([u]) => String(u).includes('tag=administrativo'))).toBe(true));
    // a lista é pedida de novo com a tag: o achado que leva à pasta vem da lista nova
    await userEvent.click(within(await screen.findByRole('list', { name: 'Achados' })).getByRole('link'));
    expect(await screen.findByRole('heading', { name: 'Doutrina' })).toBeInTheDocument();
  });

  it('cria uma pasta dentro da aberta, um material por link e um baralho no quiz', async () => {
    const f = api({
      'POST /api/unidades/u-1sb/acervo/pastas': { status: 201, corpo: { id: 'p9' } },
      'POST /api/unidades/u-1sb/acervo/materiais': { status: 201, corpo: { id: 'm9' } },
      'POST /api/quiz/baralhos': { status: 201, corpo: { id: 'b9' } },
    });
    abrir('/instrucoes/acervo?pasta=p1');
    await userEvent.click(await screen.findByRole('button', { name: 'Nova pasta' }));
    let janela = await screen.findByRole('dialog');
    await userEvent.type(within(janela).getByLabelText('Nome da pasta'), 'Salvamento em altura');
    await userEvent.click(within(janela).getByRole('button', { name: 'Criar a pasta' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/acervo/pastas')).toEqual({ nome: 'Salvamento em altura', pastaPaiId: 'p1' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await userEvent.click(screen.getByRole('button', { name: 'Novo material' }));
    janela = await screen.findByRole('dialog');
    await userEvent.type(within(janela).getByLabelText('Título'), 'Vídeo de nós');
    await userEvent.type(within(janela).getByLabelText('Link'), 'https://exemplo.test/nos');
    await userEvent.click(within(janela).getByLabelText('Militarismo'));
    await userEvent.click(within(janela).getByRole('button', { name: 'Criar o material' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/acervo/materiais')).toEqual({ pastaId: 'p1', titulo: 'Vídeo de nós', link: 'https://exemplo.test/nos', descricao: null, tags: ['militarismo'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await userEvent.click(screen.getByRole('button', { name: 'Novo baralho' }));
    janela = await screen.findByRole('dialog');
    await userEvent.type(within(janela).getByLabelText('Nome do baralho'), 'Sinais de afogamento');
    await userEvent.click(within(janela).getByRole('button', { name: 'Criar o baralho' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/quiz/baralhos')).toEqual({ pastaId: 'p1', nome: 'Sinais de afogamento', unidadeId: 'u-1sb' }));
  });

  it('"Ver perguntas" mostra a certa e "Ver e pegar" copia um baralho de baixo para a pasta', async () => {
    const f = api({ 'POST /api/quiz/baralhos/b9/copiar': { status: 201, corpo: { id: 'b10' } } });
    abrir('/instrucoes/acervo?pasta=p1');
    const baralho = within(await screen.findByRole('list', { name: 'Baralhos' })).getByRole('listitem');
    await userEvent.click(within(baralho).getByRole('button', { name: 'Ver perguntas' }));
    expect(await within(baralho).findByText('Certa: B, Um flutuador. 20 s.')).toBeInTheDocument();
    expect(await screen.findByText('Baralhos das unidades de baixo: 1.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver e pegar' }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(within(janela).getByRole('button', { name: 'Pegar Nós e amarrações, da 2ª SB' }));
    await waitFor(() => expect(corpoEnviado(f, 'POST /api/quiz/baralhos/b9/copiar')).toEqual({ pastaId: 'p1', unidadeId: 'u-1sb' }));
    expect(await screen.findByText('Cópia criada em Doutrina.')).toBeInTheDocument();
  });

  // 6.245.2: adaptar o nome, travar a adaptação e espalhar
  const menu = async () => {
    await userEvent.click(await screen.findByRole('button', { name: 'Ações da pasta' }));
    return within(await screen.findByRole('menu'));
  };
  const abrirPasta = (p: PastaNoAcervo, extra: Partial<ConteudoDaPasta> = {}) => {
    cleanup();
    PASTAS.p1 = { ...DENTRO_DA_DOUTRINA, pasta: p, ...extra };
    return abrir('/instrucoes/acervo?pasta=p1');
  };
  const restaurar = () => {
    PASTAS.p1 = DENTRO_DA_DOUTRINA;
  };

  it('a pasta adaptada mostra o nome que vale e, embaixo, quem adaptou e o original', async () => {
    api();
    try {
      abrirPasta(pasta('p1', 'Normas do GB', { nomeOriginal: 'Doutrina', adaptadoPor: '2º GB' }));
      expect(await screen.findByRole('heading', { name: 'Normas do GB' })).toBeInTheDocument();
      expect(screen.getByText('Adaptada pela 2º GB · original: Doutrina')).toBeInTheDocument();
    } finally {
      restaurar();
    }
  });

  it('a travada mostra "Adaptação travada pela CBMPE" e esconde "Adaptar nome" (só destravar e travar ficam, para quem monta)', async () => {
    api();
    try {
      abrirPasta(pasta('p1', 'Doutrina', { travada: true, travadaPor: 'CBMPE', podeAdaptar: false }));
      expect(await screen.findByText('Adaptação travada pela CBMPE')).toBeInTheDocument();
      const m = await menu();
      expect(m.queryByRole('menuitem', { name: 'Adaptar nome' })).toBeNull();
      expect(m.getByRole('menuitem', { name: 'Travar adaptação' })).toBeInTheDocument();
    } finally {
      restaurar();
    }
  });

  it('a espalhada mostra "Espalhada pela 2º GB · de 1ª SB"', async () => {
    api();
    try {
      abrirPasta(pasta('p1', 'Treino', { espalhadaPor: '2º GB', dona: '1ª SB', podeMudar: false }), { podeMontar: false });
      expect(await screen.findByText('Espalhada pela 2º GB · de 1ª SB')).toBeInTheDocument();
      // quem não monta não tem o menu da pasta
      expect(screen.queryByRole('button', { name: 'Ações da pasta' })).toBeNull();
    } finally {
      restaurar();
    }
  });

  it('adaptar o nome, travar e destravar a adaptação, pelo menu da pasta', async () => {
    const f = api({
      'PUT /api/unidades/u-1sb/acervo/pastas/p1/nome': { status: 204 },
      'DELETE /api/unidades/u-1sb/acervo/pastas/p1/nome': { status: 204 },
      'POST /api/unidades/u-1sb/acervo/pastas/p1/trava': { status: 204 },
      'DELETE /api/unidades/u-1sb/acervo/pastas/p1/trava': { status: 204 },
    });
    try {
      // adaptada por cima (a 1ª SB não tem o que desfazer): sem "Voltar ao nome de cima"
      abrirPasta(pasta('p1', 'Doutrina', { podeAdaptar: true, nomeOriginal: 'Doutrina GB', adaptadoPor: '2º GB' }));
      expect((await menu()).queryByRole('menuitem', { name: 'Voltar ao nome de cima' })).toBeNull();
      await userEvent.keyboard('{Escape}');
      abrirPasta(pasta('p1', 'Doutrina', { podeAdaptar: true, nomeOriginal: 'Doutrina GB', adaptadoPor: '1ª SB', adaptadaAqui: true }));
      await userEvent.click(await (await menu()).findByRole('menuitem', { name: 'Adaptar nome' }));
      const janela = await screen.findByRole('dialog');
      const campo = within(janela).getByLabelText('Nome para a sua unidade e as de baixo');
      await userEvent.clear(campo);
      await userEvent.type(campo, 'Doutrina da 1ª SB');
      await userEvent.click(within(janela).getByRole('button', { name: 'Adaptar' }));
      await waitFor(() => expect(corpoEnviado(f, 'PUT /api/unidades/u-1sb/acervo/pastas/p1/nome')).toEqual({ nome: 'Doutrina da 1ª SB' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await userEvent.click(await (await menu()).findByRole('menuitem', { name: 'Voltar ao nome de cima' }));
      await waitFor(() => expect(chamadasA(f, 'DELETE /api/unidades/u-1sb/acervo/pastas/p1/nome')).toBe(1));
      await userEvent.click(await (await menu()).findByRole('menuitem', { name: 'Travar adaptação' }));
      await waitFor(() => expect(chamadasA(f, 'POST /api/unidades/u-1sb/acervo/pastas/p1/trava')).toBe(1));
    } finally {
      restaurar();
    }
    try {
      abrirPasta(pasta('p1', 'Doutrina', { travadaAqui: true }));
      await userEvent.click(await (await menu()).findByRole('menuitem', { name: 'Destravar adaptação' }));
      await waitFor(() => expect(chamadasA(f, 'DELETE /api/unidades/u-1sb/acervo/pastas/p1/trava')).toBe(1));
    } finally {
      restaurar();
    }
  });

  it('quem monta vê o de baixo e "Espalhar" (pasta e material); deixar de espalhar tira o registro; quem não monta não vê o botão', async () => {
    const f = api({
      'POST /api/unidades/u-1sb/acervo/espalhar': { status: 201, corpo: { id: 'e1' } },
      'DELETE /api/acervo/espalhados/e1': { status: 204 },
    });
    try {
      abrirPasta(pasta('p1', 'Treino da 1ª SB', { deBaixo: true, dona: '1ª SB', podeMudar: false }), { materiais: [material('m7', 'Aula de baixo', { deBaixo: true, podeMudar: false })] });
      await userEvent.click(await (await menu()).findByRole('menuitem', { name: 'Espalhar' }));
      await waitFor(() => expect(corpoEnviado(f, 'POST /api/unidades/u-1sb/acervo/espalhar')).toEqual({ pastaId: 'p1' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Espalhar Aula de baixo' }));
      await waitFor(() => expect(f.mock.calls.filter(([u, i]) => String(u).endsWith('/acervo/espalhar') && (i as RequestInit | undefined)?.body === JSON.stringify({ materialId: 'm7' }))).toHaveLength(1));
    } finally {
      restaurar();
    }
    try {
      abrirPasta(pasta('p1', 'Treino', { deBaixo: true, dona: '1ª SB', podeMudar: false, espalhadaPor: '2º GB', espalhadaAquiId: 'e1' }));
      await userEvent.click(await (await menu()).findByRole('menuitem', { name: 'Deixar de espalhar' }));
      await waitFor(() => expect(chamadasA(f, 'DELETE /api/acervo/espalhados/e1')).toBe(1));
    } finally {
      restaurar();
    }
    // quem só lê não vê o botão no material
    try {
      abrirPasta(pasta('p1', 'Treino', { deBaixo: true, dona: '1ª SB', podeMudar: false }), { podeMontar: false, materiais: [material('m7', 'Aula de baixo', { deBaixo: true, podeMudar: false })] });
      await screen.findByRole('heading', { name: 'Treino' });
      expect(screen.queryByRole('button', { name: 'Espalhar Aula de baixo' })).toBeNull();
    } finally {
      restaurar();
    }
  });

  // 6.245.3: o link reconhecido abre na tela, e o aviso das instruções antes de apagar o material
  it('o material de vídeo abre na tela (um quadro e o botão de abrir em nova aba); o de link comum segue abrindo em nova aba', async () => {
    api();
    PASTAS.p1 = { ...DENTRO_DA_DOUTRINA, materiais: [material('mv', 'Vídeo da aula', { link: 'https://youtu.be/AbC123_-xyZ' }), material('mo', 'Página comum')] };
    try {
      abrir('/instrucoes/acervo?pasta=p1');
      await userEvent.click(await screen.findByRole('button', { name: 'Ver Vídeo da aula' }));
      const janela = await screen.findByRole('dialog', { name: 'Vídeo da aula' });
      expect(janela.querySelector('iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/AbC123_-xyZ');
      expect(within(janela).getByRole('link', { name: 'Abrir em nova aba' })).toHaveAttribute('href', 'https://youtu.be/AbC123_-xyZ');
      await userEvent.keyboard('{Escape}');
      // o comum não vira botão: é o link, em nova aba
      expect(screen.queryByRole('button', { name: 'Ver Página comum' })).toBeNull();
      expect(screen.getByRole('link', { name: 'Página comum' })).toHaveAttribute('target', '_blank');
    } finally {
      PASTAS.p1 = DENTRO_DA_DOUTRINA;
    }
  });

  it('apagar um material usado em instruções em andamento ou futuras lista as instruções e pede "Apagar mesmo assim"; sem uso, apaga direto', async () => {
    const f = api();
    // o 2º material da pasta (editável) é o "sem uso"
    PASTAS.p1 = { ...DENTRO_DA_DOUTRINA, materiais: [DENTRO_DA_DOUTRINA.materiais[0]!, material('m2', 'Sem uso')] };
    const padrao = f.getMockImplementation()!;
    f.mockImplementation(async (entrada, init) => {
      const url = new URL(typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url, 'http://localhost');
      const emUso = [{ id: 'i1', titulo: 'Salvamento aquático', inicio: '2026-12-14', fim: '2026-12-20', unidade: '1ª SB' }, { id: 'i2', titulo: 'Abordagem', inicio: '2026-12-28', fim: '2026-12-30', unidade: '2º GB' }];
      if (url.pathname === '/api/acervo/materiais/m1/uso') return new Response(JSON.stringify(emUso), { status: 200, headers: { 'Content-Type': 'application/json' } });
      if (url.pathname === '/api/acervo/materiais/m2/uso') return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
      if (url.pathname === '/api/acervo/materiais/m1' && init?.method === 'DELETE') {
        if (url.searchParams.get('confirmar') === '1') return new Response(null, { status: 204 });
        return new Response(JSON.stringify({ erro: 'Este material está em instruções em andamento ou futuras.', instrucoes: [{ id: 'i1', titulo: 'Salvamento aquático', inicio: '2026-12-14', fim: '2026-12-20', unidade: '1ª SB' }, { id: 'i2', titulo: 'Abordagem', inicio: '2026-12-28', fim: '2026-12-30', unidade: '2º GB' }] }), { status: 409, headers: { 'Content-Type': 'application/json' } });
      }
      if (url.pathname === '/api/acervo/materiais/m2' && init?.method === 'DELETE') return new Response(null, { status: 204 });
      return padrao(entrada, init);
    });
    abrir('/instrucoes/acervo?pasta=p1');
    // em uso: só a janela da lista, sem a confirmação de sempre antes
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar Manual de abordagem' }));
    const janela = await screen.findByRole('dialog', { name: 'Este material está em uso' });
    expect(within(janela).getByText('Este material está em instruções em andamento ou futuras.')).toBeInTheDocument();
    const lista = within(within(janela).getByRole('list', { name: 'Instruções que usam o material' })).getAllByRole('listitem');
    expect(lista[0]).toHaveTextContent('Salvamento aquático');
    expect(lista[0]).toHaveTextContent('1ª SB');
    expect(lista[0]).toHaveTextContent('14/12 a 20/12');
    expect(lista[1]).toHaveTextContent('Abordagem');
    // cancelar não apaga
    await userEvent.click(within(janela).getByRole('button', { name: 'Cancelar' }));
    expect(f.mock.calls.filter(([u]) => String(u).includes('confirmar=1'))).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Apagar Manual de abordagem' }));
    await userEvent.click(await within(await screen.findByRole('dialog', { name: 'Este material está em uso' })).findByRole('button', { name: 'Apagar mesmo assim' }));
    await waitFor(() => expect(f.mock.calls.filter(([u]) => String(u).includes('/api/acervo/materiais/m1?confirmar=1'))).toHaveLength(1));
    // sem uso: a confirmação de sempre, e apaga direto
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar Sem uso' }));
    await responderConfirmacao('Apagar');
    await waitFor(() => expect(chamadasA(f, 'DELETE /api/acervo/materiais/m2')).toBe(1));
    expect(screen.queryByRole('dialog', { name: 'Este material está em uso' })).toBeNull();
    PASTAS.p1 = DENTRO_DA_DOUTRINA;
  });
});

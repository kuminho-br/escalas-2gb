import { QueryClient } from '@tanstack/react-query';
import { OPCOES_PADRAO_DAS_CONSULTAS, ligarCacheAGravacao } from '@/lib/consultas';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import type { EuDaApi } from '@/api/eu';
import { criarRoteador } from '@/roteador';

export const EU_EXEMPLO: EuDaApi = {
  usuario: { id: 'u1', nome: 'SD ANDRADE', email: 'andrade@exemplo.test' },
  militar: { matricula: '100001-1', postoGrad: 'SD', nomeGuerra: 'ANDRADE' },
  papeis: [{ papel: 'escalante', unidadeId: 'u-1sb', unidadeSigla: '1ª SB' }],
  unidades: [{ id: 'u-1sb', sigla: '1ª SB', caminho: ['CBMPE', 'DGO', 'DInter/1', '2º GB', '1ª SB'], nivel: 4, tipo: 'secao', maeId: null }],
  unidadesSoConsulta: [],
  lotacao: null,
  trocarSenha: false,
  nivelSoEmUnidadeExtinta: false,
};

/** Quem tem nível de acesso (o escalante da 1ª SB) e só o assunto Escalas: não cuida do Pecúlio (a competência Pecúlio da seção é de outra unidade, 6.93). */
export const SO_ESCALAS: EuDaApi = { ...EU_EXEMPLO, assuntos: [{ assunto: 'escalas', unidadeId: 'u-1sb', incluiAbaixo: true, origem: 'hierarquia', alcanceCaminho: EU_EXEMPLO.unidades[0]!.caminho }] };

/** `espera`: a resposta só sai quando a promessa se resolve (para testar o que acontece enquanto grava). */
/** `cabecalhos`: cabeçalhos da resposta (o `Content-Disposition` de um arquivo, por exemplo). */
type Resposta = { status: number; corpo?: unknown; espera?: Promise<unknown>; cabecalhos?: Record<string, string> } | 'rede';

/**
 * Simula a API: cada rota devolve um status e um corpo JSON, ou falha de rede.
 * A chave é 'METODO /caminho' ou só '/caminho' (qualquer método); a query não conta.
 */
export function simularApi(rotas: Record<string, Resposta>) {
  const fetchFalso = vi.fn(async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    const caminho = new URL(url, 'http://localhost').pathname;
    const metodo = (init?.method ?? (entrada instanceof Request ? entrada.method : 'GET')).toUpperCase();
    const r = rotas[`${metodo} ${caminho}`] ?? rotas[caminho] ?? { status: 404 };
    if (r === 'rede') throw new TypeError('Failed to fetch');
    if (r.espera) await r.espera;
    // 204 e afins não têm corpo (o Response recusa um)
    const semCorpo = [204, 205, 304].includes(r.status);
    return new Response(semCorpo ? null : JSON.stringify(r.corpo === undefined ? {} : r.corpo), { status: r.status, headers: semCorpo ? undefined : { 'Content-Type': 'application/json', ...r.cabecalhos } });
  });
  vi.stubGlobal('fetch', fetchFalso);
  return fetchFalso;
}

/** Abre o site no endereço e devolve também o cache das consultas (para o teste olhar o que ficou guardado). */
export function abrirComClient(caminho: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { ...OPCOES_PADRAO_DAS_CONSULTAS, retry: false } } });
  ligarCacheAGravacao(queryClient);
  const router = criarRoteador(queryClient, createMemoryHistory({ initialEntries: [caminho] }));
  render(<RouterProvider router={router} />);
  return { router, queryClient };
}

export function abrir(caminho: string) {
  return abrirComClient(caminho).router;
}

/**
 * Escolhe uma unidade num campo de árvore (6.45): abre a caixa, abre todos os níveis e clica no nó de nome `nome` (o nome que o leitor de tela diz:
 * "1ª SB, em DivOp"; a do alto, só a sigla).
 */
export async function escolherNaArvore(campo: HTMLElement, nome: string | RegExp) {
  await userEvent.click(campo);
  await screen.findAllByRole('tree');
  const abrirTudo = screen.queryByRole('button', { name: 'Abrir tudo' });
  if (abrirTudo) await userEvent.click(abrirTudo);
  // "Abrir tudo" fica lembrado no navegador: aqui é só um atalho do teste, e não pode valer para o teste seguinte
  localStorage.removeItem('arvore:aberta-toda');
  await userEvent.click(await screen.findByRole('treeitem', { name: nome }));
}

/** Os nomes dos nós à vista na árvore aberta (o que o leitor de tela diz de cada um), na ordem. */
export const nosDaArvore = () => screen.getAllByRole('treeitem').map((i) => i.getAttribute('aria-label'));

/** Corpo JSON da última chamada a 'METODO /caminho'. */
export function corpoEnviado(fetchFalso: ReturnType<typeof simularApi>, rota: string): unknown {
  const [metodo, caminho] = rota.split(' ');
  const chamada = fetchFalso.mock.calls.filter(([e, init]) => {
    const url = typeof e === 'string' ? e : e instanceof URL ? e.href : e.url;
    return new URL(url, 'http://localhost').pathname === caminho && (init?.method ?? 'GET').toUpperCase() === metodo;
  }).at(-1);
  if (!chamada) throw new Error(`Nenhuma chamada a ${rota}`);
  return JSON.parse(String(chamada[1]?.body));
}

/** Quantas vezes 'METODO /caminho' foi chamado. */
export function chamadasA(fetchFalso: ReturnType<typeof simularApi>, rota: string): number {
  const [metodo, caminho] = rota.split(' ');
  return fetchFalso.mock.calls.filter(([e, init]) => {
    const url = typeof e === 'string' ? e : e instanceof URL ? e.href : e.url;
    return new URL(url, 'http://localhost').pathname === caminho && (init?.method ?? 'GET').toUpperCase() === metodo;
  }).length;
}

/** As cartas da tela inicial aparecem quando os acessos respondem (6.102.2): antes disso há só o lugar delas. */
export const cartasProntas = () =>
  waitFor(() => {
    const nav = screen.getByRole('navigation', { name: 'Módulos' });
    if (nav.querySelector('[data-lugar-da-carta]')) throw new Error('As cartas ainda não apareceram.');
  });

/** Uma gravação da tela: tudo o que não é leitura, menos a contagem de acesso ao módulo, que toda entrada faz sozinha (6.102.2). */
export const ehGravacao = ([entrada, init]: readonly unknown[]) => {
  const metodo = (init as RequestInit | undefined)?.method ?? 'GET';
  return metodo !== 'GET' && !String(entrada).endsWith('/api/eu/acessos');
};

/** Uma promessa que se resolve quando `soltar()` é chamado. */
export function trava(): { espera: Promise<void>; soltar: () => void } {
  let soltar!: () => void;
  const espera = new Promise<void>((r) => (soltar = r));
  return { espera, soltar };
}

/** Responde à confirmação do sistema (o diálogo que a ação abre): o verbo dela ("Remover", "Desativar"…) ou "Cancelar". */
export async function responderConfirmacao(verbo: string) {
  const dialogo = await screen.findByRole('dialog');
  await userEvent.click(within(dialogo).getByRole('button', { name: verbo }));
}

/**
 * Abre o painel "Critérios de pesquisa" (se estiver fechado) e vai para a aba (6.63). O botão pode estar com a marca âmbar da quantidade em uso, por isso o nome casa
 * pelo começo.
 */
export async function abrirCriterios(aba: string | RegExp) {
  const botao = await screen.findByRole('button', { name: /^Critérios de pesquisa/ });
  if (botao.getAttribute('aria-expanded') !== 'true') await userEvent.click(botao);
  await userEvent.click(await screen.findByRole('tab', { name: aba }));
}

/** O "Buscar" da barra (com o painel dos critérios aberto há outro "Buscar", embaixo dele). */
export async function clicarBuscar() {
  await userEvent.click((await screen.findAllByRole('button', { name: 'Buscar' }))[0]!);
}

/**
 * A ficha do militar abre para leitura (6.130): "Editar" abre o formulário da seção. Espera o cartão da seção e clica no "Editar" dele; só uma seção abre por vez, e o formulário fecha ao gravar ou cancelar.
 */
export async function editarSecao(secao: string) {
  const cartao = await screen.findByRole('region', { name: secao });
  await userEvent.click(within(cartao).getByRole('button', { name: 'Editar' }));
}

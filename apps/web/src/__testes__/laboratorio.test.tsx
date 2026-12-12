import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MENSAGEM_PENDENTE, registrarPendencia } from '@/componentes/AlteracoesPendentes';
import { baixarArquivo, enviarArquivo, pedir } from '@/api/cliente';
import { emLaboratorio, entrarNoModo, sairDoModo } from '@/laboratorio/modo';
import { abrir, corpoEnviado, EU_EXEMPLO, simularApi, cartasProntas } from './apoio';

// 6.59, Task 4: o cartão, a escolha do perfil de teste, a faixa e o prefixo dos pedidos. Dados fictícios (D7).
const PERFIS = [
  { perfilId: 'p-adm', nome: 'Administrador de teste', nivel: 'administrador', unidade: '1ª SB' },
  { perfilId: 'p-gestor', nome: 'Gestor de teste', nivel: 'gestor', unidade: '2º GB' },
  { perfilId: 'p-aux', nome: 'Auxiliar administrativo de teste', nivel: 'escalante', unidade: '1ª SB' },
  { perfilId: 'p-mil', nome: 'Militar de teste', nivel: 'militar', unidade: '1ª SB' },
];
// 6.137: dois usuários por nível (o militar só um, para o nível com um usuário só), em unidades diferentes
const PERFIS_DOIS = [
  PERFIS[0]!,
  { perfilId: 'p-adm2', nome: 'Administrador da 2ª SB de teste', nivel: 'administrador', unidade: '2ª SB' },
  PERFIS[1]!,
  { perfilId: 'p-gestor2', nome: 'Gestor da 1ª SB de teste', nivel: 'gestor', unidade: '1ª SB' },
  PERFIS[2]!,
  { perfilId: 'p-aux2', nome: 'Auxiliar administrativo da 2ª SB de teste', nivel: 'escalante', unidade: '2ª SB' },
  PERFIS[3]!,
];
const urlDe = (e: RequestInfo | URL) => (typeof e === 'string' ? e : e instanceof URL ? e.href : e.url);
const chamadas = (f: ReturnType<typeof simularApi>) => f.mock.calls.map(([e, init]) => ({ caminho: new URL(urlDe(e), 'http://localhost').pathname, metodo: (init?.method ?? 'GET').toUpperCase(), cabecalhos: (init?.headers ?? {}) as Record<string, string> }));

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  sairDoModo();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('o modo Laboratório e o prefixo dos pedidos', () => {
  it('fora do modo nenhum pedido leva o prefixo nem o cabeçalho', async () => {
    const f = simularApi({ '/api/militares/1': { status: 200, corpo: {} }, '/api/unidades/u/importacao/peculio': { status: 200, corpo: {} } });
    await pedir('GET', '/api/militares/1');
    await pedir('POST', '/api/unidades/u/importacao/peculio', {});
    await enviarArquivo('/api/unidades/u/importacao/peculio', new File(['x'], 'a.xlsx'));
    for (const c of chamadas(f)) {
      expect(c.caminho.startsWith('/api/lab/'), c.caminho).toBe(false);
      expect(c.cabecalhos['x-laboratorio']).toBeUndefined();
    }
  });

  it('em modo Laboratório todo pedido ao sistema vai para /api/lab/ com o cabeçalho (JSON, envio de arquivo e download)', async () => {
    const f = simularApi({
      '/api/lab/militares/1': { status: 200, corpo: {} },
      '/api/lab/unidades/u/importacao/peculio': { status: 200, corpo: {} },
      '/api/lab/exportacao': { status: 200, corpo: {} },
    });
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
    entrarNoModo();
    await pedir('GET', '/api/militares/1');
    await pedir('POST', '/api/unidades/u/importacao/peculio', {});
    await enviarArquivo('/api/unidades/u/importacao/peculio', new File(['x'], 'a.xlsx'));
    await baixarArquivo('/api/exportacao', {}, 'a.xlsx').catch(() => {});
    const feitas = chamadas(f);
    expect(feitas).toHaveLength(4);
    for (const c of feitas) {
      expect(c.caminho.startsWith('/api/lab/'), c.caminho).toBe(true);
      expect(c.cabecalhos['x-laboratorio']).toBe('1');
    }
  });

  it('as rotas do Laboratório no real (/api/laboratorio) e o login (/api/auth) nunca ganham o prefixo, nem em modo Laboratório', async () => {
    const f = simularApi({ '/api/laboratorio/eu': { status: 200, corpo: null }, '/api/auth/get-session': { status: 200, corpo: {} } });
    entrarNoModo();
    await pedir('GET', '/api/laboratorio/eu');
    await pedir('GET', '/api/auth/get-session');
    for (const c of chamadas(f)) {
      expect(c.caminho.startsWith('/api/lab/'), c.caminho).toBe(false);
      expect(c.cabecalhos['x-laboratorio']).toBeUndefined();
    }
  });

  it('os acessos da pessoa (6.102.2) são do real, mesmo no Laboratório; o resto de /api/eu continua no espelho', async () => {
    const f = simularApi({ '/api/eu/acessos': { status: 200, corpo: { acessos: {} } }, '/api/lab/eu/ficha': { status: 200, corpo: {} } });
    entrarNoModo();
    await pedir('GET', '/api/eu/acessos');
    await pedir('POST', '/api/eu/acessos', { carta: 'escalas' });
    await pedir('GET', '/api/eu/ficha');
    expect(chamadas(f).map((c) => c.caminho)).toEqual(['/api/eu/acessos', '/api/eu/acessos', '/api/lab/eu/ficha']);
    expect(chamadas(f)[1]!.cabecalhos['x-laboratorio']).toBeUndefined();
  });

  it('as preferências da conta (6.102.9) são do real, mesmo no Laboratório: a pessoa é a mesma', async () => {
    const f = simularApi({ 'PUT /api/eu/preferencias': { status: 204 } });
    entrarNoModo();
    await pedir('PUT', '/api/eu/preferencias', { somEVibracao: true });
    expect(chamadas(f).map((c) => c.caminho)).toEqual(['/api/eu/preferencias']);
    expect(chamadas(f)[0]!.cabecalhos['x-laboratorio']).toBeUndefined();
  });

  it('os links úteis (6.102.3) são do real, mesmo no Laboratório', async () => {
    const f = simularApi({ '/api/eu/links': { status: 200, corpo: [] }, 'DELETE /api/eu/links/abc': { status: 204 } });
    entrarNoModo();
    await pedir('GET', '/api/eu/links');
    await pedir('DELETE', '/api/eu/links/abc');
    expect(chamadas(f).map((c) => c.caminho)).toEqual(['/api/eu/links', '/api/eu/links/abc']);
    expect(chamadas(f)[0]!.cabecalhos['x-laboratorio']).toBeUndefined();
  });

  it('o modo vive na aba (sessionStorage), não no navegador: uma aba nova abre no real', () => {
    entrarNoModo();
    expect(emLaboratorio()).toBe(true);
    expect(localStorage.getItem('laboratorio:modo')).toBeNull();
    sessionStorage.clear(); // outra aba: outro sessionStorage
    expect(emLaboratorio()).toBe(false);
  });
});

describe('o cartão, a escolha do perfil e a faixa', () => {
  const rotasDoReal = {
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    '/api/lab/eu': { status: 200, corpo: EU_EXEMPLO },
    '/api/laboratorio/perfis': { status: 200, corpo: PERFIS },
    'PUT /api/laboratorio/perfil': { status: 200, corpo: { perfilId: 'p-gestor', nome: 'Gestor de teste' } },
    'GET /api/laboratorio/eu': { status: 200, corpo: PERFIS[1] },
    'DELETE /api/laboratorio/perfil': { status: 200, corpo: { ok: true } },
  };

  it('a tela inicial tem o cartão com a frase fixa; sem faixa fora do Laboratório', async () => {
    simularApi(rotasDoReal);
    abrir('/');
    const cartao = await screen.findByRole('button', { name: /Laboratório/ });
    expect(cartao).toHaveTextContent('Experimente as ferramentas novas com dados de teste.');
    expect(screen.queryByRole('region', { name: 'Laboratório' })).not.toBeInTheDocument();
  });

  it('escolher o perfil liga o modo, mostra a faixa com o nome e manda os pedidos seguintes para /api/lab/', async () => {
    const f = simularApi(rotasDoReal);
    abrir('/');
    await userEvent.click(await screen.findByRole('button', { name: /Laboratório/ }));
    const janela = await screen.findByRole('dialog');
    expect(within(janela).getAllByRole('button').map((b) => b.textContent).filter((t) => /teste/.test(t ?? ''))).toEqual(PERFIS.map((p) => p.nome));
    await userEvent.click(within(janela).getByRole('button', { name: 'Gestor de teste' }));
    const faixa = await screen.findByRole('region', { name: 'Laboratório' });
    expect(faixa).toHaveTextContent('Laboratório: dados de teste. Nada aqui vale.');
    expect(await within(faixa).findByRole('combobox', { name: 'Usuário de teste' })).toHaveDisplayValue('Gestor de teste · 2º GB');
    expect(within(faixa).getByRole('combobox', { name: 'Nível de acesso' })).toHaveDisplayValue('Gestor');
    expect(within(faixa).getByRole('button', { name: 'Sair do Laboratório' })).toBeInTheDocument();
    expect(emLaboratorio()).toBe(true);
    expect(chamadas(f).some((c) => c.metodo === 'PUT' && c.caminho === '/api/laboratorio/perfil')).toBe(true);
    // depois de escolher, o sistema fala com o Laboratório: o /eu foi buscado de novo, agora em /api/lab/eu e com o cabeçalho
    await waitFor(() => expect(chamadas(f).some((c) => c.caminho === '/api/lab/eu' && c.cabecalhos['x-laboratorio'] === '1')).toBe(true));
    // e o cartão não aparece dentro do Laboratório
    await cartasProntas();
    expect(screen.queryByRole('button', { name: /^Laboratório/ })).not.toBeInTheDocument();
  });

  it('sair do Laboratório desliga o modo, tira a faixa, busca tudo de novo no real e volta ao cartão', async () => {
    const f = simularApi(rotasDoReal);
    entrarNoModo();
    abrir('/');
    const faixa = await screen.findByRole('region', { name: 'Laboratório' });
    await userEvent.click(within(faixa).getByRole('button', { name: 'Sair do Laboratório' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Laboratório' })).not.toBeInTheDocument());
    expect(emLaboratorio()).toBe(false);
    expect(chamadas(f).some((c) => c.metodo === 'DELETE' && c.caminho === '/api/laboratorio/perfil')).toBe(true);
    expect(await screen.findByRole('button', { name: /Laboratório/ })).toBeInTheDocument();
    // o /eu do real foi pedido depois da saída
    const eus = chamadas(f).filter((c) => c.caminho === '/api/eu');
    expect(eus.length).toBeGreaterThan(0);
    expect(document.documentElement.hasAttribute('data-laboratorio')).toBe(false);
  });

  it('a faixa aparece em toda tela do Laboratório, não só na inicial', async () => {
    simularApi({ ...rotasDoReal, '/api/lab/eu/ficha': { status: 200, corpo: {} } });
    entrarNoModo();
    abrir('/minha-ficha');
    expect(await screen.findByRole('region', { name: 'Laboratório' })).toBeInTheDocument();
    expect(document.documentElement.hasAttribute('data-laboratorio')).toBe(true);
  });

  it('a sessão no Laboratório acabou (outra aba saiu): o modo desliga, a pessoa volta ao real com o aviso', async () => {
    simularApi({ ...rotasDoReal, 'GET /api/laboratorio/eu': { status: 200, corpo: null } });
    entrarNoModo();
    const router = abrir('/');
    expect(await screen.findByText('O Laboratório foi encerrado.')).toBeInTheDocument();
    expect(emLaboratorio()).toBe(false);
    expect(screen.queryByRole('region', { name: 'Laboratório' })).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('a faixa tem cor e desenho só dela: a classe própria, e as cores vêm dos tokens do laboratório', async () => {
    simularApi(rotasDoReal);
    entrarNoModo();
    abrir('/');
    const faixa = await screen.findByRole('region', { name: 'Laboratório' });
    expect(faixa).toHaveClass('faixa-do-laboratorio', 'sticky', 'top-0');
    expect(faixa.className).not.toMatch(/bg-(pendencia|alerta|vinho|afastado)/);
  });
});

describe('a aba nunca fica presa num Laboratório que o servidor já encerrou', () => {
  const base = { '/api/eu': { status: 200, corpo: EU_EXEMPLO } };

  it('recarregar a aba depois de sair do Laboratório em outra: /api/lab/eu responde 409, a aba volta ao real e diz que o Laboratório foi encerrado', async () => {
    simularApi({ ...base, '/api/lab/eu': { status: 409, corpo: { erro: 'Escolha um perfil de teste.' } } });
    entrarNoModo();
    const router = abrir('/');
    expect(await screen.findByText('O Laboratório foi encerrado.')).toBeInTheDocument();
    expect(emLaboratorio()).toBe(false);
    expect(screen.queryByRole('region', { name: 'Laboratório' })).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('o espelho em manutenção (503) também devolve a aba ao real, com o aviso, em qualquer tela', async () => {
    simularApi({ ...base, '/api/lab/eu': { status: 503, corpo: { erro: 'O Laboratório está em manutenção.' } }, '/api/eu/ficha': { status: 200, corpo: {} } });
    entrarNoModo();
    const router = abrir('/minha-ficha');
    expect(await screen.findByText('O Laboratório foi encerrado.')).toBeInTheDocument();
    expect(emLaboratorio()).toBe(false);
    expect(router.state.location.pathname).toBe('/');
  });

  it('a sessão da conta acabou dentro do Laboratório (401): o modo desliga e a tela de entrar é a do real', async () => {
    simularApi({ '/api/eu': { status: 401, corpo: { erro: 'Não autenticado' } }, '/api/lab/eu': { status: 401, corpo: { erro: 'Entre no sistema para continuar.' } } });
    entrarNoModo();
    const router = abrir('/');
    await waitFor(() => expect(router.state.location.pathname).toBe('/entrar'));
    expect(emLaboratorio()).toBe(false);
  });

  it('com a senha provisória, o Laboratório recusa (403) e a aba volta ao real, que leva à tela de criar a senha', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, trocarSenha: true } }, '/api/lab/eu': { status: 403, corpo: { erro: 'Crie a sua senha para continuar.' } } });
    entrarNoModo();
    const router = abrir('/');
    await waitFor(() => expect(router.state.location.pathname).toBe('/criar-senha'));
    expect(emLaboratorio()).toBe(false);
  });

  it('um pedido que volta 401 no meio do uso (sessão terminou) desliga o modo; o código por e-mail (/api/acesso) é sempre do real', async () => {
    const ir = vi.spyOn(await import('@/api/cliente').then((m) => m.navegador), 'ir').mockImplementation(() => {});
    const f = simularApi({ '/api/lab/qualquer': { status: 401, corpo: { erro: 'Entre no sistema para continuar.' } }, '/api/acesso/codigo': { status: 200, corpo: {} } });
    entrarNoModo();
    await expect(pedir('GET', '/api/qualquer')).rejects.toMatchObject({ status: 401 });
    expect(emLaboratorio()).toBe(false);
    expect(ir).toHaveBeenCalled();
    entrarNoModo();
    await pedir('POST', '/api/acesso/codigo', { email: 'a@exemplo.test' });
    expect(chamadas(f).filter((c) => c.caminho === '/api/acesso/codigo').every((c) => !c.cabecalhos['x-laboratorio'])).toBe(true);
  });
});

// 6.137 (item 31, opção A): a faixa tem o nível de acesso e o usuário, no lugar de "Testando como", e o Laboratório ganha o fundo lilás
describe('a faixa com o nível e o usuário, e o fundo lilás (6.137)', () => {
  const rotas = (perfilEmUso = PERFIS_DOIS[3]!, perfis = PERFIS_DOIS, extra: Parameters<typeof simularApi>[0] = {}) => ({
    '/api/eu': { status: 200, corpo: EU_EXEMPLO },
    '/api/lab/eu': { status: 200, corpo: EU_EXEMPLO },
    '/api/laboratorio/perfis': { status: 200, corpo: perfis },
    'GET /api/laboratorio/eu': { status: 200, corpo: perfilEmUso },
    'PUT /api/laboratorio/perfil': { status: 200, corpo: { perfilId: 'p-x', nome: 'x' } },
    ...extra,
  });
  const faixaPronta = async () => {
    const faixa = await screen.findByRole('region', { name: 'Laboratório' });
    // a lista dos perfis chega depois do perfil em uso: com ela, o nível tem as quatro opções
    const nivel = await within(faixa).findByRole('combobox', { name: 'Nível de acesso' });
    await waitFor(() => expect(within(nivel).getAllByRole('option')).toHaveLength(4));
    await within(faixa).findByRole('combobox', { name: 'Usuário de teste' });
    return faixa;
  };
  const puts = (f: ReturnType<typeof simularApi>) => chamadas(f).filter((c) => c.metodo === 'PUT' && c.caminho === '/api/laboratorio/perfil');

  it('a faixa mostra o nível e o usuário, sem "Testando como"', async () => {
    simularApi(rotas());
    entrarNoModo();
    abrir('/');
    const faixa = await faixaPronta();
    expect(within(faixa).getByRole('combobox', { name: 'Nível de acesso' })).toHaveDisplayValue('Gestor');
    expect(within(faixa).getByRole('combobox', { name: 'Usuário de teste' })).toHaveDisplayValue('Gestor da 1ª SB de teste · 1ª SB');
    expect(faixa).not.toHaveTextContent('Testando como');
    expect(within(faixa).queryByRole('button', { name: /Testando como/ })).toBeNull();
    // o "Deixar retorno" e o "Sair do Laboratório" seguem na faixa
    expect(within(faixa).getByRole('button', { name: 'Sair do Laboratório' })).toBeInTheDocument();
  });

  it('os níveis são os que têm perfil de teste, do mais alto ao militar comum, com o nome das telas', async () => {
    simularApi(rotas());
    entrarNoModo();
    abrir('/');
    const nivel = within(await faixaPronta()).getByRole('combobox', { name: 'Nível de acesso' });
    expect(within(nivel).getAllByRole('option').map((o) => o.textContent)).toEqual(['Administrador', 'Gestor', 'Auxiliar administrativo', 'Militar']);
  });

  it('os usuários de um nível vêm com a sigla da unidade, na ordem da carga', async () => {
    simularApi(rotas());
    entrarNoModo();
    abrir('/');
    const usuario = within(await faixaPronta()).getByRole('combobox', { name: 'Usuário de teste' });
    expect(within(usuario).getAllByRole('option').map((o) => o.textContent)).toEqual(['Gestor de teste · 2º GB', 'Gestor da 1ª SB de teste · 1ª SB']);
  });

  it('trocar o usuário troca o perfil na hora e mantém o modo', async () => {
    const f = simularApi(rotas());
    entrarNoModo();
    abrir('/');
    const faixa = await faixaPronta();
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Usuário de teste' }), 'Gestor de teste · 2º GB');
    await waitFor(() => expect(puts(f)).toHaveLength(1));
    expect(corpoEnviado(f, 'PUT /api/laboratorio/perfil')).toEqual({ perfilId: 'p-gestor' });
    expect(emLaboratorio()).toBe(true);
  });

  it('trocar o nível escolhe o primeiro usuário dele', async () => {
    const f = simularApi(rotas());
    entrarNoModo();
    abrir('/');
    const faixa = await faixaPronta();
    await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Nível de acesso' }), 'Auxiliar administrativo');
    await waitFor(() => expect(puts(f)).toHaveLength(1));
    // o primeiro do nível, na ordem da carga (não o da segunda unidade)
    expect(corpoEnviado(f, 'PUT /api/laboratorio/perfil')).toEqual({ perfilId: 'p-aux' });
  });

  // Review Focus 4: o nível com um usuário só mostra esse único, sem quebrar
  it('o nível com um usuário só mostra esse único', async () => {
    simularApi(rotas(PERFIS_DOIS[6]!));
    entrarNoModo();
    abrir('/');
    const faixa = await faixaPronta();
    expect(within(faixa).getByRole('combobox', { name: 'Nível de acesso' })).toHaveDisplayValue('Militar');
    const usuario = within(faixa).getByRole('combobox', { name: 'Usuário de teste' });
    expect(within(usuario).getAllByRole('option').map((o) => o.textContent)).toEqual(['Militar de teste · 1ª SB']);
    expect(usuario).toHaveDisplayValue('Militar de teste · 1ª SB');
  });

  // Review Focus 3: com alteração pendente, a pessoa é avisada; ao desistir, nada muda
  it('trocar o usuário com alteração pendente avisa; ao desistir, nada muda e nada é pedido', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const f = simularApi(rotas());
    entrarNoModo();
    abrir('/');
    const faixa = await faixaPronta();
    registrarPendencia('ficha-de-teste', true);
    try {
      const usuario = within(faixa).getByRole('combobox', { name: 'Usuário de teste' });
      await userEvent.selectOptions(usuario, 'Gestor de teste · 2º GB');
      expect(confirmar).toHaveBeenCalledWith(MENSAGEM_PENDENTE);
      expect(puts(f)).toHaveLength(0);
      expect(usuario).toHaveDisplayValue('Gestor da 1ª SB de teste · 1ª SB');
      // o mesmo cuidado ao trocar o nível
      await userEvent.selectOptions(within(faixa).getByRole('combobox', { name: 'Nível de acesso' }), 'Administrador');
      expect(confirmar).toHaveBeenCalledTimes(2);
      expect(puts(f)).toHaveLength(0);
      expect(within(faixa).getByRole('combobox', { name: 'Nível de acesso' })).toHaveDisplayValue('Gestor');
      expect(emLaboratorio()).toBe(true);
    } finally {
      registrarPendencia('ficha-de-teste', false);
    }
  });

  // a revisão final: o que o diálogo mostrava (o erro da troca) a faixa também mostra, e o seletor volta ao valor de antes
  it('se a troca falha, a faixa diz o motivo, o seletor volta ao valor de antes e o modo continua', async () => {
    const f = simularApi(rotas(PERFIS_DOIS[3]!, PERFIS_DOIS, { 'PUT /api/laboratorio/perfil': { status: 400, corpo: { erro: 'Perfil de teste não encontrado.' } } }));
    entrarNoModo();
    abrir('/');
    const faixa = await faixaPronta();
    const usuario = within(faixa).getByRole('combobox', { name: 'Usuário de teste' });
    await userEvent.selectOptions(usuario, 'Gestor de teste · 2º GB');
    expect(await within(faixa).findByRole('alert')).toHaveTextContent('Perfil de teste não encontrado.');
    expect(puts(f)).toHaveLength(1);
    expect(usuario).toHaveDisplayValue('Gestor da 1ª SB de teste · 1ª SB');
    expect(usuario).toBeEnabled();
    expect(emLaboratorio()).toBe(true);
    // o aviso do Laboratório volta quando a troca seguinte dá certo
    await userEvent.selectOptions(usuario, 'Gestor de teste · 2º GB');
    await waitFor(() => expect(puts(f)).toHaveLength(2));
  });

  it('os seletores têm o foco visível em branco sobre o roxo, dentro do controle (a faixa de uma linha corta o que passa dela)', async () => {
    simularApi(rotas());
    entrarNoModo();
    abrir('/');
    const faixa = await faixaPronta();
    for (const nome of ['Nível de acesso', 'Usuário de teste']) expect(within(faixa).getByRole('combobox', { name: nome }), nome).toHaveClass('focus-visible:outline-white', 'focus-visible:-outline-offset-2');
  });

  it('os dois seletores vão lado a lado numa segunda linha da faixa no celular', async () => {
    simularApi(rotas());
    entrarNoModo();
    abrir('/');
    const faixa = await faixaPronta();
    const nivel = within(faixa).getByRole('combobox', { name: 'Nível de acesso' });
    const usuario = within(faixa).getByRole('combobox', { name: 'Usuário de teste' });
    const grupo = nivel.closest('[data-seletores-da-faixa]') as HTMLElement;
    expect(grupo).toContainElement(usuario);
    // duas colunas no celular (o usuário, com o nome e a sigla, leva a maior); no computador a faixa é uma linha só
    expect(grupo).toHaveClass('grid', 'grid-cols-[minmax(0,2fr)_minmax(0,3fr)]');
  });

  // Review Focus 5: fora do Laboratório, nem o fundo lilás nem os seletores
  it('fora do Laboratório não há faixa, seletores nem a marca do fundo lilás; dentro, a marca está na página', async () => {
    simularApi(rotas());
    abrir('/');
    await screen.findByRole('button', { name: /Laboratório/ });
    expect(screen.queryByRole('region', { name: 'Laboratório' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Nível de acesso' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Usuário de teste' })).toBeNull();
    expect(document.documentElement).not.toHaveAttribute('data-laboratorio');
    cleanup();
    entrarNoModo();
    abrir('/');
    await faixaPronta();
    expect(document.documentElement).toHaveAttribute('data-laboratorio');
  });

  it('o fundo lilás é um token do site, só do Laboratório, com o valor da noite no tema escuro, e os cartões seguem brancos', () => {
    const css = readFileSync(resolve(__dirname, '../estilo.css'), 'utf8');
    // o token existe (claro) e tem o valor da noite no tema escuro
    expect(css).toMatch(/--color-laboratorio-fundo:\s*#[0-9A-Fa-f]{6};/);
    expect(css).toMatch(/:root\[data-tema='escuro'\]\[data-laboratorio\][^{]*\{[^}]*--color-laboratorio-fundo:\s*#[0-9A-Fa-f]{6}/);
    // só a página muda de fundo no Laboratório (html e body), e só com a marca do modo; o `--color-superficie` dos cartões não é tocado
    const regra = css.match(/:root\[data-laboratorio\],\s*:root\[data-laboratorio\] body\s*\{([^}]*)\}/);
    expect(regra, 'a regra do fundo do modo').not.toBeNull();
    expect(regra![1]).toContain('background: var(--color-laboratorio-fundo)');
    expect(regra![1]).not.toContain('superficie');
  });
});

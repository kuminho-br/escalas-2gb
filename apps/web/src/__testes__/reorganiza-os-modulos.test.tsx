import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ModulosDoEu } from 'contratos';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emLaboratorio, esquecerASaidaDoModulo, moduloEmTeste, sairDoModo } from '@/laboratorio/modo';
import { cartasDaInicial } from '@/lib/cartas-da-inicial';
import { modulosQueCasam } from '@/lib/busca-da-inicial';
import { cartaDoEndereco, MODULOS, moduloDoEndereco } from '@/lib/modulos';
import { tituloDaAba } from '@/lib/titulo-da-aba';
import type { Eu } from '@/api/eu';
import { abrir, cartasProntas, EU_EXEMPLO, simularApi } from './apoio';

// 6.244.3: o Quiz entra no menu das Instruções e os Retornos entram no Laboratório; as cartas soltas saem. Dados fictícios.
const GB = EU_EXEMPLO.unidades[0]!;
const ASSUNTO_INSTRUCAO = [{ assunto: 'instrucao' as const, unidadeId: 'u-1sb', incluiAbaixo: true, origem: 'hierarquia' as const, alcanceCaminho: GB.caminho }];
const eu = (liberado: ModulosDoEu['liberado'], extra: Record<string, unknown> = {}) => ({ ...EU_EXEMPLO, ...extra, modulos: { emDesenvolvimento: ['instrucoes', 'ocorrencias', 'laboratorio'], liberado } });
const ADMIN = { ...EU_EXEMPLO, papeis: [{ papel: 'administrador', unidadeId: 'u-raiz', unidadeSigla: 'CBMPE' }] };
const PERFIL = { perfilId: 'p-gestor', nome: 'Gestor de teste', nivel: 'gestor', unidade: '2º GB' };
const VAZIAS = { vigentes: [], proximas: [], naoLidas: 0, registrarHoje: null, registraNaLotacao: null };
// as rotas que a tela de Deficiências do Quiz usa, no real e no espelho
const DEFICIENCIAS = { '/api/quiz/deficiencias': { status: 200, corpo: { militar: { id: 'm-1', nome: 'SD ANDRADE' }, meses: 3, porTema: [], maisErra: [] } }, '/api/quiz/deficiencias/militares': { status: 200, corpo: [] } };
const DEFICIENCIAS_NO_LAB = { '/api/lab/quiz/deficiencias': DEFICIENCIAS['/api/quiz/deficiencias'], '/api/lab/quiz/deficiencias/militares': DEFICIENCIAS['/api/quiz/deficiencias/militares'] };
const comoEu = (e: unknown) => e as Eu;

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  sairDoModo();
  esquecerASaidaDoModulo();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('o Quiz é do módulo Instruções', () => {
  it('o módulo "quiz" não existe mais; o endereço do Quiz é do módulo Instruções, e os acessos contam para a carta das Instruções', () => {
    expect(MODULOS.map((m) => m.id)).not.toContain('quiz' as never);
    for (const c of ['/quiz', '/quiz/deficiencias', '/quiz/sala/s1', '/Quiz/projetar/s1']) {
      expect(moduloDoEndereco(c, {})?.id, c).toBe('instrucoes');
      expect(cartaDoEndereco(c, {}), c).toBe('instrucoes');
    }
  });

  it('o trilho das Instruções ganha o bloco Salas e Deficiências, depois dos de hoje, e o Acervo é um item só, do bloco de hoje, para /instrucoes/acervo; os endereços de hoje continuam', () => {
    const blocos = MODULOS.find((m) => m.id === 'instrucoes')!.itens;
    expect(blocos.map((b) => b.map((i) => i.nome))).toEqual([['Esta semana', 'Registrar a instrução de hoje', 'Cronograma', 'Painel', 'Acervo'], ['Salas', 'Deficiências']]);
    expect(blocos[0]!.find((i) => i.nome === 'Acervo')!.para).toBe('/instrucoes/acervo');
    expect(blocos[1]!.map((i) => i.para)).toEqual(['/quiz', '/quiz/deficiencias']);
    expect(blocos.flat().filter((i) => i.nome === 'Acervo')).toHaveLength(1);
  });

  it('a carta do Quiz sai da inicial (a das Instruções fica), para o comum e para o administrador', () => {
    for (const e of [EU_EXEMPLO, ADMIN]) {
      const nomes = cartasDaInicial(comoEu({ ...e, unidade: GB }), false).map((c) => (typeof c.modulo === 'string' ? c.modulo : c.modulo.nome));
      expect(nomes).toContain('Instruções');
      expect(nomes).not.toContain('Quiz da instrução');
      expect(nomes).not.toContain('retornos');
    }
  });

  it('a busca da inicial acha "Quiz" e leva a /quiz; sem a carta das Instruções (em desenvolvimento, não liberado), não acha', () => {
    const agora = new Date('2026-12-17T12:00:00-03:00');
    const achados = modulosQueCasam(comoEu({ ...EU_EXEMPLO, unidade: GB }), 'quiz', agora);
    expect(achados.map((m) => [m.nome, m.para])).toEqual([['Quiz da instrução', '/quiz']]);
    expect(modulosQueCasam(comoEu({ ...eu([]), unidade: GB }), 'quiz', agora)).toEqual([]);
    // a busca de "instru" acha as Instruções e, junto, o Quiz da instrução
    expect(modulosQueCasam(comoEu({ ...EU_EXEMPLO, unidade: GB }), 'instru', agora).map((m) => m.nome)).toEqual(['Instruções', 'Quiz da instrução']);
  });

  it('a aba do navegador do Quiz diz o nome da tela do menu', () => {
    expect(tituloDaAba('/quiz')).toBe('Salas · Sistema de Gestão - 2º GB');
    expect(tituloDaAba('/quiz/deficiencias')).toBe('Deficiências · Sistema de Gestão - 2º GB');
    expect(tituloDaAba('/instrucoes/acervo')).toBe('Acervo · Sistema de Gestão - 2º GB');
  });

  it('o comum abre /quiz/deficiencias e vê o trilho das Instruções com Salas, Acervo e Deficiências, esta marcada; a mesma tela', async () => {
    const base = { ...EU_EXEMPLO, assuntos: ASSUNTO_INSTRUCAO };
    simularApi({ '/api/eu': { status: 200, corpo: base }, ...DEFICIENCIAS, '/api/minhas-instrucoes': { status: 200, corpo: VAZIAS } });
    abrir('/quiz/deficiencias');
    const trilho = await screen.findByRole('navigation', { name: 'Navegação principal' });
    for (const nome of ['Esta semana', 'Salas', 'Acervo', 'Deficiências']) expect(await within(trilho).findByRole('link', { name: nome })).toBeInTheDocument();
    expect(within(trilho).getByRole('link', { name: 'Deficiências' })).toHaveAttribute('href', '/quiz/deficiencias');
    expect(within(trilho).getByRole('link', { name: 'Deficiências' })).toHaveAttribute('aria-current', 'page');
    expect(within(trilho).getByRole('link', { name: 'Salas' })).toHaveAttribute('href', '/quiz');
  });

  it('sem o assunto Instrução o trilho não traz o Acervo', async () => {
    simularApi({ '/api/eu': { status: 200, corpo: { ...EU_EXEMPLO, assuntos: [] } }, '/api/minhas-instrucoes': { status: 200, corpo: VAZIAS }, '/api/quiz/salas-abertas': { status: 200, corpo: [] } });
    abrir('/quiz');
    const trilho = await screen.findByRole('navigation', { name: 'Navegação principal' });
    expect(await within(trilho).findByRole('link', { name: 'Salas' })).toBeInTheDocument();
    expect(within(trilho).getByRole('link', { name: 'Acervo' })).toHaveAttribute('href', '/instrucoes/acervo');
    expect(within(trilho).getByRole('link', { name: 'Deficiências' })).toBeInTheDocument();
  });

  it('em desenvolvimento, /quiz/deficiencias do liberado abre dentro do módulo Instruções: a faixa do modo vale e o trilho é o das Instruções, sobre os dados de teste', async () => {
    const f = simularApi({
      '/api/eu': { status: 200, corpo: eu(['instrucoes']) },
      '/api/lab/eu': { status: 200, corpo: { ...EU_EXEMPLO, assuntos: ASSUNTO_INSTRUCAO } },
      'GET /api/laboratorio/eu': { status: 200, corpo: PERFIL },
      ...DEFICIENCIAS_NO_LAB,
      '/api/lab/minhas-instrucoes': { status: 200, corpo: VAZIAS },
    });
    abrir('/quiz/deficiencias');
    const faixa = await screen.findByRole('region', { name: 'Módulo em desenvolvimento' });
    expect(faixa).toHaveTextContent('Em desenvolvimento: dados de teste');
    expect(moduloEmTeste()).toBe('instrucoes');
    const trilho = await screen.findByRole('navigation', { name: 'Navegação principal' });
    expect(await within(trilho).findByRole('link', { name: 'Acervo' })).toBeInTheDocument();
    expect(within(trilho).getByRole('link', { name: 'Esta semana' })).toBeInTheDocument();
    // nenhum pedido do Quiz ao real
    expect(f.mock.calls.map(([e]) => new URL(String(e), 'http://localhost').pathname).filter((c) => /^\/api\/quiz/.test(c))).toEqual([]);
  });
});

describe('os Retornos são do Laboratório', () => {
  const RETORNOS = [{ id: 'r1', ferramentaId: 'f1', ferramenta: 'Grade nova', conta: { nome: 'SD ANDRADE', matricula: '100201-1' }, perfilDeTeste: 'Gestor de teste', tela: '/grade', texto: 'Ficou claro.', nota: 5, criadoEm: '2026-11-27T15:30:00Z' }];
  const FERRAMENTAS = [{ id: 'f1', nome: 'Grade nova', oQueTestar: 'Abra a grade.', caminho: '/grade', situacao: 'em_teste', inicio: '2026-11-27', fim: null }];
  const rotas = (e: unknown) => ({ '/api/eu': { status: 200, corpo: e }, '/api/laboratorio/retornos': { status: 200, corpo: RETORNOS }, '/api/laboratorio/ferramentas': { status: 200, corpo: FERRAMENTAS }, '/api/laboratorio/perfis': { status: 200, corpo: [PERFIL] } });

  it('o endereço /laboratorio é do módulo Laboratório, com o trilho de um item, Retornos, só para o administrador; o Laboratório não é uma carta de MODULOS', () => {
    const lab = moduloDoEndereco('/laboratorio/retornos', {})!;
    expect(lab.id).toBe('laboratorio');
    expect(lab.itens.map((b) => b.map((i) => [i.nome, i.para]))).toEqual([[['Retornos', '/laboratorio/retornos']]]);
    expect(lab.ve(comoEu({ ...ADMIN, unidade: GB }))).toBe(true);
    expect(lab.ve(comoEu({ ...EU_EXEMPLO, unidade: GB }))).toBe(false);
    expect(MODULOS.map((m) => m.id)).not.toContain('laboratorio' as never);
    expect(cartaDoEndereco('/laboratorio/retornos', {})).toBeNull();
    expect(tituloDaAba('/laboratorio/retornos')).toBe('Retornos · Sistema de Gestão - 2º GB');
  });

  it('o administrador abre /laboratorio/retornos e vê o item Retornos no trilho do Laboratório', async () => {
    simularApi(rotas(ADMIN));
    const router = abrir('/laboratorio/retornos');
    const trilho = await screen.findByRole('navigation', { name: 'Navegação principal' });
    const item = await within(trilho).findByRole('link', { name: 'Retornos' });
    expect(item).toHaveAttribute('href', '/laboratorio/retornos');
    expect(item).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByText(/Ficou claro./)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/laboratorio/retornos');
  });

  it('quem não é administrador não vê o trilho nem a tela: volta à tela inicial', async () => {
    simularApi(rotas(EU_EXEMPLO));
    const router = abrir('/laboratorio/retornos');
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await cartasProntas();
    expect(screen.queryByRole('link', { name: 'Retornos' })).toBeNull();
  });

  it('sem a carta solta, o administrador chega aos Retornos pela carta do Laboratório: a janela do perfil traz o atalho "Ver os retornos"', async () => {
    simularApi(rotas(ADMIN));
    const router = abrir('/');
    await userEvent.click(await screen.findByRole('button', { name: /Laboratório/ }));
    const janela = await screen.findByRole('dialog');
    await userEvent.click(await within(janela).findByRole('link', { name: 'Ver os retornos' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/laboratorio/retornos'));
    expect(emLaboratorio()).toBe(false);
  });

  it('para quem não é administrador a janela do perfil não traz o atalho', async () => {
    simularApi(rotas(EU_EXEMPLO));
    abrir('/');
    await userEvent.click(await screen.findByRole('button', { name: /Laboratório/ }));
    const janela = await screen.findByRole('dialog');
    await within(janela).findByRole('button', { name: 'Gestor de teste' });
    expect(within(janela).queryByRole('link', { name: 'Ver os retornos' })).toBeNull();
  });
});

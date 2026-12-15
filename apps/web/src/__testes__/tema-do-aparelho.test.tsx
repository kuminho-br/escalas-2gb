import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { aplicarTema, esquecerTemaDoAparelho, pintarTemaGuardado, usarSempreEscuro, usarTemaDaInicial } from '@/lib/tema-da-inicial';

// 6.208.1 (item 195): o Claro deixa a tela inicial clara; os Destaques seguem sempre escuros; o aparelho guarda a última escolha só para o primeiro desenho.
const html = document.documentElement;
const Inicial = () => (usarTemaDaInicial(), null);
const Destaques = () => (usarSempreEscuro(), null);

beforeEach(() => esquecerTemaDoAparelho());
afterEach(() => {
  cleanup();
  esquecerTemaDoAparelho();
});

describe('o tema na tela inicial e nos Destaques', () => {
  it('Padrão: a inicial é escura e o resto é claro; Escuro: tudo escuro', () => {
    aplicarTema('padrao');
    const { unmount } = render(<Inicial />);
    expect(html.dataset.tema).toBe('escuro');
    expect(html.dataset.inicial).toBeUndefined();
    unmount();
    expect(html.dataset.tema).toBeUndefined();
    aplicarTema('escuro');
    expect(html.dataset.tema).toBe('escuro');
  });

  it('Claro: a inicial é clara (marcada para as cores dela), e fora dela nada muda', () => {
    aplicarTema('claro');
    expect(html.dataset.tema).toBeUndefined();
    expect(html.dataset.inicial).toBeUndefined();
    const { unmount } = render(<Inicial />);
    expect(html.dataset.tema).toBeUndefined();
    expect(html.dataset.inicial).toBe('clara');
    unmount();
    expect(html.dataset.inicial).toBeUndefined();
  });

  it('os Destaques são escuros em qualquer tema, e a inicial clara não vale por cima deles', () => {
    aplicarTema('claro');
    const inicial = render(<Inicial />);
    const destaques = render(<Destaques />);
    expect(html.dataset.tema).toBe('escuro');
    expect(html.dataset.inicial).toBeUndefined();
    destaques.unmount();
    expect(html.dataset.tema).toBeUndefined();
    expect(html.dataset.inicial).toBe('clara');
    inicial.unmount();
  });
});

describe('o aparelho guarda a última escolha (só para o primeiro desenho)', () => {
  it('guarda ao escolher e pinta antes de a conta chegar; esquecer limpa a tela e o aparelho', () => {
    aplicarTema('escuro');
    expect(localStorage.getItem('escalas2gb.tema')).toBe('escuro');
    html.removeAttribute('data-tema');
    pintarTemaGuardado();
    expect(html.dataset.tema).toBe('escuro');
    esquecerTemaDoAparelho();
    expect(localStorage.getItem('escalas2gb.tema')).toBeNull();
    expect(html.dataset.tema).toBeUndefined();
  });

  it('as telas de entrada abrem claras mesmo com o Escuro guardado (a sessão acabou, ou outra pessoa usa o computador)', () => {
    localStorage.setItem('escalas2gb.tema', 'escuro');
    for (const caminho of ['/entrar', '/esqueci-a-senha', '/primeiro-acesso', '/criar-senha', '/sem-lotacao']) {
      html.removeAttribute('data-tema');
      pintarTemaGuardado(caminho);
      expect(html.dataset.tema, caminho).toBeUndefined();
    }
    pintarTemaGuardado('/grade');
    expect(html.dataset.tema).toBe('escuro');
  });

  it('um valor estranho no aparelho é ignorado', () => {
    localStorage.setItem('escalas2gb.tema', 'azul');
    pintarTemaGuardado();
    expect(html.dataset.tema).toBeUndefined();
  });
});

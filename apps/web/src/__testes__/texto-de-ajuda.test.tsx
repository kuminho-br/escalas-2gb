import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { blocosDoTexto, TextoDeAjuda } from '@/componentes/ajuda/TextoDeAjuda';

// 6.309: o texto da ajuda mostra listas numeradas, listas com traço e negrito, e nada mais. Dados fictícios.
afterEach(() => cleanup());

const mostrar = (texto: string) => render(<TextoDeAjuda texto={texto} />).container;
const blocos = (c: HTMLElement) => [...c.firstElementChild!.children].map((e) => e.tagName);

describe('o texto da ajuda com listas e negrito (6.309)', () => {
  it('numeradaViraLista: "1. a" e "2. b" formam uma lista numerada com os números escritos', () => {
    const c = mostrar('1. a\n2. b');
    const ol = c.querySelectorAll('ol');
    expect(ol).toHaveLength(1);
    const itens = ol[0]!.querySelectorAll('li');
    expect(itens).toHaveLength(2);
    expect([...itens].map((li) => li.getAttribute('value'))).toEqual(['1', '2']);
    expect([...itens].map((li) => li.textContent)).toEqual(['a', 'b']);
  });

  it('o número escrito é o que aparece: "3." e "4." não são renumerados', () => {
    const c = mostrar('3. c\n4. d');
    expect([...c.querySelectorAll('li')].map((li) => li.getAttribute('value'))).toEqual(['3', '4']);
  });

  it('tracoViraLista: "- a" e "- b" formam uma lista com marcador', () => {
    const c = mostrar('- a\n- b');
    expect(c.querySelectorAll('ol')).toHaveLength(0);
    const ul = c.querySelectorAll('ul');
    expect(ul).toHaveLength(1);
    expect([...ul[0]!.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['a', 'b']);
  });

  it('linhaComumEncerra: uma linha comum entre dois itens de traço dá duas listas e um parágrafo no meio', () => {
    const c = mostrar('- a\ntexto\n- b');
    expect(c.querySelectorAll('ul')).toHaveLength(2);
    expect(c.querySelectorAll('p')).toHaveLength(1);
    expect(c.querySelector('p')!.textContent).toBe('texto');
    expect(blocos(c)).toEqual(['UL', 'P', 'UL']);
  });

  it('uma lista do outro tipo encerra a anterior', () => {
    const c = mostrar('1. a\n- b\n2. c');
    expect(blocos(c)).toEqual(['OL', 'UL', 'OL']);
  });

  it('negrito: "um **dois** três" tem <strong>dois</strong>; "um **dois" mostra os asteriscos', () => {
    const c = mostrar('um **dois** três');
    expect(c.querySelector('strong')!.textContent).toBe('dois');
    expect(c.textContent).toBe('um dois três');
    const sem = mostrar('um **dois');
    expect(sem.querySelector('strong')).toBeNull();
    expect(sem.textContent).toContain('um **dois');
  });

  it('negritoNoItem: "1. **Cotas**: x" tem o negrito dentro do item', () => {
    const c = mostrar('1. **Cotas**: x');
    const li = c.querySelector('ol > li')!;
    expect(li.querySelector('strong')!.textContent).toBe('Cotas');
    expect(li.textContent).toBe('Cotas: x');
  });

  it('nadaMaisEInterpretado: tags, link, título e itálico aparecem como texto', () => {
    const c = mostrar('<b>x</b>\n<script>alert(1)</script>\n[x](http://a.b)\n# título\n*itálico* e _outro_');
    expect(c.querySelector('b, script, a, h1, em, i')).toBeNull();
    expect(c.textContent).toContain('<b>x</b>');
    expect(c.textContent).toContain('<script>alert(1)</script>');
    expect(c.textContent).toContain('[x](http://a.b)');
    expect(c.textContent).toContain('# título');
    expect(c.textContent).toContain('*itálico* e _outro_');
  });

  it('paragrafos: a linha em branco separa parágrafos; a quebra simples fica dentro do parágrafo', () => {
    const c = mostrar('um\ndois\n\ntrês');
    const ps = c.querySelectorAll('p');
    expect(ps).toHaveLength(2);
    expect(ps[0]!.innerHTML).toBe('um<br>dois');
    expect(ps[1]!.textContent).toBe('três');
  });

  it('o texto com \\r\\n forma as mesmas listas que com \\n', () => {
    const a = blocosDoTexto('Passos:\r\n1. um\r\n2. dois\r\n\r\n- x\r\n- y');
    const b = blocosDoTexto('Passos:\n1. um\n2. dois\n\n- x\n- y');
    expect(a).toEqual(b);
    expect(a.map((x) => x.tipo)).toEqual(['paragrafo', 'numerada', 'marcadores']);
  });

  it('uma linha com recuo depois de um item vira parágrafo depois da lista, sem sumir', () => {
    const c = mostrar('1. um\n   continua o um\n2. dois');
    expect(blocos(c)).toEqual(['OL', 'P', 'OL']);
    expect(c.querySelector('p')!.textContent).toBe('continua o um');
    expect(c.querySelectorAll('li')).toHaveLength(2);
  });

  it('asteriscos soltos nunca geram <strong> vazio nem quebram a linha', () => {
    for (const t of ['** x **', '****', '*****', 'a ** b ** c', '** **']) {
      const c = mostrar(t);
      expect(c.querySelector('strong'), t).toBeNull();
      expect(c.textContent, t).toBe(t);
    }
  });

  it('negritoNaoAtravessa: um ** com espaço antes não junta dois negritos; o **Grade** fica em negrito e nada some', () => {
    const c = mostrar('**Cotas ** e **Grade**');
    expect([...c.querySelectorAll('strong')].map((s) => s.textContent)).toEqual(['Grade']);
    expect(c.textContent).toBe('**Cotas ** e Grade');
    const outro = mostrar('um **dois e **três**');
    expect([...outro.querySelectorAll('strong')].map((s) => s.textContent)).toEqual(['três']);
    expect(outro.textContent).toBe('um **dois e três');
  });

  it('dois negritos na mesma linha, e um negrito colado na pontuação', () => {
    const c = mostrar('**um** e **dois**.');
    expect([...c.querySelectorAll('strong')].map((s) => s.textContent)).toEqual(['um', 'dois']);
    expect(c.textContent).toBe('um e dois.');
  });

  it('a linha "1. " sem conteúdo e o número sem ponto-espaço não são item', () => {
    const c = mostrar('1.\n1.a\n1. ');
    expect(c.querySelector('ol, ul')).toBeNull();
  });
});

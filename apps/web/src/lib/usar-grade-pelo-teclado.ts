// A Grade pelas setas (6.314, itens 72 e 98): o padrão "grid" da WAI-ARIA, com `tabindex` móvel. A Grade é uma parada só do Tab (a célula ativa tem `tabindex=0` e as outras `-1`), as setas andam pelas células
// (a linha dos dias e a coluna dos militares incluídas), e o resto do que a tela já fazia (o clique, o painel do dia, o resumo) segue igual.
// Nada aqui é estado do React: a célula ativa é uma referência e o foco vai direto no elemento, então andar pela Grade não redesenha a tabela (são centenas de células). As células se marcam com
// `data-gcelula` (o elemento que recebe o foco: o valor é a coluna, "militar" ou o dia) e as linhas, com `data-gl` (a identidade da linha).
import { useCallback, useLayoutEffect, useRef, type FocusEvent, type KeyboardEvent, type RefObject } from 'react';

const CELULA = '[data-gcelula]';
/** O que mora dentro de uma célula marcada que não é a própria célula (um link do cabeçalho do dia, os quadradinhos de uma célula com vários serviços) deixa de ser parada do Tab. */
const DENTRO_DA_CELULA = 'th[data-gcelula] a, th[data-gcelula] button, td[data-gcelula] a, td[data-gcelula] button, [data-gcelula][role=group] button';
/** Onde a pessoa estava na Grade: a linha, a coluna, o lugar da linha e a coluna que as setas de cima e de baixo procuram. A tela que desmonta a tabela entre dois meses guarda isto e a devolve. */
export type PosicaoNaGrade = { linha: string; coluna: string; indice: number; desejada: number };
type Posicao = PosicaoNaGrade;
type Linha = { tr: HTMLElement; celulas: HTMLElement[] };

const linhasDe = (caixa: HTMLElement): Linha[] =>
  [...caixa.querySelectorAll<HTMLElement>('tr')].map((tr) => ({ tr, celulas: [...tr.querySelectorAll<HTMLElement>(CELULA)] })).filter((l) => l.celulas.length > 0);

export function usarGradePeloTeclado(caixa: RefObject<HTMLElement | null>, o: {
  /** onde guardar a posição, se a tela quer que ela sobreviva à tabela (a troca de mês); sem isto, a posição vive e morre com a tabela */
  guardarEm?: RefObject<PosicaoNaGrade | null>;
  /** desligada, a tabela volta ao que era (cada célula uma parada do Tab): a escolha dos serviços da permuta */
  ligado: boolean;
  /** com o painel do dia (ou o da permuta) aberto, as teclas são dele: a Grade não reage */
  suspenso: boolean;
  /** com o Resumo do dia aberto, ← e → trocam de dia (é ele que as ouve) */
  setasLateraisSaoDoResumo: boolean;
  /** a coluna onde se entra na primeira vez: o dia de hoje, ou o dia 1 se hoje não está no mês */
  colunaDeEntrada: string;
}) {
  const propria = useRef<Posicao | null>(null);
  const ativa = o.guardarEm ?? propria;
  /** o foco está numa célula da Grade (e não em outro lugar da tela) */
  const dentro = useRef(false);
  /** a coluna que as setas de cima e de baixo procuram (a que a pessoa tinha antes de passar por uma linha de uma célula só) */
  const desejada = useRef(ativa.current?.desejada ?? 0);
  const noVertical = useRef(false);
  const atual = useRef(o);
  atual.current = o;

  /** A célula onde a Grade se abre: a que a pessoa deixou; sem ela (outro mês, filtro), a mais próxima; na primeira vez, o dia de hoje do primeiro militar. */
  const resolver = (linhas: Linha[]): HTMLElement | null => {
    const p = ativa.current;
    const naColuna = (l: Linha, coluna: string) => l.celulas.find((c) => c.dataset.gcelula === coluna) ?? l.celulas[Math.min(desejada.current, l.celulas.length - 1)]!;
    if (p) {
      const igual = linhas.find((l) => l.tr.dataset.gl === p.linha);
      if (igual) return igual.celulas.find((c) => c.dataset.gcelula === p.coluna) ?? naColuna(igual, atual.current.colunaDeEntrada);
      if (linhas.length) return naColuna(linhas[Math.min(p.indice, linhas.length - 1)]!, p.coluna);
    }
    const primeiroMilitar = linhas.find((l) => l.tr.hasAttribute('data-militar')) ?? linhas[0];
    return primeiroMilitar ? naColuna(primeiroMilitar, atual.current.colunaDeEntrada) : null;
  };

  const lembrar = useCallback((el: HTMLElement) => {
    const c = caixa.current;
    if (!c) return;
    const linhas = linhasDe(c);
    const i = linhas.findIndex((l) => l.celulas.includes(el));
    if (i < 0) return;
    if (!noVertical.current) desejada.current = linhas[i]!.celulas.indexOf(el);
    ativa.current = { linha: linhas[i]!.tr.dataset.gl ?? '', coluna: el.dataset.gcelula ?? '', indice: i, desejada: desejada.current };
    for (const outra of c.querySelectorAll<HTMLElement>(`${CELULA}[tabindex="0"]`)) if (outra !== el) outra.tabIndex = -1;
    el.tabIndex = 0;
  }, [caixa, ativa]);

  // depois de cada desenho: uma célula só com `tabindex=0` (a ativa) e as outras com -1; uma célula ativa que sumiu (o filtro, a busca, outro mês) passa para a mais próxima, e o foco que ia
  // se perder junto com ela vai para essa
  useLayoutEffect(() => {
    const c = caixa.current;
    if (!c) return;
    if (!o.ligado) {
      for (const el of c.querySelectorAll<HTMLElement>(`${CELULA}, ${DENTRO_DA_CELULA}`)) el.removeAttribute('tabindex');
      return;
    }
    const alvo = resolver(linhasDe(c));
    for (const el of c.querySelectorAll<HTMLElement>(CELULA)) {
      const quer = el === alvo ? 0 : -1;
      if (el.tabIndex !== quer || !el.hasAttribute('tabindex')) el.tabIndex = quer;
    }
    for (const el of c.querySelectorAll<HTMLElement>(DENTRO_DA_CELULA)) if (!el.matches(CELULA) && el.getAttribute('tabindex') !== '-1') el.tabIndex = -1;
    if (alvo && dentro.current && (!document.activeElement || document.activeElement === document.body)) {
      lembrar(alvo);
      alvo.focus({ preventScroll: true });
    }
  });

  const aoFocar = (e: FocusEvent<HTMLElement>) => {
    if (!atual.current.ligado) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>(CELULA);
    if (!el || !caixa.current?.contains(el)) return;
    dentro.current = true;
    lembrar(el);
  };
  const aoSairDoFoco = (e: FocusEvent<HTMLElement>) => {
    if (!caixa.current?.contains(e.relatedTarget as Node | null)) dentro.current = false;
  };

  const ir = (el: HTMLElement) => {
    lembrar(el);
    el.focus({ preventScroll: true });
    // a folga das partes presas (cabeçalho e coluna do militar) vem do `scroll-padding` da caixa
    el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };

  const aoTeclar = (e: KeyboardEvent<HTMLElement>) => {
    const { ligado, suspenso, setasLateraisSaoDoResumo } = atual.current;
    const c = caixa.current;
    if (!ligado || suspenso || !c || e.defaultPrevented || e.altKey || e.metaKey || e.shiftKey) return;
    const alvo = e.target as HTMLElement;
    const celula = alvo.closest<HTMLElement>(CELULA);
    if (!celula || !c.contains(celula)) return;
    const k = e.key;
    // dentro de uma célula de vários quadradinhos: ← e → andam entre eles e Esc volta à célula (Enter e Espaço são do botão); as outras setas andam pelas células, como de fora
    if (alvo !== celula && celula.getAttribute('role') === 'group') {
      const botoes = [...celula.querySelectorAll<HTMLElement>('button')];
      const de = botoes.indexOf(alvo.closest<HTMLElement>('button') as HTMLElement);
      if ((k === 'ArrowLeft' || k === 'ArrowRight') && !e.ctrlKey && de >= 0) {
        e.preventDefault();
        botoes[Math.min(botoes.length - 1, Math.max(0, de + (k === 'ArrowRight' ? 1 : -1)))]!.focus();
        return;
      }
      if (k === 'Escape') {
        e.preventDefault();
        celula.focus();
        return;
      }
    }
    // Enter e Espaço: o botão já faz o que o clique faz; a célula que não é botão abre o que há nela (o link do dia, o primeiro quadradinho de um dia com vários serviços)
    if (k === 'Enter' || k === ' ') {
      if (alvo !== celula || celula.tagName === 'BUTTON') return;
      const dentroDela = celula.querySelector<HTMLElement>('button, a');
      // sem nada para abrir, o Espaço também não rola a página
      if (!dentroDela) {
        if (k === ' ') e.preventDefault();
        return;
      }
      e.preventDefault();
      if (celula.getAttribute('role') === 'group') dentroDela.focus();
      else dentroDela.click();
      return;
    }
    const ctrl = e.ctrlKey;
    if (ctrl && k !== 'Home' && k !== 'End') return;
    if ((k === 'ArrowLeft' || k === 'ArrowRight') && setasLateraisSaoDoResumo) return;
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(k)) return;
    const linhas = linhasDe(c);
    const r = linhas.findIndex((l) => l.celulas.includes(celula));
    if (r < 0) return;
    const col = linhas[r]!.celulas.indexOf(celula);
    const ultima = linhas.length - 1;
    const noColuna = (linha: number, coluna: number) => linhas[linha]!.celulas[Math.min(coluna, linhas[linha]!.celulas.length - 1)]!;
    let destino: HTMLElement | undefined;
    let vertical = false;
    if (k === 'ArrowLeft') destino = noColuna(r, Math.max(0, col - 1));
    else if (k === 'ArrowRight') destino = noColuna(r, col + 1);
    else if (k === 'Home') destino = ctrl ? linhas[0]!.celulas[0] : noColuna(r, linhas[r]!.celulas.length > 1 ? 1 : 0);
    else if (k === 'End') destino = ctrl ? linhas[ultima]!.celulas.at(-1) : linhas[r]!.celulas.at(-1);
    else {
      vertical = true;
      let para = r;
      if (k === 'ArrowUp') para = r - 1;
      else if (k === 'ArrowDown') para = r + 1;
      else {
        // uma tela de militares: as linhas que cabem à vista, abaixo do cabeçalho
        const exemplo = c.querySelector<HTMLElement>('tr[data-militar]');
        const altura = exemplo?.offsetHeight || 44;
        const cabecalho = c.querySelector('thead')?.getBoundingClientRect().height ?? 0;
        const tela = Math.max(1, Math.floor((c.clientHeight - cabecalho) / altura));
        para = k === 'PageUp' ? r - tela : r + tela;
      }
      destino = noColuna(Math.min(ultima, Math.max(0, para)), desejada.current);
    }
    e.preventDefault();
    if (!destino) return;
    noVertical.current = vertical;
    ir(destino);
    noVertical.current = false;
  };

  return { aoTeclar, aoFocar, aoSairDoFoco };
}

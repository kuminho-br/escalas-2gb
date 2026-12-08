// Os movimentos que o CSS não faz sozinho (6.140.3): as partículas, as pontas que cruzam, o voo da resposta escolhida e o meio segundo do "Enviando…". Nada roda para quem pede menos movimento,
// e nada fica preso: o que é criado fora da tela do React sai por tempo, mesmo que a animação não avise.

export const calmo = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const pausa = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, calmo() ? 0 : ms));

/** O envio diz "Enviando…" por pelo menos meio segundo; a falha não espera. */
export const comPeso = <T,>(pedido: Promise<T>): Promise<T> => (calmo() ? pedido : Promise.all([pedido, pausa(500)]).then(([x]) => x));

const CURVA = 'cubic-bezier(.2,.9,.25,1)';

/** Um estouro curto de partículas a partir de um elemento, nas cores dadas (a primeira é a do serviço). Fica fixo na janela, para não criar rolagem. */
export function confete(origem: Element | null | undefined, cores: string[]): void {
  if (!origem || calmo()) return;
  const r = origem.getBoundingClientRect();
  for (let i = 0; i < 14; i++) {
    const p = document.createElement('i');
    p.className = 'me-part';
    p.setAttribute('aria-hidden', 'true');
    p.style.left = `${r.left + r.width / 2}px`;
    p.style.top = `${r.top + r.height / 2}px`;
    p.style.background = cores[i % cores.length]!;
    document.body.appendChild(p);
    const angulo = Math.random() * Math.PI * 2;
    const longe = 36 + Math.random() * 64;
    p.animate?.(
      [
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(angulo) * longe}px), calc(-50% + ${Math.sin(angulo) * longe - 28}px)) scale(.35) rotate(${Math.round(Math.random() * 360)}deg)`, opacity: 0 },
      ],
      { duration: 520 + Math.random() * 260, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' },
    );
    setTimeout(() => p.remove(), 800);
  }
}

export const coresDaFesta = (doServico: string): string[] => [doServico, 'var(--color-aprovado)', 'var(--color-vinho)', 'var(--color-ambar)'];

/** As duas pontas da troca cruzam: cada uma parte do lugar da outra e volta ao seu. */
export function cruzar(cartao: Element | null): void {
  if (!cartao || calmo()) return;
  const [a, b] = cartao.querySelectorAll<HTMLElement>('.me-ponta');
  if (!a?.animate || !b) return;
  const ra = a.getBoundingClientRect();
  const rb = b.getBoundingClientRect();
  const como = { duration: 540, easing: CURVA };
  a.animate([{ transform: `translate(${rb.left - ra.left}px, ${rb.top - ra.top}px)` }, { transform: 'none' }], como);
  b.animate([{ transform: `translate(${ra.left - rb.left}px, ${ra.top - rb.top}px)` }, { transform: 'none' }], como);
}

/** Uma cópia do que estava em `de` voa até `para`. Devolve como desistir do voo (a tela fechou no meio). */
export function voar(de: DOMRect, conteudo: Node, para: HTMLElement, fim: () => void): () => void {
  if (calmo()) {
    fim();
    return () => {};
  }
  const ate = para.getBoundingClientRect();
  const v = document.createElement('div');
  v.className = 'me-voo';
  v.setAttribute('aria-hidden', 'true');
  v.appendChild(conteudo);
  const caixa = (r: DOMRect) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  Object.assign(v.style, caixa(de));
  document.body.appendChild(v);
  let acabou = false;
  const sair = () => {
    acabou = true;
    clearTimeout(reserva);
    v.remove();
  };
  const acabar = () => {
    if (acabou) return;
    sair();
    fim();
  };
  // anima a caixa, e não a escala, para o texto não esticar no caminho
  const animacao = v.animate?.([{ ...caixa(de), opacity: 1 }, { ...caixa(ate), opacity: 0.85 }], { duration: 480, easing: CURVA, fill: 'forwards' });
  const reserva = setTimeout(acabar, 700);
  if (animacao) animacao.onfinish = acabar;
  return sair;
}

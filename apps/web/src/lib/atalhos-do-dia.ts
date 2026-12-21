import { useEffect, useRef } from 'react';

// 6.287 (item 246): os atalhos de teclado do Efetivo do dia. ← e → trocam o dia e o Espaço abre o calendário. Valem só quando a tecla não é de outra coisa: campo de texto, janela aberta, placa pega,
// lista com setas próprias (a área que rola de lado, um menu, as abas) e, no Espaço, qualquer elemento que já o usa (um botão, um link).

type Atalhos = { anterior(): void; seguinte(): void; abrirCalendario(): void; desligado: boolean };

const EDITAVEL = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';
const COM_SETAS_PROPRIAS = '[data-rola-de-lado], [role=menu], [role=menubar], [role=listbox], [role=tablist], [role=radiogroup], [role=slider], [role=spinbutton]';
/** A janela de ajuda (`data-ajuda`) não conta: ela não é modal, e a tela segue usável com ela aberta. */
const JANELA_ABERTA = '[role=dialog]:not([data-ajuda]), [role=alertdialog], [aria-modal=true]';
/** Onde o foco "não está em nada": o Espaço só abre o calendário daí (ou da área principal da página). */
const SEM_FOCO = 'body, html, main, [role=main]';

export function useAtalhosDoDia(atalhos: Atalhos): void {
  const atual = useRef(atalhos);
  atual.current = atalhos;
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      const seta = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
      const espaco = e.key === ' ' || e.code === 'Space';
      if (!seta && !espaco) return;
      const a = atual.current;
      if (a.desligado) return;
      const alvo = e.target instanceof Element ? e.target : null;
      if (alvo?.closest(EDITAVEL)) return;
      if (document.querySelector(JANELA_ABERTA)) return;
      if (seta) {
        if (alvo?.closest(COM_SETAS_PROPRIAS)) return;
        e.preventDefault();
        if (e.key === 'ArrowLeft') a.anterior();
        else a.seguinte();
        return;
      }
      if (alvo && !alvo.matches(SEM_FOCO)) return;
      e.preventDefault();
      a.abrirCalendario();
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, []);
}

/**
 * Abre o calendário do campo de data. Não foca o campo: ele é invisível, e com o foco nele as setas andariam pelo dia, pelo mês e pelo ano dele, sem nada aparecer; o `keydown` e o clique já dão
 * ao navegador a permissão de abrir. Só o navegador que não deixa abrir (sem permissão, ou sem `showPicker`) fica com o campo focado.
 */
export function abrirOCalendario(campo: HTMLInputElement | null): void {
  if (!campo) return;
  try {
    if (typeof campo.showPicker === 'function') {
      campo.showPicker();
      return;
    }
  } catch {
    // sem permissão para abrir o calendário: o campo focado, abaixo, basta
  }
  campo.focus();
}

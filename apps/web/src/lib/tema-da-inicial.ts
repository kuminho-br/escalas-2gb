import { useLayoutEffect, useSyncExternalStore } from 'react';
import { Tema } from 'contratos';

/**
 * O tema da tela (6.102.1, 6.208, 6.208.1). O que vale é o da conta: "padrao" (a tela inicial escura e o resto claro), "claro" (tudo claro, a tela inicial também) e "escuro" (tudo escuro). Três coisas pedem
 * o escuro: a escolha "Escuro", as telas que são sempre escuras (os Destaques) e a tela inicial no Padrão, enquanto estão montadas. No Claro a tela inicial leva `data-inicial="clara"`, que liga as
 * cores claras dela (estilo-inicio-v5.css) só enquanto ela está montada. Os atributos vão no `<html>`, para valer também nas janelas que abrem por cima.
 *
 * O aparelho guarda a última escolha só para o primeiro desenho (a conta ainda não respondeu): quem escolheu Escuro não vê um instante de tela clara ao recarregar. O que vale é sempre o da conta.
 */
const CHAVE_DO_APARELHO = 'escalas2gb.tema';
let daConta: Tema = 'padrao';
let naInicial = 0;
let sempreEscuras = 0;
const ouvintes = new Set<() => void>();

function pintar(): void {
  const el = document.documentElement;
  const escuro = daConta === 'escuro' || sempreEscuras > 0 || (naInicial > 0 && daConta !== 'claro');
  if (escuro) el.dataset.tema = 'escuro';
  else delete el.dataset.tema;
  if (!escuro && naInicial > 0 && daConta === 'claro') el.dataset.inicial = 'clara';
  else delete el.dataset.inicial;
}

function avisar(): void {
  ouvintes.forEach((f) => f());
}

function guardarNoAparelho(tema: Tema): void {
  try {
    localStorage.setItem(CHAVE_DO_APARELHO, tema);
  } catch {
    // sem armazenamento (navegação privada cheia): só perde o primeiro desenho
  }
}

/** Aplica o tema da conta (ao entrar, ao escolher nas Preferências e ao voltar de uma gravação recusada) e o guarda no aparelho. */
export function aplicarTema(tema: Tema): void {
  daConta = tema;
  guardarNoAparelho(tema);
  pintar();
  avisar();
}

/** As telas de entrada abrem sempre claras: nelas ninguém entrou, e o aparelho pode ser de outra pessoa ou a sessão ter acabado. */
const TELAS_DE_ENTRADA = new Set(['/entrar', '/esqueci-a-senha', '/primeiro-acesso', '/criar-senha', '/sem-lotacao']);

/** No primeiro desenho, antes de o React montar: pinta o tema que este aparelho guardou (menos nas telas de entrada). Valor que não é um tema é ignorado. */
export function pintarTemaGuardado(caminho: string = window.location.pathname): void {
  if (TELAS_DE_ENTRADA.has(caminho.replace(/\/+$/, '') || '/')) return;
  let guardado: string | null = null;
  try {
    guardado = localStorage.getItem(CHAVE_DO_APARELHO);
  } catch {
    // sem armazenamento
  }
  const tema = Tema.safeParse(guardado);
  if (!tema.success) return;
  daConta = tema.data;
  pintar();
  avisar();
}

/** Sai do site (ou a sessão acabou): a tela volta ao claro e o aparelho esquece, para a entrada abrir clara. */
export function esquecerTemaDoAparelho(): void {
  try {
    localStorage.removeItem(CHAVE_DO_APARELHO);
  } catch {
    // sem armazenamento
  }
  daConta = 'padrao';
  pintar();
  avisar();
}

const assinar = (f: () => void) => {
  ouvintes.add(f);
  return () => void ouvintes.delete(f);
};

/** O tema que está valendo para a conta, para marcar a opção nas Preferências. */
export function useTemaDaConta(): Tema {
  return useSyncExternalStore(assinar, () => daConta, () => 'padrao');
}

/** A tela inicial: escura no Padrão e no Escuro, clara no Claro. */
export function usarTemaDaInicial(): void {
  // antes da primeira pintura, para a tela não nascer de um jeito e mudar
  useLayoutEffect(() => {
    naInicial += 1;
    pintar();
    return () => {
      naInicial -= 1;
      pintar();
    };
  }, []);
}

/** As telas que são escuras em qualquer tema: os Destaques. */
export function usarSempreEscuro(): void {
  useLayoutEffect(() => {
    sempreEscuras += 1;
    pintar();
    return () => {
      sempreEscuras -= 1;
      pintar();
    };
  }, []);
}

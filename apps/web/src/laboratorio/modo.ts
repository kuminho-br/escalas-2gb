// O modo Laboratório do site (6.59). Vive na ABA (`sessionStorage`): duas abas, uma no real e outra no Laboratório, não se misturam, e uma aba nova abre sempre no real.
// É o `cliente.ts` quem decide o endereço de todo pedido: com o modo ligado, o pedido vai para `/api/lab/…` e leva o cabeçalho do Laboratório.
import { LABORATORIO_ABERTO } from 'contratos';

const CHAVE = 'laboratorio:modo';
const CHAVE_DA_CONTA = 'laboratorio:conta';
const EVENTO = 'laboratorio:modo-mudou';
export const CABECALHO = 'x-laboratorio';

// O Laboratório está aberto? Vale `LABORATORIO_ABERTO` (contratos, 6.213); só os testes o trocam (`definirLaboratorioAberto`), para os dos dois estados.
let aberto = LABORATORIO_ABERTO;
export const laboratorioAberto = () => aberto;
export const definirLaboratorioAberto = (v: boolean) => { aberto = v; };

export function emLaboratorio(): boolean {
  try {
    if (!aberto) {
      // fechado: quem tinha o modo guardado na aba volta ao real (a conta guardada também sai)
      if (sessionStorage.getItem(CHAVE) !== null) sessionStorage.removeItem(CHAVE);
      if (sessionStorage.getItem(CHAVE_DA_CONTA) !== null) sessionStorage.removeItem(CHAVE_DA_CONTA);
      return false;
    }
    return sessionStorage.getItem(CHAVE) === '1';
  } catch {
    return false;
  }
}

function mudar(ligado: boolean) {
  try {
    if (ligado) sessionStorage.setItem(CHAVE, '1');
    else sessionStorage.removeItem(CHAVE);
  } catch {
    // sem armazenamento da aba (modo privado restrito): o modo não liga, e a pessoa continua no real
  }
  window.dispatchEvent(new Event(EVENTO));
}

// a conta real de quem está no Laboratório (6.188): lá dentro o `eu` é o do perfil de teste, e o que é da pessoa (as últimas pesquisas, o "Sair") precisa dela
export function contaDoLaboratorio(): string | null {
  try {
    return sessionStorage.getItem(CHAVE_DA_CONTA);
  } catch {
    return null;
  }
}

/** Liga o modo. `contaReal`: só ao vir do real; ao trocar de perfil fica a que já está. */
export const entrarNoModo = (contaReal?: string) => {
  if (!aberto) return;
  try {
    if (contaReal) sessionStorage.setItem(CHAVE_DA_CONTA, contaReal);
  } catch {
    // sem armazenamento da aba: o modo também não liga
  }
  mudar(true);
};
export const sairDoModo = () => {
  try {
    sessionStorage.removeItem(CHAVE_DA_CONTA);
  } catch {
    // sem armazenamento da aba
  }
  mudar(false);
};

/** Quem avisa o React quando o modo muda (`useSyncExternalStore`). */
export function aoMudarModo(f: () => void): () => void {
  window.addEventListener(EVENTO, f);
  return () => window.removeEventListener(EVENTO, f);
}

/** As rotas do Laboratório no REAL (escolher o perfil, ver o perfil em uso, sair, recomeçar) e o login nunca ganham o prefixo, nem em modo Laboratório. */
// a situação do sistema (o rodapé, 6.102.1) é a do real: o espelho não tem essa rota. Os acessos a cada carta (6.102.2), os links úteis (6.102.3) e as preferências da conta (6.102.9) também: são da pessoa, não do dado de teste
const DO_REAL = ['/api/laboratorio', '/api/auth', '/api/acesso', '/api/saude', '/api/eu/acessos', '/api/eu/links', '/api/eu/preferencias'];

/** O endereço do pedido: em modo Laboratório, `/api/x` vira `/api/lab/x`; fora do modo (e nas rotas do real), igual. */
export function caminhoDoModo(caminho: string): string {
  if (!emLaboratorio() || !caminho.startsWith('/api/') || caminho.startsWith('/api/lab/')) return caminho;
  if (DO_REAL.some((r) => caminho === r || caminho.startsWith(`${r}/`))) return caminho;
  return `/api/lab/${caminho.slice('/api/'.length)}`;
}

/** O cabeçalho que marca o pedido como do Laboratório: só nos pedidos que foram para `/api/lab/`. */
export function cabecalhosDoModo(caminhoFinal: string): Record<string, string> {
  return caminhoFinal.startsWith('/api/lab/') ? { [CABECALHO]: '1' } : {};
}

// o Laboratório acabou por trás (a aba voltou ao real sem a pessoa pedir): a tela inicial diz isso uma vez
let encerrado = false;
export const marcarEncerrado = () => { encerrado = true; };
export function consumirEncerrado(): boolean {
  const foi = encerrado;
  encerrado = false;
  return foi;
}

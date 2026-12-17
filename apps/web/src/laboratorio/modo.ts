// O modo Laboratório do site (6.59). Vive na ABA (`sessionStorage`): duas abas, uma no real e outra no Laboratório, não se misturam, e uma aba nova abre sempre no real.
// É o `cliente.ts` quem decide o endereço de todo pedido: com o modo ligado, o pedido vai para `/api/lab/…` e leva o cabeçalho do Laboratório.
// 6.244.2: o mesmo modo serve ao módulo em desenvolvimento. A segunda chave da aba (`laboratorio:modulo`) diz em que módulo a aba está; com ela, o modo vale só dentro das rotas do módulo
// (`useModoDoModulo` e o `_app` tiram a aba do modo ao sair delas). Sem ela, o modo é o do Laboratório inteiro, que vale para o site todo.
import type { IdDoModuloComSituacao } from 'contratos';

const CHAVE = 'laboratorio:modo';
const CHAVE_DO_MODULO = 'laboratorio:modulo';
const CHAVE_DA_CONTA = 'laboratorio:conta';
const EVENTO = 'laboratorio:modo-mudou';
export const CABECALHO = 'x-laboratorio';

/** A aba usa o espelho (os dados de teste), seja no Laboratório inteiro ou num módulo em desenvolvimento? */
export function emLaboratorio(): boolean {
  try {
    return sessionStorage.getItem(CHAVE) === '1';
  } catch {
    return false;
  }
}

/** O módulo em desenvolvimento em que a aba está testando; `null` fora do modo, ou no Laboratório inteiro. */
export function moduloEmTeste(): IdDoModuloComSituacao | null {
  try {
    if (sessionStorage.getItem(CHAVE) !== '1') return null;
    return (sessionStorage.getItem(CHAVE_DO_MODULO) as IdDoModuloComSituacao | null) || null;
  } catch {
    return null;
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

function ligar(contaReal: string | undefined, modulo: IdDoModuloComSituacao | null) {
  try {
    if (contaReal) sessionStorage.setItem(CHAVE_DA_CONTA, contaReal);
    if (modulo) sessionStorage.setItem(CHAVE_DO_MODULO, modulo);
    else sessionStorage.removeItem(CHAVE_DO_MODULO);
  } catch {
    // sem armazenamento da aba: o modo também não liga
  }
  mudar(true);
}

/** Liga o modo do Laboratório inteiro. `contaReal`: só ao vir do real; ao trocar de perfil fica a que já está. */
export const entrarNoModo = (contaReal?: string) => ligar(contaReal, null);
/** Liga o modo preso a um módulo em desenvolvimento (6.244.2): os pedidos vão ao espelho, e a aba sai do modo ao deixar as rotas do módulo. */
export const entrarNoModulo = (modulo: IdDoModuloComSituacao, contaReal?: string) => ligar(contaReal, modulo);
// a aba saiu do modo de um módulo há pouco: a tela que saía ainda pode pedir ao real o que era do módulo, e o 404 desse pedido atrasado não é um `eu` velho (o `cliente.ts` o ignora nesta janela)
let saiuDoModuloAte = 0;
const JANELA_DA_SAIDA_MS = 3_000;
export const saiuDoModuloHaPouco = (): boolean => Date.now() < saiuDoModuloAte;
/** Só os testes: cada um começa sem a janela de um teste anterior. */
export const esquecerASaidaDoModulo = (): void => { saiuDoModuloAte = 0; };

export const sairDoModo = () => {
  try {
    if (sessionStorage.getItem(CHAVE_DO_MODULO)) saiuDoModuloAte = Date.now() + JANELA_DA_SAIDA_MS;
    sessionStorage.removeItem(CHAVE_DA_CONTA);
    sessionStorage.removeItem(CHAVE_DO_MODULO);
  } catch {
    // sem armazenamento da aba
  }
  mudar(false);
};

/** Sai do modo preso ao módulo: volta à conta de verdade (o mesmo que `sairDoModo`). A lembrança do perfil de teste fica no servidor, e não é apagada. */
export const sairDoModulo = sairDoModo;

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

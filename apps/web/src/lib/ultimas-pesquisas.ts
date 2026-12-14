// As últimas pesquisas da tela inicial (6.102.8): o texto buscado quando a pessoa escolhe um resultado. Ficam no navegador, por conta, até 4, a mais recente primeiro; as do Laboratório são uma
// lista à parte, e sair da conta apaga as duas (6.188). Sem acesso ao armazenamento (janela privada, cota cheia), nada se guarda e a linha some: nada aqui lança erro.
import { contaDoLaboratorio, emLaboratorio } from '@/laboratorio/modo';
import { normalizarBusca } from '@/lib/texto';

const MAXIMO = 4;
/** Um texto comprido demais não cabe num atalho nem diz mais do que o começo dele. */
const LETRAS = 80;
const doReal = (contaId: string) => `busca-da-inicial:${contaId}`;
const doLaboratorio = (contaId: string) => `busca-da-inicial:lab:${contaId}`;
// no Laboratório quem chega é o perfil de teste: a lista é da conta real que está na aba
const chaveDa = (contaId: string) => (emLaboratorio() ? doLaboratorio(contaDoLaboratorio() ?? contaId) : doReal(contaId));

/** Sair da conta (6.188): apaga as duas listas dela. As das outras contas deste navegador ficam. */
export function esquecerPesquisas(contaId: string): void {
  try {
    window.localStorage.removeItem(doReal(contaId));
    window.localStorage.removeItem(doLaboratorio(contaId));
  } catch {
    // sem armazenamento: não há o que apagar
  }
}

/** Os textos guardados da conta, do mais recente para o mais antigo (no máximo 4); `[]` se não há nada, se o que está guardado não é uma lista de textos ou se o navegador recusa o acesso. */
export function lerUltimas(contaId: string): string[] {
  try {
    const guardado: unknown = JSON.parse(window.localStorage.getItem(chaveDa(contaId)) ?? 'null');
    return Array.isArray(guardado) ? guardado.filter((t): t is string => typeof t === 'string' && t.trim() !== '').slice(0, MAXIMO) : [];
  } catch {
    return [];
  }
}

/** Põe o texto no começo da lista da conta: sem os espaços das pontas, sem repetir (a caixa e o acento não contam) e só os 4 mais recentes. Texto vazio não entra. */
export function guardarPesquisa(contaId: string, texto: string): void {
  const novo = texto.trim().slice(0, LETRAS).trim();
  if (!novo) return;
  try {
    const restantes = lerUltimas(contaId).filter((t) => normalizarBusca(t) !== normalizarBusca(novo));
    window.localStorage.setItem(chaveDa(contaId), JSON.stringify([novo, ...restantes].slice(0, MAXIMO)));
  } catch {
    // sem armazenamento: a pesquisa só não é lembrada
  }
}

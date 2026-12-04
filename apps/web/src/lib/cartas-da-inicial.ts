// As cartas do mosaico da tela inicial (6.102.1): quais aparecem, em que ordem e de que tamanho. Puro: a busca da tela inicial filtra esta mesma lista.
import type { CartaContada } from 'contratos';
import { ehAdministrador, type Eu } from '@/api/eu';
import { MODULOS, type IdModulo, type Modulo } from '@/lib/modulos';

export type TamanhoDaCarta = 'grande' | 'largo' | 'normal';
export type Carta = { modulo: Modulo | 'laboratorio' | 'retornos'; tamanho: TamanhoDaCarta; /** os acessos da pessoa nos últimos 30 dias; 0 sem registro */ acessos: number };

/** A ordem padrão: primeiro as cartas da função. Vale entre cartas com o mesmo uso e para as sem nenhum acesso. */
const ORDEM: IdModulo[] = ['escalas', 'peculio', 'estrutura', 'visualizacao', 'minha-ficha', 'instrucoes', 'quiz', 'peculio-digital', 'configuracoes'];

/**
 * As cartas que a pessoa vê, da mais usada nos últimos 30 dias para a menos usada (6.102.2); sem os acessos, na ordem padrão. Os Retornos são do administrador e o Laboratório vem
 * sempre no fim; dentro do Laboratório nenhum dos dois aparece.
 */
export function cartasDaInicial(eu: Eu, emLaboratorio: boolean, acessos: Partial<Record<CartaContada, number>> = {}): Carta[] {
  // o quiz não conta acessos (6.118)
  const usos = (m: Modulo) => (m.id === 'quiz' ? 0 : (acessos[m.id] ?? 0));
  // a ordenação é estável: o empate (e quem não tem acesso) segue a ordem padrão
  const modulos: Carta['modulo'][] = ORDEM.map((id) => MODULOS.find((m) => m.id === id)!).filter((m) => (m.naInicial ? m.naInicial(eu) : m.ve(eu))).sort((a, b) => usos(b) - usos(a));
  if (!emLaboratorio && ehAdministrador(eu)) modulos.push('retornos');
  if (!emLaboratorio) modulos.push('laboratorio');
  // o tamanho vem da posição: a primeira é grande, a segunda e a terceira são largas
  return modulos.map((modulo, i) => ({ modulo, tamanho: i === 0 ? 'grande' : i < 3 ? 'largo' : 'normal', acessos: typeof modulo === 'string' ? 0 : usos(modulo) }));
}

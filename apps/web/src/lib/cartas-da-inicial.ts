// As cartas do mosaico da tela inicial (6.102.1): quais aparecem, em que ordem e de que tamanho. Puro: a busca da tela inicial filtra esta mesma lista.
import type { CartaContada } from 'contratos';
import type { EstadoDaCartaDaEnquete } from '@/api/enquete';
import { ehAdministrador, temAssunto, type Eu } from '@/api/eu';
import { MODULOS, type IdModulo, type Modulo } from '@/lib/modulos';

export type TamanhoDaCarta = 'grande' | 'largo' | 'normal';
const TAMANHO_DA_ENQUETE: Record<EstadoDaCartaDaEnquete, TamanhoDaCarta> = { pendente: 'grande', votado: 'normal', oficial: 'largo' };
export type Carta = { modulo: Modulo | 'laboratorio' | 'retornos' | 'enquete'; tamanho: TamanhoDaCarta; /** os acessos da pessoa nos últimos 30 dias; 0 sem registro */ acessos: number };

/** A ordem padrão: primeiro as cartas da função. Vale entre cartas com o mesmo uso e para as sem nenhum acesso. */
const ORDEM: IdModulo[] = ['escalas', 'peculio', 'estrutura', 'visualizacao', 'meu-voluntariado', 'minha-ficha', 'instrucoes', 'quiz', 'configuracoes'];
/** Para quem não cuida do Pecúlio, a carta dele não é da função: fica depois do que é da pessoa, antes das Configurações. */
const ordemDe = (eu: Eu): IdModulo[] => (temAssunto(eu, 'peculio') ? ORDEM : ORDEM.filter((id) => id !== 'peculio').flatMap((id) => (id === 'configuracoes' ? ['peculio' as const, id] : [id])));

/**
 * As cartas que a pessoa vê, da mais usada nos últimos 30 dias para a menos usada (6.102.2); sem os acessos, na ordem padrão. Os Retornos são do administrador e o Laboratório vem
 * sempre no fim; dentro do Laboratório nenhum dos dois aparece. A enquete dos destaques (6.122) entra em primeiro: grande enquanto o voto está pendente (a que era grande vira larga), pequena
 * depois do voto e larga para o oficial; no Laboratório, nunca.
 */
export function cartasDaInicial(eu: Eu, emLaboratorio: boolean, acessos: Partial<Record<CartaContada, number>> = {}, enquete: EstadoDaCartaDaEnquete | null = null): Carta[] {
  // o quiz não conta acessos (6.118)
  const usos = (m: Modulo) => (m.id === 'quiz' ? 0 : (acessos[m.id] ?? 0));
  // a ordenação é estável: o empate (e quem não tem acesso) segue a ordem padrão
  const modulos: Carta['modulo'][] = ordemDe(eu).map((id) => MODULOS.find((m) => m.id === id)!).filter((m) => m.ve(eu)).sort((a, b) => usos(b) - usos(a));
  if (!emLaboratorio && ehAdministrador(eu)) modulos.push('retornos');
  if (!emLaboratorio) modulos.push('laboratorio');
  // o tamanho vem da posição: a primeira é grande, a segunda e a terceira são largas
  const cartas: Carta[] = modulos.map((modulo, i) => ({ modulo, tamanho: i === 0 ? 'grande' : i < 3 ? 'largo' : 'normal', acessos: typeof modulo === 'string' ? 0 : usos(modulo) }));
  if (!enquete || emLaboratorio) return cartas;
  const daEnquete: Carta = { modulo: 'enquete', tamanho: TAMANHO_DA_ENQUETE[enquete], acessos: 0 };
  return [daEnquete, ...cartas.map((c) => (enquete === 'pendente' && c.tamanho === 'grande' ? { ...c, tamanho: 'largo' as const } : c))];
}

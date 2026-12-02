// As cartas do mosaico da tela inicial (6.102.1): quais aparecem, em que ordem e de que tamanho. Puro: a busca da tela inicial filtra esta mesma lista.
import { ehAdministrador, type Eu } from '@/api/eu';
import { MODULOS, type IdModulo, type Modulo } from '@/lib/modulos';

export type TamanhoDaCarta = 'grande' | 'largo' | 'normal';
export type Carta = { modulo: Modulo | 'laboratorio' | 'retornos'; tamanho: TamanhoDaCarta };

/** A ordem padrão: primeiro as cartas da função. A parte 2 da tela inicial troca esta ordem pela do uso. */
const ORDEM: IdModulo[] = ['escalas', 'peculio', 'estrutura', 'visualizacao', 'minha-ficha', 'instrucoes', 'peculio-digital', 'configuracoes'];

/** As cartas que a pessoa vê. Os Retornos são do administrador e o Laboratório vem sempre no fim; dentro do Laboratório nenhum dos dois aparece. */
export function cartasDaInicial(eu: Eu, emLaboratorio: boolean): Carta[] {
  const modulos: Carta['modulo'][] = ORDEM.map((id) => MODULOS.find((m) => m.id === id)!).filter((m) => (m.naInicial ? m.naInicial(eu) : m.ve(eu)));
  if (!emLaboratorio && ehAdministrador(eu)) modulos.push('retornos');
  if (!emLaboratorio) modulos.push('laboratorio');
  // o tamanho vem da posição: a primeira é grande, a segunda e a terceira são largas
  return modulos.map((modulo, i) => ({ modulo, tamanho: i === 0 ? 'grande' : i < 3 ? 'largo' : 'normal' }));
}

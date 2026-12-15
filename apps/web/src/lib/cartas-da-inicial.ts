// As cartas do mosaico da tela inicial (6.102.1): quais aparecem, em que ordem e de que tamanho. Puro: a busca da tela inicial filtra esta mesma lista.
import type { CartaContada, ModuloEmEvidencia } from 'contratos';
import type { EstadoDaCartaDaEnquete } from '@/api/enquete';
import { ehAdministrador, temAssunto, type Eu } from '@/api/eu';
import { laboratorioAberto } from '@/laboratorio/modo';
import { MODULOS, type IdModulo, type Modulo } from '@/lib/modulos';

export type TamanhoDaCarta = 'grande' | 'largo' | 'normal';
const TAMANHO_DA_ENQUETE: Record<EstadoDaCartaDaEnquete, TamanhoDaCarta> = { pendente: 'grande', votado: 'normal', oficial: 'largo' };
export type Carta = {
  modulo: Modulo | 'laboratorio' | 'retornos' | 'enquete';
  tamanho: TamanhoDaCarta;
  /** os acessos da pessoa nos últimos 30 dias; 0 sem registro */
  acessos: number;
  /** 6.183: o módulo está em evidência até este dia (`aaaa-mm-dd`, inclusive): o bloco pega fogo e leva o selo */
  emEvidenciaAte?: string;
};
/** O que a carta precisa saber de uma evidência (6.183). */
export type EvidenciaDaCarta = Pick<ModuloEmEvidencia, 'modulo' | 'ate'>;

/** A ordem padrão: primeiro as cartas da função. Vale entre cartas com o mesmo uso e para as sem nenhum acesso. */
const ORDEM: IdModulo[] = ['escalas', 'peculio', 'estrutura', 'visualizacao', 'meu-voluntariado', 'minha-ficha', 'instrucoes', 'quiz', 'ocorrencias', 'configuracoes'];
/** Para quem não cuida do Pecúlio, a carta dele não é da função: fica depois do que é da pessoa, antes das Configurações. */
const ordemDe = (eu: Eu): IdModulo[] => (temAssunto(eu, 'peculio') ? ORDEM : ORDEM.filter((id) => id !== 'peculio').flatMap((id) => (id === 'configuracoes' ? ['peculio' as const, id] : [id])));

/**
 * As cartas que a pessoa vê, da mais usada nos últimos 30 dias para a menos usada (6.102.2); sem os acessos, na ordem padrão. Os Retornos são do administrador e o Laboratório vem
 * sempre no fim; dentro do Laboratório nenhum dos dois aparece. A enquete dos destaques (6.122) entra em primeiro: grande enquanto o voto está pendente (a que era grande vira larga), pequena
 * depois do voto e larga para o oficial; no Laboratório, nunca.
 * 6.183: os módulos em evidência (`evidencias`, as vigentes da unidade de trabalho) vão antes dos blocos do uso, todos grandes e pegando fogo, desde que a pessoa veja o módulo; o primeiro do uso continua grande
 * (a regra da enquete pendente, que rebaixa a grande de hoje para larga, segue valendo, e a carta da enquete vem antes de todas). Missões e Publicações não têm bloco: ficam com as colunas. No Laboratório, sem evidência.
 */
export function cartasDaInicial(eu: Eu, emLaboratorio: boolean, acessos: Partial<Record<CartaContada, number>> = {}, enquete: EstadoDaCartaDaEnquete | null = null, evidencias: EvidenciaDaCarta[] = []): Carta[] {
  // o quiz não conta acessos (6.118), nem as Ocorrências (ainda não estão na lista do banco)
  const usos = (m: Modulo) => (m.id === 'quiz' || m.id === 'ocorrencias' ? 0 : (acessos[m.id] ?? 0));
  // a ordenação é estável: o empate (e quem não tem acesso) segue a ordem padrão
  const modulos: Carta['modulo'][] = ordemDe(eu).map((id) => MODULOS.find((m) => m.id === id)!).filter((m) => m.ve(eu)).sort((a, b) => usos(b) - usos(a));
  if (!emLaboratorio && ehAdministrador(eu)) modulos.push('retornos');
  // fechado (6.213), a carta do Laboratório não existe; reabrir é a constante `LABORATORIO_ABERTO`
  if (!emLaboratorio && laboratorioAberto()) modulos.push('laboratorio');
  const idDe = (m: Carta['modulo']) => (typeof m === 'string' ? m : m.id);
  // a evidência: só o que a pessoa vê, uma vez cada, na ordem em que o servidor mandou; sai do uso, e não conta para o tamanho dele
  const ateDe = new Map(emLaboratorio ? [] : evidencias.map((e) => [e.modulo as string, e.ate] as const));
  const emEvidencia = [...ateDe.keys()].flatMap((id) => modulos.filter((m) => idDe(m) === id));
  const doUso = modulos.filter((m) => !ateDe.has(idDe(m)));
  const daEvidencia: Carta[] = emEvidencia.map((modulo) => ({ modulo, tamanho: 'grande', acessos: typeof modulo === 'string' ? 0 : usos(modulo), emEvidenciaAte: ateDe.get(idDe(modulo)) }));
  // o tamanho vem da posição: a primeira é grande, a segunda e a terceira são largas
  const cartas: Carta[] = doUso.map((modulo, i) => ({ modulo, tamanho: i === 0 ? 'grande' : i < 3 ? 'largo' : 'normal', acessos: typeof modulo === 'string' ? 0 : usos(modulo) }));
  if (!enquete || emLaboratorio) return [...daEvidencia, ...cartas];
  const daEnquete: Carta = { modulo: 'enquete', tamanho: TAMANHO_DA_ENQUETE[enquete], acessos: 0 };
  return [daEnquete, ...daEvidencia, ...cartas.map((c) => (enquete === 'pendente' && c.tamanho === 'grande' ? { ...c, tamanho: 'largo' as const } : c))];
}

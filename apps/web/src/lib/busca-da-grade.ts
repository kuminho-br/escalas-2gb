import { Data, Mes } from 'contratos';
import { normalizarBusca } from './texto';

/** Os parâmetros do endereço da Grade geral. */
export type BuscaDaGrade = { mes?: string; equipes?: string[]; busca?: string; /** a segunda caixa, "Buscar outro militar" (6.97): soma com a primeira */ busca2?: string; militar?: string; dia?: string; /** a unidade da linha escolhida, quando é uma de baixo (6.111) */ linha?: string; ficha?: string; esconderAfastados?: boolean; cheia?: boolean };

/** `equipes` é uma lista de textos não vazios; um endereço antigo com só `equipe` (texto) vale como uma lista de uma. */
function equipesDaBusca(s: Record<string, unknown>): string[] | undefined {
  const lista = Array.isArray(s.equipes) ? s.equipes.filter((e): e is string => typeof e === 'string' && e !== '') : [];
  if (!lista.length && typeof s.equipe === 'string' && s.equipe) lista.push(s.equipe);
  return lista.length ? lista : undefined;
}

export function buscaDaGrade(s: Record<string, unknown>): BuscaDaGrade {
  return {
    mes: typeof s.mes === 'string' && Mes.safeParse(s.mes).success ? s.mes : undefined,
    equipes: equipesDaBusca(s),
    busca: typeof s.busca === 'string' && s.busca.trim() ? s.busca : undefined,
    busca2: typeof s.busca2 === 'string' && s.busca2.trim() ? s.busca2 : undefined,
    militar: typeof s.militar === 'string' && s.militar ? s.militar : undefined,
    dia: typeof s.dia === 'string' && Data.safeParse(s.dia).success ? s.dia : undefined,
    linha: typeof s.linha === 'string' && s.linha ? s.linha : undefined,
    /** o militar cuja ficha está aberta por cima da Grade (a janela da ficha da escala) */
    ficha: typeof s.ficha === 'string' && s.ficha ? s.ficha : undefined,
    /** o filtro "Esconder quem está afastado o mês todo" (6.70) */
    esconderAfastados: s.esconderAfastados === true || s.esconderAfastados === 'true' ? true : undefined,
    /** a tela cheia (6.70): só a tabela, a barra fina, a legenda e o painel do dia; a casca tira o menu e o cabeçalho */
    cheia: s.cheia === true || s.cheia === 'true' ? true : undefined,
  };
}

/**
 * A linha combina com alguma das buscas (6.97)? Cada texto olha o nome de guerra e a matrícula, sem acento e sem maiúscula; só dígitos, ponto, hífen e espaço valem como matrícula, comparada só pelos dígitos
 * ("1000011" e "100001-1" acham o mesmo militar). Sem nenhum texto, todas combinam; com mais de um, combina quem combina com um OU com outro.
 */
export function combinaComAsBuscas(l: { nomeGuerra: string; matricula: string }, textos: string[]): boolean {
  const termos = textos.map(normalizarBusca).filter((t) => t !== '');
  if (!termos.length) return true;
  const nome = normalizarBusca(l.nomeGuerra);
  const digitosDaMatricula = l.matricula.replace(/\D/g, '');
  return termos.some((t) => {
    const digitos = /^[\d.\-\s]+$/.test(t) ? t.replace(/\D/g, '') : '';
    return nome.includes(t) || (digitos !== '' && digitosDaMatricula.includes(digitos));
  });
}

/** O endereço antigo da Grade (em /) leva algum desses parâmetros. */
export const temBuscaDaGrade = (b: BuscaDaGrade) => Object.values(b).some((v) => v !== undefined);

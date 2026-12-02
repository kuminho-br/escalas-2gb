// A adaptação (6.98.6): a unidade de baixo grava a sua cópia de um serviço, de uma guarnição ou de uma escala de cima, ligada à origem e válida a partir de um mês.
import { z } from 'zod';
import { Id, Mes, Nome } from './comum.ts';

/** O cadastro que é a adaptação de um de cima: a origem (e o nome dela), a sigla da dona e os meses (aaaa-mm) em que vale; `ate` nulo: segue valendo. */
export type Adaptacao = { origemId: string; origemNome: string; de: string; desde: string; ate: string | null };

/** Adaptar um cadastro de cima para a unidade, a partir do mês; sem `nome`, o da origem. */
export const NovaAdaptacao = z.object({ unidadeId: Id, desde: Mes, nome: Nome.optional() });
export type NovaAdaptacao = z.infer<typeof NovaAdaptacao>;
/** Desfazer: o primeiro mês sem a adaptação. */
export const DesfazerAdaptacao = z.object({ desde: Mes });
export type DesfazerAdaptacao = z.infer<typeof DesfazerAdaptacao>;

/** Voltar a usar a adaptação guardada por uma mudança forçada: o primeiro mês em que ela volta a valer. */
export const VoltarAUsarAdaptacao = z.object({ desde: Mes });
export type VoltarAUsarAdaptacao = z.infer<typeof VoltarAUsarAdaptacao>;

/** Na ficha da dona (6.98.7): as unidades de baixo que adaptaram o item e a última mudança dele; `feitaEm` em aaaa-mm-dd, `guardadaDesde` em aaaa-mm. */
export type AdaptadoAbaixoNaFicha = { unidades: { sigla: string; guardadaDesde: string | null }[]; ultimaMudanca: { id: string; oQue: string[]; feitaEm: string; forcada: boolean; podeForcar: boolean } | null };
/** Na ficha da cópia: o aviso por ler mais recente da mudança de cima; `de` é a sigla da dona da origem. */
export type MudancaDeCimaNaFicha = { avisoId: string; de: string; oQue: string[]; feitaEm: string; forcada: boolean };
/** Na ficha da cópia: a guarda aberta por uma mudança forçada. */
export type GuardaDaMudancaNaFicha = { desde: string; travadaPor: string | null; podeVoltar: boolean };

/**
 * A trava na ficha de um item: `travadoPor` é a trava de cima que alcança quem lê; `travaPropria` e `temaTravado`, a trava deste item e a do tema marcadas na dona; `podeTravar`, se quem lê pode
 * marcar ou tirar a trava do item.
 */
export type TravaDoItemNaFicha = { /** a unidade dona do item, onde a trava dele se marca */ unidadeId: string; travadoPor: { unidadeId: string; rotulo: string } | null; travaPropria: boolean; temaTravado: boolean; podeTravar: boolean };

/** O que a ficha de um serviço, de uma guarnição ou de uma escala diz sobre a adaptação; só vêm os campos que têm o que dizer. */
export type NaFicha = {
  adaptacao?: Adaptacao | null;
  /** a adaptação aberta que a unidade de quem lê já fez deste item */
  adaptacaoDaUnidade?: { id: string } | null;
  /** a trava de cima sobre a origem: quem a marcou e desde que mês a cópia fica guardada */
  guardada?: { por: string; aPartirDe: string } | null;
  trava?: TravaDoItemNaFicha;
  podeAdaptar?: boolean;
  abaixo?: AdaptadoAbaixoNaFicha;
  mudancaDeCima?: MudancaDeCimaNaFicha;
  guardadaPorMudanca?: GuardaDaMudancaNaFicha;
};

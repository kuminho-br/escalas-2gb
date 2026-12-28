// As telas de escala de praças (Grade, Escala do mês, Efetivo por dia e Voluntariado) mostram quem não é oficial: o QBMG e quem está sem quadro.
// Os oficiais QOC e QOA têm a escala própria (Oficiais). Quem está sem quadro continua aqui, com a pendência na ficha (RN-137).
// Quem é oficial é uma regra só, no domínio (`ehOficialPeloQuadro`, 6.313.2): estes trechos são a mesma regra em SQL.
import { QUADRO_DE_PRACA, QUADROS_DE_OFICIAL } from 'dominio';

const emSql = (siglas: readonly string[]) => siglas.map((s) => `'${s}'`).join(', ');

/** As siglas dos quadros dos oficiais, prontas para um `in (...)`. */
export const QUADROS_DE_OFICIAL_EM_SQL = emSql(QUADROS_DE_OFICIAL);

/** A sigla do quadro das praças, pronta para um `in (...)` ou um `=`. */
export const QUADRO_DE_PRACA_EM_SQL = emSql([QUADRO_DE_PRACA]);

/**
 * Trecho `where` sobre o alias `l` de `rastreio`: o quadro do PERÍODO (o quadro vale por período, como a lotação). Entra quem não é oficial: o QBMG,
 * quem está sem quadro e quem está num quadro de outro nome.
 */
export const FORA_DOS_OFICIAIS = `(l.quadro_id is null or l.quadro_id not in (select id from quadro where sigla in (${QUADROS_DE_OFICIAL_EM_SQL})))`;

/** Trecho `where` sobre o alias `l` de `rastreio`: a situação do período deixa o militar ser escalado (substitui o antigo `ativo`). */
export const PODE_SER_ESCALADO = 'exists (select 1 from situacao_militar sm where sm.id = l.situacao_id and sm.escalavel)';

/** Motivo de um oficial QOC ou QOA numa vaga de praça. */
export const MOTIVO_OFICIAL = 'Oficial: fica na escala dos oficiais.';

// O endereço curto da publicação (6.102.5): sai do título ao publicar e não muda depois, para o link copiado continuar valendo.
import type { Consulta } from '../banco/banco.ts';

const LIMITE = 80;

/** O título em minúsculas, sem acentos ("2º" vira "2o"), com hífens no lugar do resto, até 80 caracteres; sem letra nem número, "publicacao". */
export function enderecoDoTitulo(titulo: string): string {
  const limpo = titulo.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return limpo.slice(0, LIMITE).replace(/-+$/, '') || 'publicacao';
}

/** O primeiro endereço livre a partir da base: ela, "base-2", "base-3"… Os das publicações retiradas também contam (o endereço não se reaproveita). */
export async function enderecoLivre(c: Consulta, base: string): Promise<string> {
  for (let n = 1; ; n++) {
    const sufixo = n === 1 ? '' : `-${n}`;
    const candidato = `${base.slice(0, LIMITE - sufixo.length).replace(/-+$/, '')}${sufixo}`;
    if (!(await c.query('select 1 from publicacao where endereco = $1', [candidato])).rows.length) return candidato;
  }
}

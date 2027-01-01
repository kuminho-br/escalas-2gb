// O que as rotas da adaptação (6.98.6) e as da mudança de cima (6.98.7) dividem sobre os três cadastros que se adaptam.
import { mesParaData } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import type { Herdavel } from './heranca.ts';

export const CAMINHO: Record<Herdavel, string> = { servico: 'servicos', modelo_guarnicao: 'guarnicoes', escala: 'escalas' };
export const NAO_ENCONTRADO: Record<Herdavel, string> = { servico: 'Serviço não encontrado.', modelo_guarnicao: 'Guarnição não encontrada.', escala: 'Escala não encontrada.' };
export const MSG_NAO_E_ADAPTACAO = 'Este cadastro não é uma adaptação.';

/** O último mês (aaaa-mm), a partir de `desde`, com o item lançado na unidade ou numa abaixo dela; `null` sem lançamento. A escala conta também o estado gravado do mês. */
export async function ultimoMesLancado(c: Consulta, tipo: Herdavel, itemId: string, unidadeId: string, desde: string): Promise<string | null> {
  const consultas: Record<Herdavel, string> = {
    servico: 'select a.data, a.unidade_id from alocacao a where a.servico_id = $1',
    modelo_guarnicao: 'select a.data, a.unidade_id from alocacao a where a.modelo_id = $1 or exists (select 1 from alocacao_acumulo x where x.alocacao_id = a.id and x.modelo_id = $1)',
    escala: 'select a.data, a.unidade_id from alocacao a where a.escala_id = $1 union all select e.mes as data, e.unidade_id from escala_estado e where e.escala_id = $1',
  };
  const { rows } = await c.query<{ mes: string | null }>(
    `select to_char(max(l.data), 'YYYY-MM') as mes from (${consultas[tipo]}) l join unidade u on u.id = l.unidade_id join unidade alvo on alvo.id = $2
      where alvo.caminho @> u.caminho and l.data >= $3::date`,
    [itemId, unidadeId, mesParaData(desde)],
  );
  return rows[0]!.mes;
}

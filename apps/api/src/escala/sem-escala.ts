// Os serviços marcados "Não usa escala nem guarnição" (6.106) que a unidade enxerga no mês, um item por turno: o painel do dia os oferece e a rota de lançar sem escala só aceita um deles.
import { candidatos, paraLeitura } from '../cadastros/heranca.ts';
import type { QuemTira } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { ehDeAlgumPapelSql, ehDoPapelSql } from '../cadastros/servico-do-papel.ts';
import type { TurnoDaFaixa } from './elegibilidade.ts';
import type { Tipo } from './horarios.ts';

/** Os turnos dos serviços sem escala que valem para a unidade no mês (a herança dos serviços, numa consulta só), por serviço e letra. */
export async function turnosSemEscala(c: Consulta, unidadeId: string, mes: string): Promise<TurnoDaFaixa[]> {
  const linhas = await candidatos<{ cor: string; tipo: Tipo; tira: boolean; considera: boolean; quem_tira: QuemTira; rodizio: boolean; de_papel: boolean; sem_escala: boolean; dona: string; turno_id: string | null; letra: 'A' | 'B' | 'C'; inicio: string; fim: string }>(c, 'servico', unidadeId, mes, {
    colunas: `x.cor, x.tipo, x.tira_do_expediente as tira, x.considera_voluntariado as considera, x.quem_tira, ${ehDoPapelSql('rodizio', 'x.id', '$1')} as rodizio, ${ehDeAlgumPapelSql('x.id', '$1')} as de_papel, x.sem_escala, un.sigla as dona, t.id as turno_id, t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim`,
    juncao: 'left join turno t on t.servico_id = x.id',
  });
  return paraLeitura(linhas)
    .filter((l) => l.sem_escala && l.ativo && l.turno_id !== null)
    .map((l) => ({ turnoId: l.turno_id!, servicoId: l.id, nome: l.nome, cor: l.cor, donaSigla: l.dona, tipo: l.tipo, letra: l.letra, inicio: l.inicio, fim: l.fim, tira: l.tira, consideraVoluntariado: l.considera, quemTira: l.quem_tira, rodizio: l.rodizio, dePapel: l.de_papel }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || a.letra.localeCompare(b.letra));
}

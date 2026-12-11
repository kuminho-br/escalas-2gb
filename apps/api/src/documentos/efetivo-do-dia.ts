// O documento em PDF do efetivo do dia (6.161): o Efetivo do dia da Visualização (6.158), com o que a conta pode ver, um bloco por turno e uma tabela por guarnição. Cada cartão obedece aos
// "Dias no documento" da escala dele: com "só os dias com escalados", só a guarnição ativada entra. É prévia quando entra algum serviço de escala em prévia (no mês dele: na virada do mês,
// o turno das 06h do dia 1 é do mês seguinte). No fim, as escalas do dia.
import type { GuarnicaoNaCorporacao, TurnoNaCorporacao } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { somarDias } from '../datas.ts';
import { montarEfetivoComPrevias, type PreviaNoEfetivo } from '../escala/efetivo-da-corporacao.ts';
import { comandanteDaUnidade } from './comandante.ts';
import { dataDoInstante, diaComSemana, diaCurto, diaEMesDoInstante, diaPorExtenso, geradoEm, horaCurta, linhaDaUnidade, listaComE, quemGerou } from './comum.ts';
import { desenharFolhas, type BlocoDaFolha, type GuarnicaoNaFolha } from './folha.ts';

export const NADA_NO_DIA = 'Nenhuma escala está aberta para você neste dia.';

const horarioDoTurno = (t: TurnoNaCorporacao, dia: string) => `${horaCurta(t.inicio)} às ${horaCurta(t.fim)}${t.fimNoDiaSeguinte ? ` de ${diaCurto(somarDias(dia, 1))}` : ''}`;

const paraAFolha = (g: GuarnicaoNaCorporacao): GuarnicaoNaFolha => ({
  nome: g.nome,
  viatura: g.viatura,
  horario: null,
  linhas: g.linhas.map((l) =>
    l.vaga
      ? { funcao: l.funcao, vaga: true }
      : {
          funcao: l.funcao, vaga: false, posto: l.posto, nome: l.nomeGuerra, matricula: l.matricula, servico: `${l.servico.nome}${g.escala.estado === 'previa' ? ' · prévia' : ''}`,
          saiu: l.saiu ? { posto: l.saiu.posto, nome: l.saiu.nomeGuerra, matricula: l.saiu.matricula } : null,
        },
  ),
});

/** O PDF do efetivo do dia de serviço da unidade; 'vazio' quando nenhuma escala do dia está aberta para a conta. */
export async function documentoDoDia(c: Consulta, usuarioId: string, unidadeId: string, dia: string, agora: Date = new Date()): Promise<{ pdf: Uint8Array; previa: boolean; titulo: string; previas: PreviaNoEfetivo[] } | 'vazio'> {
  const { efetivo: e, previas } = await montarEfetivoComPrevias(c, usuarioId, unidadeId, dia);
  if (!e.turnos.length) return 'vazio';
  const escalaIds = e.escalas.map((x) => x.escalaId);
  const { rows } = await c.query<{ id: string; dias_doc: 'todos' | 'com_escalados'; em: string | null }>(
    `select e.id, e.dias_doc, to_char(k.mudou_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as em
       from escala e left join escala_estado k on k.escala_id = e.id and k.unidade_id = $2 and k.mes = date_trunc('month', $3::date)::date
      where e.id = any($1::uuid[])`,
    [escalaIds, unidadeId, dia],
  );
  const regra = new Map(rows.map((r) => [r.id, r.dias_doc]));
  const em = new Map(rows.map((r) => [r.id, r.em]));
  const blocos: BlocoDaFolha[] = [];
  for (const t of e.turnos) {
    const guarnicoes = t.guarnicoes.filter((g) => g.ativada || regra.get(g.escala.escalaId) === 'todos').map(paraAFolha);
    if (guarnicoes.length) blocos.push({ tipo: 'turno', titulo: `Turno ${t.letra}`, horario: horarioDoTurno(t, dia), guarnicoes });
  }
  const estadoDe = (x: (typeof e.escalas)[number]) => (x.estado === 'previa' ? 'prévia' : em.get(x.escalaId) ? `publicada em ${diaEMesDoInstante(em.get(x.escalaId)!)}` : 'publicada');
  blocos.push({ tipo: 'nota', texto: `Escalas do dia: ${listaComE(e.escalas.map((x) => `${x.nome} (${estadoDe(x)})`))}.` });
  const previa = previas.length > 0;
  // fora da prévia, "Publicada em" é a data da escala do dia que mudou de estado por último
  const ultima = rows.map((r) => r.em).filter((x): x is string => Boolean(x)).sort().at(-1) ?? null;
  const { linha, sigla } = await linhaDaUnidade(c, unidadeId);
  const comandante = await comandanteDaUnidade(c, unidadeId);
  const titulo = `Efetivo do dia · ${e.unidadeSigla || sigla}`;
  const pdf = await desenharFolhas({
    cabecalho: { linhaDaUnidade: linha, estado: previa ? { previa: true, sigla, aviso: true } : { previa: false, em: ultima ? dataDoInstante(ultima) : '' } },
    titulo,
    subtitulo: `${diaPorExtenso(dia)} · das 8h às 8h de ${diaComSemana(somarDias(dia, 1))}`,
    blocos,
    assinatura: { nome: comandante?.nome ?? null, posto: comandante?.posto ?? null, cargo: `Comandante da ${sigla}` },
    rodape: { geradoEm: geradoEm(agora), por: await quemGerou(c, usuarioId) },
  });
  return { pdf, previa, titulo, previas };
}

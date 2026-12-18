// O documento em PDF do efetivo do dia (6.161; versão 2 na 6.161.3): o Efetivo do dia da Visualização (6.158), com o que a conta pode ver, em dois turnos só, os do dia de serviço (A, 8h às 20h;
// B, 20h às 8h). A guarnição de outro horário entra no turno em que passa mais tempo dentro do dia de serviço (6.202), com o horário dela; no turno, as da meta do dia vêm primeiro, na ordem da meta, e as outras pela hora de início. Cada
// cartão obedece aos "Dias no documento" da escala dele: com "só os dias com escalados", só a guarnição ativada entra, e a que tem uma vaga aberta por quem saiu por afastamento (6.181). É prévia quando entra algum serviço de escala em prévia (no mês dele: na
// virada do mês, o turno das 06h do dia 1 é do mês seguinte); a prévia leva só o carimbo e a marca d'água. Sem a lista das escalas e sem a assinatura: o documento termina no último turno.
import type { GuarnicaoNaCorporacao } from 'contratos';
import { PDFDocument } from 'pdf-lib';
import type { Consulta } from '../banco/banco.ts';
import { montarEfetivoComPrevias, type PreviaNoEfetivo } from '../escala/efetivo-da-corporacao.ts';
import { turnoNoDiaDeServico } from '../escala/dia-de-servico.ts';
import { metaDoDia } from '../efetivo/meta.ts';
import { dataDoInstante, diaPorExtenso, geradoEm, horaCurta, linhaDaUnidade, quemGerou } from './comum.ts';
import { desenharFolhas, type BlocoDaFolha, type GuarnicaoNaFolha } from './folha.ts';

export const NADA_NO_DIA = 'Nenhuma escala está aberta para você neste dia.';

type TurnoDoDia = 'A' | 'B';
const HORARIO: Record<TurnoDoDia, [string, string]> = { A: ['08:00', '20:00'], B: ['20:00', '08:00'] };


/** O horário da guarnição que não é o do turno ("8h às 16h"); nulo quando é exatamente o do turno. */
export function horarioProprio(inicio: string, fim: string, turno: TurnoDoDia): string | null {
  const [i, f] = HORARIO[turno];
  return inicio === i && fim === f ? null : `${horaCurta(inicio)} às ${horaCurta(fim)}`;
}

export const paraAFolha = (g: GuarnicaoNaCorporacao, horario: string | null): GuarnicaoNaFolha => ({
  nome: g.nome,
  viatura: g.viatura,
  horario,
  linhas: g.linhas.map((l) =>
    l.vaga
      ? {
          funcao: l.funcao, vaga: true,
          ...(l.saiuPorAfastamento ? { saiuPorAfastamento: { posto: l.saiuPorAfastamento.posto, nome: l.saiuPorAfastamento.nomeGuerra, matricula: l.saiuPorAfastamento.matricula, motivo: l.saiuPorAfastamento.afastamento } } : {}),
        }
      : {
          funcao: l.funcao, vaga: false, posto: l.posto, nome: l.nomeGuerra, matricula: l.matricula, servico: l.servico.nome,
          saiu: l.saiu ? { posto: l.saiu.posto, nome: l.saiu.nomeGuerra, matricula: l.saiu.matricula, sei: l.saiu.sei ?? null } : null,
        },
  ),
});

/**
 * O PDF do efetivo do dia de serviço da unidade; 'vazio' quando nenhuma escala do dia está aberta para a conta. `por` (6.255): quem gerou, já lido (o PDF de várias unidades o lê uma vez só);
 * sem ele, a função o lê.
 */
export async function documentoDoDia(c: Consulta, usuarioId: string, unidadeId: string, dia: string, agora: Date = new Date(), por?: string): Promise<{ pdf: Uint8Array; previa: boolean; titulo: string; previas: PreviaNoEfetivo[] } | 'vazio'> {
  const { efetivo: e, previas } = await montarEfetivoComPrevias(c, usuarioId, unidadeId, dia, { agrupar: 'horario', comSei: true });
  if (!e.turnos.length) return 'vazio';
  const escalaIds = e.escalas.map((x) => x.escalaId);
  const { rows } = await c.query<{ id: string; dias_doc: 'todos' | 'com_escalados'; em: string | null }>(
    `select e.id, e.dias_doc, to_char(k.mudou_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as em
       from escala e left join escala_estado k on k.escala_id = e.id and k.unidade_id = $2 and k.mes = date_trunc('month', $3::date)::date
      where e.id = any($1::uuid[])`,
    [escalaIds, unidadeId, dia],
  );
  const regra = new Map(rows.map((r) => [r.id, r.dias_doc]));
  const meta = (await metaDoDia(c, unidadeId, dia)).guarnicoes.map((x) => x.guarnicaoId);
  const naMeta = (guarnicaoId: string) => (meta.includes(guarnicaoId) ? meta.indexOf(guarnicaoId) : Number.POSITIVE_INFINITY);

  // uma entrada por cartão (o bloco do horário já vem em ordem de início, e o cartão, na ordem da prioridade e do nome)
  const entradas = e.turnos.flatMap((t, bloco) => {
    // 6.202: o turno A ou B é aquele em que o serviço passa mais tempo, e a ordem é pela hora dentro do dia de serviço
    const { turno, desde: inicio } = turnoNoDiaDeServico(t.inicio, t.fim);
    return t.guarnicoes
      .map((g, ordem) => ({ g, turno, inicio, bloco, ordem, horario: horarioProprio(t.inicio, t.fim, turno) }))
      // 6.181: a guarnição abaixo do mínimo por quem saiu por afastamento continua no PDF (a linha "(vago)" mostra no papel por que falta gente); as outras incompletas saem, nas escalas dos dias com escalados
      .filter((x) => x.g.ativada || regra.get(x.g.escala.escalaId) === 'todos' || x.g.linhas.some((l) => l.vaga && l.saiuPorAfastamento));
  });
  const blocos: BlocoDaFolha[] = (['A', 'B'] as const).flatMap((turno) => {
    const doTurno = entradas
      .filter((x) => x.turno === turno)
      .sort((a, b) => naMeta(a.g.guarnicaoId) - naMeta(b.g.guarnicaoId) || a.inicio - b.inicio || a.bloco - b.bloco || a.ordem - b.ordem);
    if (!doTurno.length) return [];
    const [inicio, fim] = HORARIO[turno];
    return [{ tipo: 'turno' as const, titulo: `Turno ${turno}`, horario: `${horaCurta(inicio)} às ${horaCurta(fim)}`, guarnicoes: doTurno.map((x) => paraAFolha(x.g, x.horario)) }];
  });

  const previa = previas.length > 0;
  // fora da prévia, "Publicada em" é a data da escala do dia que mudou de estado por último
  const ultima = rows.map((r) => r.em).filter((x): x is string => Boolean(x)).sort().at(-1) ?? null;
  const { linha, sigla } = await linhaDaUnidade(c, unidadeId);
  const titulo = `Efetivo do dia · ${e.unidadeSigla || sigla}`;
  const pdf = await desenharFolhas({
    cabecalho: { linhaDaUnidade: linha, estado: previa ? { previa: true, sigla, aviso: false } : { previa: false, em: ultima ? dataDoInstante(ultima) : '' } },
    titulo,
    subtitulo: diaPorExtenso(dia),
    blocos,
    assinatura: null,
    rodape: { geradoEm: geradoEm(agora), por: por ?? (await quemGerou(c, usuarioId)) },
  });
  return { pdf, previa, titulo, previas };
}

/**
 * 6.255: o PDF do efetivo do dia de várias unidades num arquivo só, cada unidade numa página nova, na ordem pedida (a da tela). O documento de cada unidade é o de sempre (`documentoDoDia`); a unidade sem nada aberto
 * para a conta fica de fora, e 'vazio' é quando nenhuma tem. As unidades são montadas uma de cada vez (o pool tem poucas conexões: em paralelo, um PDF grande travaria as outras telas), e o que vale para todas (quem gerou, a hora) é
 * lido uma vez. `unidadeDeCima` dá o título e o registro: "Efetivo do dia · 2º GB (3 unidades)". É prévia se alguma das folhas for; as prévias são a união das de cada unidade.
 */
export async function documentoDaArvore(
  c: Consulta,
  usuarioId: string,
  unidadeDeCima: string,
  unidades: string[],
  dia: string,
  agora: Date = new Date(),
): Promise<{ pdf: Uint8Array; previa: boolean; titulo: string; previas: PreviaNoEfetivo[]; unidades: number } | 'vazio'> {
  const por = await quemGerou(c, usuarioId);
  const juntado = await PDFDocument.create();
  const previas = new Map<string, PreviaNoEfetivo>();
  let previa = false;
  let quantas = 0;
  for (const unidadeId of [...new Set(unidades)]) {
    const d = await documentoDoDia(c, usuarioId, unidadeId, dia, agora, por);
    if (d === 'vazio') continue;
    const dela = await PDFDocument.load(d.pdf);
    for (const pagina of await juntado.copyPages(dela, dela.getPageIndices())) juntado.addPage(pagina);
    for (const p of d.previas) previas.set(`${p.escalaId}|${p.mes}`, p);
    previa ||= d.previa;
    quantas++;
  }
  if (!quantas) return 'vazio';
  const { sigla } = await linhaDaUnidade(c, unidadeDeCima);
  // o título diz que o PDF juntou unidades (mesmo uma só): o histórico o reconhece por ele para conferir o "desatualizado" pela subárvore (6.257)
  const titulo = `Efetivo do dia · ${sigla} (${quantas} ${quantas === 1 ? 'unidade' : 'unidades'})`;
  juntado.setTitle(titulo);
  return { pdf: await juntado.save(), previa, titulo, previas: [...previas.values()], unidades: quantas };
}

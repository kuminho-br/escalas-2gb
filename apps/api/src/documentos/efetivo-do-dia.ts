// O documento em PDF do efetivo do dia (6.161; versão 2 na 6.161.3): o Efetivo do dia da Visualização (6.158), com o que a conta pode ver, em dois turnos só, os do dia de serviço (A, 8h às 20h;
// B, 20h às 8h). A guarnição de outro horário entra no turno em que passa mais tempo dentro do dia de serviço (6.202), com o horário dela; no turno, as da meta do dia vêm primeiro, na ordem da meta, e as outras pela hora de início. Cada
// cartão obedece aos "Dias no documento" da escala dele: com "só os dias com escalados", só a guarnição ativada entra, e a que tem uma vaga aberta por quem saiu por afastamento (6.181). É prévia quando entra algum serviço de escala em prévia (no mês dele: na
// virada do mês, o turno das 06h do dia 1 é do mês seguinte); a prévia leva só o carimbo e a marca d'água. Sem a lista das escalas e sem a assinatura: o documento termina no último turno.
import { motoristasDoDia, TITULO_MOTORISTAS, type GuarnicaoNaCorporacao, type LinhaDoMotorista, type TurnoNaCorporacao } from 'contratos';
import { PDFDocument } from 'pdf-lib';
import type { Consulta } from '../banco/banco.ts';
import { montarEfetivoComPrevias, type PreviaNoEfetivo } from '../escala/efetivo-da-corporacao.ts';
import { turnoNoDiaDeServico } from '../escala/dia-de-servico.ts';
import { metaDoDia } from '../efetivo/meta.ts';
import { dataDoInstante, diaPorExtenso, geradoEm, horaCurta, linhaDaUnidade, quemGerou } from './comum.ts';
import { desenharFolhas, type BlocoDaFolha, type Documento, type GuarnicaoNaFolha, type TextoNaFolha } from './folha.ts';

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
 * O bloco "Motoristas do dia" do PDF (6.266): uma tabela só, no fim, numa folha nova (6.278), com as colunas Horário, Militar, CNH, Guarnição, Função e SB; sem nenhum motorista no dia, nenhum bloco (nem título nem quadro vazio).
 * A folha já sabe desenhar o bloco `parte`.
 */
export function blocoDosMotoristas(linhas: LinhaDoMotorista[]): BlocoDaFolha | null {
  if (!linhas.length) return null;
  return {
    tipo: 'parte',
    titulo: TITULO_MOTORISTAS,
    folhaNova: true,
    tabelas: [{
      colunas: [{ titulo: 'Horário', peso: 1 }, { titulo: 'Militar', peso: 2.4, negrito: true }, { titulo: 'CNH', peso: 0.6 }, { titulo: 'Guarnição', peso: 1.6 }, { titulo: 'Função', peso: 1.4 }, { titulo: 'SB', peso: 0.8 }],
      linhas: linhas.map((l) => [l.horario, `${l.militar}, ${l.matricula}`, l.cnh, l.guarnicao, l.funcao, l.sb]),
    }],
  };
}

/** O que o documento de uma unidade devolve além do PDF: o efetivo que ele desenhou (para a lista dos motoristas do documento de várias unidades) e o cabeçalho e o rodapé, que a folha dos motoristas repete. */
type DoDocumento = { pdf: Uint8Array; previa: boolean; titulo: string; previas: PreviaNoEfetivo[]; efetivo: { unidadeSigla: string; turnos: TurnoNaCorporacao[] }; cabecalho: Documento['cabecalho']; rodape: Documento['rodape'] };

/**
 * O PDF do efetivo do dia de serviço da unidade; 'vazio' quando nenhuma escala do dia está aberta para a conta. `por` (6.255): quem gerou, já lido (o PDF de várias unidades o lê uma vez só);
 * sem ele, a função o lê.
 */
export async function documentoDoDia(c: Consulta, usuarioId: string, unidadeId: string, dia: string, agora: Date = new Date(), por?: string, opcoes: { /** 6.266: o PDF de várias unidades leva a lista dos motoristas uma vez só, no fim; cada unidade vem sem ela */ semMotoristas?: boolean; registro?: TextoNaFolha[] } = {}): Promise<DoDocumento | 'vazio'> {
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

  // 6.266: a lista dos motoristas, no fim, só com os cartões que o PDF desenhou
  const noPdf = e.turnos.map((t, bloco) => ({ ...t, guarnicoes: entradas.filter((x) => x.bloco === bloco).map((x) => x.g) }));
  const efetivo = { unidadeSigla: e.unidadeSigla, turnos: noPdf };
  const motoristas = opcoes.semMotoristas ? null : blocoDosMotoristas(motoristasDoDia([efetivo]));
  if (motoristas) blocos.push(motoristas);

  const previa = previas.length > 0;
  // fora da prévia, "Publicada em" é a data da escala do dia que mudou de estado por último
  const ultima = rows.map((r) => r.em).filter((x): x is string => Boolean(x)).sort().at(-1) ?? null;
  const { linha, sigla } = await linhaDaUnidade(c, unidadeId);
  const titulo = `Efetivo do dia · ${e.unidadeSigla || sigla}`;
  const cabecalho: Documento['cabecalho'] = { linhaDaUnidade: linha, estado: previa ? { previa: true, sigla, aviso: false } : { previa: false, em: ultima ? dataDoInstante(ultima) : '' } };
  const rodape: Documento['rodape'] = { geradoEm: geradoEm(agora), por: por ?? (await quemGerou(c, usuarioId)) };
  const pdf = await desenharFolhas({ cabecalho, titulo, subtitulo: diaPorExtenso(dia), blocos, assinatura: null, rodape }, { registro: opcoes.registro });
  return { pdf, previa, titulo, previas, efetivo, cabecalho, rodape };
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
  opcoes: { registro?: TextoNaFolha[] } = {},
): Promise<{ pdf: Uint8Array; previa: boolean; titulo: string; previas: PreviaNoEfetivo[]; unidades: number } | 'vazio'> {
  const por = await quemGerou(c, usuarioId);
  const juntado = await PDFDocument.create();
  const previas = new Map<string, PreviaNoEfetivo>();
  let previa = false;
  let quantas = 0;
  // 6.266: a lista dos motoristas sai uma vez só, no fim, com as linhas de todas as unidades do PDF; a folha dela leva o cabeçalho e o rodapé da primeira unidade
  const efetivos: { unidadeSigla: string; turnos: TurnoNaCorporacao[] }[] = [];
  let primeira: DoDocumento | null = null;
  for (const unidadeId of [...new Set(unidades)]) {
    const d = await documentoDoDia(c, usuarioId, unidadeId, dia, agora, por, { semMotoristas: true, registro: opcoes.registro });
    if (d === 'vazio') continue;
    primeira ??= d;
    efetivos.push(d.efetivo);
    const dela = await PDFDocument.load(d.pdf);
    for (const pagina of await juntado.copyPages(dela, dela.getPageIndices())) juntado.addPage(pagina);
    for (const p of d.previas) previas.set(`${p.escalaId}|${p.mes}`, p);
    previa ||= d.previa;
    quantas++;
  }
  if (!quantas) return 'vazio';
  const { linha: linhaDeCima, sigla } = await linhaDaUnidade(c, unidadeDeCima);
  const motoristas = blocoDosMotoristas(motoristasDoDia(efetivos));
  if (motoristas && primeira) {
    // a folha é do documento todo: a linha é a da unidade de cima, e é prévia se alguma unidade do PDF for (a primeira pode ser publicada)
    const cabecalho: Documento['cabecalho'] = { linhaDaUnidade: linhaDeCima, estado: previa ? { previa: true, sigla, aviso: false } : primeira.cabecalho.estado };
    const folha = await desenharFolhas({ cabecalho, titulo: `${TITULO_MOTORISTAS} · ${sigla}`, subtitulo: diaPorExtenso(dia), blocos: [motoristas], assinatura: null, rodape: primeira.rodape }, { registro: opcoes.registro });
    const dela = await PDFDocument.load(folha);
    for (const pagina of await juntado.copyPages(dela, dela.getPageIndices())) juntado.addPage(pagina);
  }
  // o título diz que o PDF juntou unidades (mesmo uma só): o histórico o reconhece por ele para conferir o "desatualizado" pela subárvore (6.257)
  const titulo = `Efetivo do dia · ${sigla} (${quantas} ${quantas === 1 ? 'unidade' : 'unidades'})`;
  juntado.setTitle(titulo);
  return { pdf: await juntado.save(), previa, titulo, previas: [...previas.values()], unidades: quantas };
}

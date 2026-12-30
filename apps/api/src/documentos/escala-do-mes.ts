// O documento em PDF da escala do mês (6.161): a escala de uma unidade num mês, como a conta pode vê-la, pelo cadastro do documento (6.160: o título, as vagas e os dias). "Militares no documento"
// fala das vagas (6.161.2): com "todos", cada função sai com quem a ocupa e, até o mínimo dela, a vaga vazia com o traço; com "escalados", só as linhas com militar. A faixa sem nenhuma linha leva
// uma linha só, com traço. Com "Resumo por militar no documento" (6.173), depois da tabela vem o resumo: uma linha por militar escalado nesta escala no mês, por antiguidade, e não depende das vagas.
import { diasDoDocumento, horarioDoTurno, type DiaDaEscala, type FaixaDoDia } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { montarEscalaDoMes } from '../escala/leitura.ts';
import { lerRegistro } from '../registro.ts';
import { podeVerEscala } from '../escala/visibilidade.ts';
import { antiguidadeDe } from '../enquete/quem.ts';
import { ORDEM_DO_TURNO } from '../permutas/texto-do-documento.ts';
import { dataDoInstante, geradoEm, linhaDaUnidade, mesComMaiuscula, quemGerou, semanaSemFeira } from './comum.ts';
import { desenharFolhas, type BlocoDaFolha, type DiaNaFolha, type LinhaDoMes } from './folha.ts';
import { militaresDosDias, resumoPorMilitar } from './resumo-por-militar.ts';
import { TEXTOS } from './textos.ts';

/** A remessa que a escala executada (6.273) conta no cabeçalho: quando (ISO) e por quem ("POSTO NOME"). */
export type DadosDaExecutada = { remessadaEm: string; por: string | null };

const diaEMes = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;

/** A folha final da escala executada: as permutas autorizadas sobre os serviços do mês e as alterações em turnos que já tinham começado; sem nenhuma das duas, a nota. */
async function folhaFinalDaExecutada(c: Consulta, escalaId: string, unidadeId: string, mes: string): Promise<BlocoDaFolha> {
  const T = TEXTOS.executada;
  const permutas = (
    await c.query<{ data: string; saiu: string; entrou: string; sei: string | null }>(
      `select to_char(i.data, 'YYYY-MM-DD') as data, po.sigla || ' ' || mo.nome_guerra as saiu, pn.sigla || ' ' || mn.nome_guerra as entrou, p.numero_sei as sei
         from permuta_item i join permuta p on p.id = i.permuta_id join alocacao x on x.id = i.alocacao_id
         join militar mo on mo.id = i.militar_original_id join posto_grad po on po.id = mo.posto_grad_id
         join militar mn on mn.id = x.militar_id join posto_grad pn on pn.id = mn.posto_grad_id
        where x.escala_id = $1 and x.unidade_id = $2 and x.data >= $3::date and x.data < ($3::date + interval '1 month') and i.vigente and p.situacao = 'autorizada'
        order by i.data, p.ano, p.numero, i.id`,
      [escalaId, unidadeId, `${mes}-01`],
    )
  ).rows;
  const alteracoes = await lerRegistro(c, { escalaId, unidadeId, mes, tipo: 'escala_no_passado' });
  if (!permutas.length && !alteracoes.length) return { tipo: 'nota', titulo: T.folhaFinal, texto: T.semRegistros, tom: 'neutro' };
  return {
    tipo: 'parte',
    titulo: T.folhaFinal,
    tabelas: [
      {
        titulo: T.permutas,
        colunas: [{ titulo: T.colunasDasPermutas[0], peso: 1 }, { titulo: T.colunasDasPermutas[1], peso: 3 }, { titulo: T.colunasDasPermutas[2], peso: 3 }, { titulo: T.colunasDasPermutas[3], peso: 2 }],
        linhas: permutas.map((p) => [diaEMes(p.data), p.saiu, p.entrou, p.sei ?? '—']),
        vazio: T.semPermutas,
      },
      {
        titulo: T.alteracoes,
        colunas: [{ titulo: T.colunasDasAlteracoes[0], peso: 1 }, { titulo: T.colunasDasAlteracoes[1], peso: 4 }, { titulo: T.colunasDasAlteracoes[2], peso: 2 }, { titulo: T.colunasDasAlteracoes[3], peso: 4 }],
        // `data` é o dia do turno alterado; sem ele, o dia em que se alterou
        linhas: alteracoes.map((a) => [diaEMes(a.data ?? new Date(Date.parse(a.em) - 3 * 3_600_000).toISOString().slice(0, 10)), a.texto, a.por ? `${a.por.patente} ${a.por.nomeGuerra}` : '—', a.justificativa ?? '—']),
        vazio: T.semAlteracoes,
      },
    ],
  };
}

/** O turno da linha: "1º turno · 7h às 19h". */
export const textoDoTurno = (f: FaixaDoDia) => {
  const letra = f.turnos[0]?.letra ?? '';
  return `${ORDEM_DO_TURNO[letra] ?? letra} turno · ${horarioDoTurno(f.inicio, f.fim)}`;
};

const VAZIA: LinhaDoMes = { guarnicao: '', funcao: '', posto: '', nome: '', matricula: '', servico: '' };

const SEM_POSTO = TEXTOS.semPosto;

/**
 * As linhas de uma faixa, guarnição por guarnição e função por função, na ordem da composição (a guarnição vai à parte da função, 6.269): quem ocupa a função e, com "todos", uma linha vazia por
 * vaga que falta até o mínimo dela (a regra do Efetivo do dia); depois, quem está sem posto (guarnição "Sem posto", função vazia). A faixa que fica sem nenhuma linha leva uma linha só, vazia.
 */
export function linhasDaFaixa(f: FaixaDoDia, militares: 'todos' | 'escalados'): LinhaDoMes[] {
  const linhas: LinhaDoMes[] = [
    ...f.guarnicoes.flatMap((g) =>
      g.funcoes.flatMap((fn) => [
        ...fn.ocupantes.map((o) => ({ guarnicao: g.nome, funcao: fn.funcao, posto: o.posto, nome: o.nomeGuerra, matricula: o.matricula, servico: o.servico.nome })),
        ...(militares === 'todos' ? Array.from({ length: Math.max(0, fn.minimo - fn.ocupantes.length) }, () => ({ ...VAZIA, guarnicao: g.nome, funcao: fn.funcao })) : []),
      ]),
    ),
    ...f.semPosto.map((o) => ({ guarnicao: SEM_POSTO, funcao: '', posto: o.posto, nome: o.nomeGuerra, matricula: o.matricula, servico: o.servico.nome })),
  ];
  return linhas.length ? linhas : [VAZIA];
}

/** A coluna Guarnição sai no documento inteiro quando, em algum turno de algum dia, as linhas têm mais de uma guarnição (o "Sem posto" não conta; "só escalados" já vem das linhas geradas). */
export function temVariasGuarnicoes(dias: DiaNaFolha[]): boolean {
  return dias.some((d) =>
    d.turnos.some((t) => new Set(t.linhas.map((l) => l.guarnicao).filter((g) => g !== '' && g !== SEM_POSTO)).size > 1),
  );
}

const paraAFolha = (militares: 'todos' | 'escalados') => (d: DiaDaEscala): DiaNaFolha => ({
  dia: Number(d.data.slice(8, 10)),
  semana: semanaSemFeira(d.data),
  feriado: d.feriado,
  cinza: d.diaDaSemana === 0 || d.diaDaSemana === 6 || Boolean(d.feriado),
  turnos: d.faixas.map((f) => ({ turno: textoDoTurno(f), linhas: linhasDaFaixa(f, militares) })),
});

/** O PDF da escala do mês na unidade do mês; null quando a conta não vê a escala (ou ela ainda é rascunho). */
export async function documentoDaEscala(
  c: Consulta,
  usuarioId: string,
  escalaId: string,
  mes: string,
  unidadeId: string,
  agora: Date = new Date(),
  executada?: DadosDaExecutada,
): Promise<{ pdf: Uint8Array; previa: boolean; titulo: string; unidadeId: string; previas: { escalaId: string; mes: string; oficiais: boolean }[] } | null> {
  if (!(await podeVerEscala(c, usuarioId, escalaId, mes, unidadeId))) return null;
  // 6.321: o PDF da escala do mês (e a prévia) mostra cada serviço com quem estava nele antes das permutas autorizadas, na vaga original; a executada segue com quem cumpriu (a folha final lista as permutas)
  const e = await montarEscalaDoMes(c, escalaId, mes, undefined, unidadeId, { antesDasPermutas: !executada });
  if (e.estado.estado === 'rascunho') return null;
  const cadastro = (
    await c.query<{ titulo: string; militares_doc: 'todos' | 'escalados'; dias_doc: 'todos' | 'com_escalados'; resumo_por_militar: boolean; servico_no_pdf: boolean; oficiais: boolean; da_unidade: boolean; assinante_nome: string | null; assinante_posto: string | null; assinante_funcao: string | null }>(
      `select e.titulo, e.militares_doc, e.dias_doc, e.resumo_por_militar, e.servico_no_pdf, (e.distribuicao <> 'pre_escala') as oficiais, (e.unidade_id = $2) as da_unidade, e.assinante_funcao,
              upper(coalesce(nullif(btrim(m.nome_completo), ''), m.nome_guerra)) as assinante_nome, p.sigla as assinante_posto
         from escala e left join militar m on m.id = e.assinante_id left join posto_grad p on p.id = m.posto_grad_id where e.id = $1`,
      [escalaId, unidadeId],
    )
  ).rows[0]!;
  const dias = diasDoDocumento(e.dias, cadastro.dias_doc);
  const previa = e.estado.estado === 'previa';
  const { linha, sigla } = await linhaDaUnidade(c, unidadeId);
  const diasNaFolha = dias.map(paraAFolha(executada ? 'escalados' : cadastro.militares_doc));
  const blocos: BlocoDaFolha[] = [{ tipo: 'tabela-do-mes', dias: diasNaFolha, comGuarnicao: temVariasGuarnicoes(diasNaFolha), comServico: cadastro.servico_no_pdf }];
  // o resumo é dos serviços do mês (e não só dos dias do documento): sem ninguém escalado, nem o título sai
  if (cadastro.resumo_por_militar) {
    const linhas = resumoPorMilitar(e.dias, await antiguidadeDe(c, militaresDosDias(e.dias)));
    if (linhas.length) blocos.push({ tipo: 'resumo', linhas });
  }
  if (executada) blocos.push(await folhaFinalDaExecutada(c, escalaId, unidadeId, mes));
  const titulo = executada ? TEXTOS.executada.titulo : cadastro.titulo || e.nome;
  const pdf = await desenharFolhas({
    cabecalho: { linhaDaUnidade: linha, estado: executada ? { previa: false, rotulo: TEXTOS.executada.remessada, em: TEXTOS.executada.emPor(dataDoInstante(executada.remessadaEm), executada.por) } : previa ? { previa: true, sigla, aviso: true } : { previa: false, em: e.estado.em ? dataDoInstante(e.estado.em) : '' } },
    titulo,
    subtitulo: executada ? mesComMaiuscula(mes) : `${mesComMaiuscula(mes)} · ${cadastro.dias_doc === 'todos' ? 'todos os dias do mês' : `${dias.length} ${dias.length === 1 ? 'dia' : 'dias'} com escalados`}`,
    blocos,
    // 6.161.1: a assinatura é de quem o cadastro da escala indica (o nome completo e o posto da ficha, e a função digitada); sem ninguém indicado (ou na unidade de baixo, onde a escala desce: quem assina é da dona, e a de baixo mantém a linha da própria unidade), a linha com "Comandante da {sigla}"
    assinatura: cadastro.da_unidade && cadastro.assinante_nome ? { nome: cadastro.assinante_nome, posto: cadastro.assinante_posto, cargo: cadastro.assinante_funcao } : { nome: null, posto: null, cargo: `Comandante da ${sigla}` },
    rodape: { geradoEm: geradoEm(agora), por: await quemGerou(c, usuarioId) },
  });
  return { pdf, previa, titulo, unidadeId, previas: previa ? [{ escalaId, mes, oficiais: cadastro.oficiais }] : [] };
}

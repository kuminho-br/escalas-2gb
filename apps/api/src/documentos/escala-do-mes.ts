// O documento em PDF da escala do mês (6.161): a escala de uma unidade num mês, como a conta pode vê-la, pelo cadastro do documento (6.160: o título, os militares e os dias). Uma linha por função
// ocupada; com "Dias no documento: todos", o dia vazio mostra as funções da composição com traço. Com "Militares no documento: todos", a lista dos militares da escala vem no fim: os candidatos do
// mês (lotados na unidade, QBMG ou sem quadro, em situação escalável), em ordem de antiguidade, e quem foi escalado sem estar entre eles; quem não foi escalado fica apagado.
import { diasDoDocumento, type DiaDaEscala, type FaixaDoDia } from 'contratos';
import { diasDoMes } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { montarEscalaDoMes } from '../escala/leitura.ts';
import { PODE_SER_ESCALADO, SO_QBMG_OU_SEM_QUADRO } from '../escala/quadros-da-escala.ts';
import { podeVerEscala } from '../escala/visibilidade.ts';
import { ORDEM_DO_TURNO } from '../permutas/texto-do-documento.ts';
import { comandanteDaUnidade } from './comandante.ts';
import { dataDoInstante, geradoEm, horaCurta, linhaDaUnidade, mesComMaiuscula, quemGerou, semanaSemFeira } from './comum.ts';
import { desenharFolhas, type BlocoDaFolha, type DiaNaFolha, type LinhaDoMes } from './folha.ts';

/** O turno da linha: "1º turno · 7h às 19h". */
const textoDoTurno = (f: FaixaDoDia) => {
  const letra = f.turnos[0]?.letra ?? '';
  return `${ORDEM_DO_TURNO[letra] ?? letra} turno · ${horaCurta(f.inicio)} às ${horaCurta(f.fim)}`;
};

/** As linhas de uma faixa: uma por função ocupada (com mais de uma guarnição na faixa, a função leva o nome da guarnição); sem ninguém, as funções da composição, vazias. */
function linhasDaFaixa(f: FaixaDoDia): LinhaDoMes[] {
  const varias = f.guarnicoes.length > 1;
  const rotulo = (guarnicao: string, funcao: string) => (varias ? `${guarnicao} · ${funcao}` : funcao);
  const ocupadas: LinhaDoMes[] = [
    ...f.guarnicoes.flatMap((g) => g.funcoes.flatMap((fn) => fn.ocupantes.map((o) => ({ funcao: rotulo(g.nome, fn.funcao), posto: o.posto, nome: o.nomeGuerra, matricula: o.matricula })))),
    ...f.semPosto.map((o) => ({ funcao: 'Sem posto', posto: o.posto, nome: o.nomeGuerra, matricula: o.matricula })),
  ];
  if (ocupadas.length) return ocupadas;
  const vazias = f.guarnicoes.flatMap((g) => g.funcoes.map((fn) => ({ funcao: rotulo(g.nome, fn.funcao), posto: '', nome: '', matricula: '' })));
  return vazias.length ? vazias : [{ funcao: '', posto: '', nome: '', matricula: '' }];
}

const paraAFolha = (d: DiaDaEscala): DiaNaFolha => ({
  dia: Number(d.data.slice(8, 10)),
  semana: semanaSemFeira(d.data),
  feriado: d.feriado,
  cinza: d.diaDaSemana === 0 || d.diaDaSemana === 6 || Boolean(d.feriado),
  turnos: d.faixas.map((f) => ({ turno: textoDoTurno(f), linhas: linhasDaFaixa(f) })),
});

/** Os militares da escala: os candidatos do mês e quem foi escalado, em ordem de antiguidade. */
async function militaresDaEscala(c: Consulta, unidadeId: string, mes: string, escalados: Set<string>) {
  const dias = diasDoMes(mes);
  const { rows } = await c.query<{ id: string; posto: string; nome_guerra: string; matricula: string }>(
    `select m.id, p.sigla as posto, m.nome_guerra, m.matricula
       from militar m join posto_grad p on p.id = m.posto_grad_id
      where m.id = any($4::uuid[])
         or exists (select 1 from rastreio l where l.militar_id = m.id and l.unidade_id = $1 and l.desde <= $3::date and (l.ate is null or l.ate >= $2::date)
                       and ${PODE_SER_ESCALADO} and ${SO_QBMG_OU_SEM_QUADRO})
      order by p.ordem desc, m.antiguidade nulls last, m.nome_guerra`,
    [unidadeId, dias[0], dias.at(-1), [...escalados]],
  );
  return rows.map((r) => ({ posto: r.posto, nome: r.nome_guerra, matricula: r.matricula, escalado: escalados.has(r.id) }));
}

/** O PDF da escala do mês na unidade do mês; null quando a conta não vê a escala (ou ela ainda é rascunho). */
export async function documentoDaEscala(
  c: Consulta,
  usuarioId: string,
  escalaId: string,
  mes: string,
  unidadeId: string,
  agora: Date = new Date(),
): Promise<{ pdf: Uint8Array; previa: boolean; titulo: string; unidadeId: string; previas: { escalaId: string; mes: string; oficiais: boolean }[] } | null> {
  if (!(await podeVerEscala(c, usuarioId, escalaId, mes, unidadeId))) return null;
  const e = await montarEscalaDoMes(c, escalaId, mes, undefined, unidadeId);
  if (e.estado.estado === 'rascunho') return null;
  const cadastro = (
    await c.query<{ titulo: string; militares_doc: 'todos' | 'escalados'; dias_doc: 'todos' | 'com_escalados'; oficiais: boolean }>(
      "select titulo, militares_doc, dias_doc, (distribuicao <> 'pre_escala') as oficiais from escala where id = $1",
      [escalaId],
    )
  ).rows[0]!;
  const dias = diasDoDocumento(e.dias, cadastro.dias_doc);
  const previa = e.estado.estado === 'previa';
  const { linha, sigla } = await linhaDaUnidade(c, unidadeId);
  const blocos: BlocoDaFolha[] = [{ tipo: 'tabela-do-mes', dias: dias.map(paraAFolha) }];
  if (cadastro.militares_doc === 'todos') {
    const escalados = new Set(e.dias.flatMap((d) => d.faixas.flatMap((f) => [...f.guarnicoes.flatMap((g) => g.funcoes.flatMap((fn) => fn.ocupantes.map((o) => o.militarId))), ...f.semPosto.map((o) => o.militarId)])));
    blocos.push({ tipo: 'militares', militares: await militaresDaEscala(c, unidadeId, mes, escalados) });
  }
  const comandante = await comandanteDaUnidade(c, unidadeId);
  const titulo = cadastro.titulo || e.nome;
  const pdf = await desenharFolhas({
    cabecalho: { linhaDaUnidade: linha, estado: previa ? { previa: true, sigla } : { previa: false, em: e.estado.em ? dataDoInstante(e.estado.em) : '' } },
    titulo,
    subtitulo: `${mesComMaiuscula(mes)} · ${cadastro.dias_doc === 'todos' ? 'todos os dias do mês' : `${dias.length} ${dias.length === 1 ? 'dia' : 'dias'} com escalados`}`,
    blocos,
    assinatura: { nome: comandante?.nome ?? null, posto: comandante?.posto ?? null, cargo: `Comandante da ${sigla}` },
    rodape: { geradoEm: geradoEm(agora), por: await quemGerou(c, usuarioId) },
  });
  return { pdf, previa, titulo, unidadeId, previas: previa ? [{ escalaId, mes, oficiais: cadastro.oficiais }] : [] };
}

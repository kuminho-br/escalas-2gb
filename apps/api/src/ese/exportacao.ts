// A exportação da escala para o ESE (6.264.2): a leitura das alocações do mês numa consulta só, a conferência (o que vai, o que fica de fora, o que falta marcar) e a gravação da exportação. As regras puras
// (montar as linhas, o esperado no ESE, a diferença) são de `dominio`; aqui só se leem os dados e se grava.
import {
  MSG_NADA_MUDOU_NO_ESE,
  MSG_NADA_VAI_AO_ESE,
  MSG_RASCUNHO_NAO_EXPORTA,
  mesParaData,
  recusaDoRecorte,
  somarMeses,
  type ConferenciaDoEse,
  type FaltandoNoEse,
  type ItemDoHistoricoDoEse,
  type ModoDoEse,
  type MotivoDeForaDoEse,
  type TipoDeExportacaoDoEse,
} from 'contratos';
import { absorcoes, chaveDaFaixa, chaveDaLinha, diferenca, doRecorte, esperadoNoEse, montarLinhas, ordenarLinhas, recortesSeCruzam, restringirAoRecorte, type AlocacaoParaOEse, type ExportacaoParaOEsperado, type LinhaDoEse, type OcupacaoDaFaixa, type RecorteDoEse } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { somarDias } from '../datas.ts';
import { blocosDoEse } from './blocos.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { antesDasPermutas } from '../permutas/antes-das-permutas.ts';
import { estadoDoMes, estadoParaAlterar } from '../escala/estado.ts';

/** Quem fez, como a escala diz: "SD FULANO". */
const POR = `(select p.sigla || ' ' || m.nome_guerra from usuario u join militar m on m.id = u.militar_id join posto_grad p on p.id = m.posto_grad_id where u.id = e.feita_por)`;

type LinhaLida = {
  alocacao_id: string; dia: string; inicio: string; fim: string; matricula: string;
  servico_id: string; servico: string; categoria: string | null;
  turno_id: string; letra: string; turno_ese: string | null;
  guarnicao_id: string | null; guarnicao: string | null; funcao_id: string | null; funcao: string | null;
};
type AcumuloLido = { alocacao_id: string; guarnicao_id: string; funcao_id: string; guarnicao: string; funcao: string };
/** O que o bloco usado (o normal da unidade, ou o acumulado quando a guarnição absorve outra no turno) diz para a alocação: o lançamento com o grupo e a função do ESE. */
type DoBloco = { lancamento_id: string | null; lancamento: string | null; grupo: string | null; funcao_ese: string | null; so_no_editar: boolean | null; combinada: boolean };

/**
 * O que a leitura das alocações do mês devolve: as alocações com os textos resolvidos, o que falta marcar nos cadastros e o que veio do acúmulo (6.268.2): as alocações que foram com a função de uma combinação,
 * as guarnições que foram na exportação acumulada (e em quantos dias) e os avisos.
 */
export type LeituraDoEse = { alocacoes: AlocacaoParaOEse[]; faltando: FaltandoNoEse[]; combinadas: Set<string>; acumuladas: { guarnicao: string; dias: number }[]; avisos: string[] };

/** A OME é a da unidade mais próxima, a começar pela própria, que tiver uma marcada (sem tipo fixo); o Ponto-base é o da própria unidade. */
async function omeEPontoBase(c: Consulta, unidadeId: string): Promise<{ ome: string | null; pontoBase: string | null; sigla: string }> {
  const ome = (
    await c.query<{ nome: string }>(
      `select i.nome from unidade a join unidade u on u.id = $1 join ese_item i on i.id = a.ese_ome_id where a.caminho @> u.caminho order by nlevel(a.caminho) desc limit 1`,
      [unidadeId],
    )
  ).rows[0]?.nome ?? null;
  const un = (await c.query<{ sigla: string; ponto_base: string | null }>('select u.sigla, i.nome as ponto_base from unidade u left join ese_item i on i.id = u.ese_ponto_base_id where u.id = $1', [unidadeId])).rows[0]!;
  return { ome, pontoBase: un.ponto_base, sigla: un.sigla };
}

const NOME_DO_MODO: Record<ModoDoEse, string> = { normal: 'Normal', acumulada: 'Acumulada' };
const ptBr = new Intl.Collator('pt-BR');
const listaDeNomes = (nomes: string[]) => (nomes.length <= 1 ? nomes.join('') : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`);
const ddmm = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/**
 * As alocações da escala, da unidade e do mês, com os textos do ESE resolvidos: uma consulta para as alocações, uma para os acúmulos e uma para a unidade, nunca uma por alocação.
 * O lançamento e a função do ESE vêm do bloco que vale para a unidade (6.268.1: `blocosDoEse`, numa consulta para todas as guarnições, mais uma para os textos); a função só vale se pertence ao
 * lançamento que vale (a marcação de outro lançamento conta como faltando).
 *
 * O acúmulo (6.268.2): (1) o militar vai na vaga principal, com a função da combinação "principal + acumuladas" que o bloco marcou (sem a combinação, a marca simples, e a combinação vai para "Falta marcar");
 * as vagas acumuladas não vão. (2) Numa faixa em que todas as vagas ocupadas de uma guarnição H são acúmulos de militares de uma mesma guarnição G (`absorcoes`), a G vai com o bloco acumulado e a H não vai.
 */
export async function lerAlocacoesParaOEse(c: Consulta, escalaId: string, unidadeId: string, mes: string, recorte: RecorteDoEse | null = null): Promise<LeituraDoEse> {
  // o recorte "Alguns dias" (6.292, 6.302) lê só as alocações dos dias dele: o que fica de fora, o que falta marcar e a absorção também ficam restritos a eles
  const inicio = recorte?.de ?? mesParaData(mes);
  const fim = recorte ? somarDias(recorte.ate, 1) : mesParaData(somarMeses(mes, 1));
  const un = await omeEPontoBase(c, unidadeId);
  const { rows: lidas } = await c.query<LinhaLida>(
    `select a.id as alocacao_id, to_char(a.data, 'YYYY-MM-DD') as dia, t.inicio::text as inicio, t.fim::text as fim, m.matricula,
            s.id as servico_id, s.nome as servico, cat.nome as categoria,
            t.id as turno_id, t.letra, tu.nome as turno_ese,
            g.id as guarnicao_id, g.nome as guarnicao, f.id as funcao_id, f.nome as funcao
       from alocacao a
       join militar m on m.id = a.militar_id
       join servico s on s.id = a.servico_id
       join turno t on t.id = a.turno_id
       left join ese_item cat on cat.id = s.ese_categoria_id
       left join ese_item tu on tu.id = t.ese_turno_id
       left join guarnicao g on g.id = a.guarnicao_id
       left join funcao f on f.id = a.funcao_id
      where a.escala_id = $1 and a.unidade_id = $2 and a.data >= $3::date and a.data < $4::date`,
    [escalaId, unidadeId, inicio, fim],
  );
  // 6.321 (C6): o ESE recebe a alocação de antes das permutas autorizadas, na vaga original, completa ou de diferença; a troca é na leitura, para a conferência, a gravação e o script usarem a mesma
  // alocação. Uma consulta só, qualquer que seja o número de alocações; a alocação que o gestor mexeu depois da permuta fica como está
  const antes = await antesDasPermutas(c, lidas.map((r) => r.alocacao_id));
  const rows = lidas.map((r): LinhaLida => {
    const o = antes.get(r.alocacao_id);
    return o ? { ...r, matricula: o.matricula, guarnicao_id: o.guarnicaoId, guarnicao: o.guarnicao, funcao_id: o.funcaoId, funcao: o.funcao } : r;
  });
  // os acúmulos do período, numa consulta: a guarnição e a função de cada vaga acumulada
  const acumulos = (
    await c.query<AcumuloLido>(
      `select x.alocacao_id, x.guarnicao_id, x.funcao_id, g.nome as guarnicao, f.nome as funcao
         from alocacao_acumulo x
         join alocacao a on a.id = x.alocacao_id
         join guarnicao g on g.id = x.guarnicao_id
         join funcao f on f.id = x.funcao_id
        where a.escala_id = $1 and a.unidade_id = $2 and a.data >= $3::date and a.data < $4::date`,
      [escalaId, unidadeId, inicio, fim],
    )
  ).rows;
  const alocacaoDe = new Map(rows.map((r) => [r.alocacao_id, r]));
  const acumulosDe = new Map<string, AcumuloLido[]>();
  for (const x of acumulos) acumulosDe.set(x.alocacao_id, [...(acumulosDe.get(x.alocacao_id) ?? []), x]);
  const nomeDaFuncao = new Map<string, string>([...rows.flatMap((r) => (r.funcao_id ? [[r.funcao_id, r.funcao!] as [string, string]] : [])), ...acumulos.map((x) => [x.funcao_id, x.funcao] as [string, string])]);
  const nomeDaGuarnicao = new Map<string, string>([...rows.flatMap((r) => (r.guarnicao_id ? [[r.guarnicao_id, r.guarnicao!] as [string, string]] : [])), ...acumulos.map((x) => [x.guarnicao_id, x.guarnicao] as [string, string])]);

  // as vagas ocupadas de cada faixa: as alocações com guarnição e os acúmulos delas (a origem do acúmulo é a guarnição da alocação principal)
  const ocupacoes: OcupacaoDaFaixa[] = [
    ...rows.flatMap((r) => (r.guarnicao_id ? [{ data: r.dia, inicio: r.inicio, fim: r.fim, guarnicaoId: r.guarnicao_id, propria: true, origemGuarnicaoId: null }] : [])),
    ...acumulos.map((x) => {
      const r = alocacaoDe.get(x.alocacao_id)!;
      return { data: r.dia, inicio: r.inicio, fim: r.fim, guarnicaoId: x.guarnicao_id, propria: false, origemGuarnicaoId: r.guarnicao_id };
    }),
  ];
  const { absorvidas, misturadas } = absorcoes(ocupacoes);
  const absorventes = new Map([...absorvidas].map(([faixa, hs]) => [faixa, new Set(hs.values())]));

  // os blocos (normal e acumulado) da unidade, de todas as guarnições das alocações de uma vez, e os textos dos itens do ESE em outra consulta
  const guarnicaoIds = [...new Set(rows.flatMap((r) => (r.guarnicao_id ? [r.guarnicao_id] : [])))];
  const blocos = await blocosDoEse(c, unidadeId, guarnicaoIds);
  const idsDosItens = [...new Set([...blocos.values()].flatMap((b) => [b.normal, b.acumulada].flatMap((x) => [...(x.lancamentoId ? [x.lancamentoId] : []), ...x.funcoes.map((f) => f.eseFuncaoId)])))];
  const itens = new Map(
    idsDosItens.length
      ? (await c.query<{ id: string; nome: string; so_no_editar: boolean; pai_nome: string | null }>('select i.id, i.nome, i.so_no_editar, p.nome as pai_nome from ese_item i left join ese_item p on p.id = i.pai_id where i.id = any($1::uuid[])', [idsDosItens])).rows.map((i) => [i.id, i])
      : [],
  );

  // por alocação: o bloco usado (a guarnição absorve outra neste turno e tem o acumulado: o acumulado) e a função (a combinação marcada, ou a marca simples)
  const usadas = new Map<string, { modo: ModoDoEse; acumuladas: string[]; bloco: DoBloco }>();
  const diasAbsorvendo = new Map<string, { comAcumulada: Set<string>; semAcumulada: Set<string> }>();
  for (const r of rows) {
    const doBlocos = r.guarnicao_id ? blocos.get(r.guarnicao_id) : undefined;
    const absorve = r.guarnicao_id !== null && (absorventes.get(chaveDaFaixa(r.dia, r.inicio, r.fim))?.has(r.guarnicao_id) ?? false);
    const modo: ModoDoEse = absorve && doBlocos?.acumulada.lancamentoId ? 'acumulada' : 'normal';
    if (absorve) {
      const d = diasAbsorvendo.get(r.guarnicao_id!) ?? { comAcumulada: new Set<string>(), semAcumulada: new Set<string>() };
      (modo === 'acumulada' ? d.comAcumulada : d.semAcumulada).add(r.dia);
      diasAbsorvendo.set(r.guarnicao_id!, d);
    }
    const bloco = doBlocos?.[modo];
    // as funções acumuladas: as de todas as vagas acumuladas, de qualquer guarnição, sem repetir e em ordem; acumular a própria função principal não muda a combinação
    const acumuladas = [...new Set((acumulosDe.get(r.alocacao_id) ?? []).map((x) => x.funcao_id).filter((f) => f !== r.funcao_id))].sort();
    const lancamento = bloco?.lancamentoId ? itens.get(bloco.lancamentoId) : undefined;
    const marcaDe = (chave: string[]) => bloco?.funcoes.find((f) => f.funcaoId === r.funcao_id && f.acumuladas.join(',') === chave.join(','));
    const combinacao = acumuladas.length ? marcaDe(acumuladas) : undefined;
    const marca = combinacao ?? marcaDe([]);
    const funcaoEse = marca ? itens.get(marca.eseFuncaoId) : undefined;
    usadas.set(r.alocacao_id, {
      modo, acumuladas,
      bloco: { lancamento_id: bloco?.lancamentoId ?? null, lancamento: lancamento?.nome ?? null, grupo: lancamento?.pai_nome ?? null, funcao_ese: funcaoEse?.nome ?? null, so_no_editar: funcaoEse ? funcaoEse.so_no_editar : null, combinada: combinacao !== undefined },
    });
  }

  const alocacoes: AlocacaoParaOEse[] = rows.map((r) => {
    const b = usadas.get(r.alocacao_id)!.bloco;
    return {
      alocacaoId: r.alocacao_id, dia: r.dia, matricula: r.matricula, ome: un.ome, pontoBase: un.pontoBase, categoria: r.categoria, turno: r.turno_ese,
      temGuarnicao: r.guarnicao_id !== null, grupo: b.grupo, lancamento: b.lancamento, funcao: b.funcao_ese, soNoEditar: b.so_no_editar === true,
    };
  });

  // o que falta marcar, uma vez por cadastro (a função "só no Editar" não falta: ela fica de fora de propósito)
  const faltando = new Map<string, FaltandoNoEse>();
  const falta = (f: FaltandoNoEse) => faltando.set(`${f.cadastro}|${f.id}|${f.campo}`, f);
  if (rows.length) {
    if (un.ome === null) falta({ cadastro: 'unidade', id: unidadeId, nome: un.sigla, campo: 'OME (ESE)', onde: '/estrutura' });
    if (un.pontoBase === null) falta({ cadastro: 'unidade', id: unidadeId, nome: un.sigla, campo: 'Ponto-base (ESE)', onde: '/estrutura' });
  }
  const combinadas = new Set<string>();
  for (const r of rows) {
    const { modo, acumuladas, bloco: b } = usadas.get(r.alocacao_id)!;
    if (r.categoria === null) falta({ cadastro: 'servico', id: r.servico_id, nome: r.servico, campo: 'Categoria (ESE)', onde: `/servicos/${r.servico_id}` });
    if (r.turno_ese === null) falta({ cadastro: 'turno', id: r.turno_id, nome: `${r.servico}, turno ${r.letra}`, campo: 'Turno (ESE)', onde: `/servicos/${r.servico_id}` });
    if (r.guarnicao_id && b.lancamento_id === null) falta({ cadastro: 'guarnicao', id: r.guarnicao_id, nome: r.guarnicao!, campo: 'Lançamento (No ESE)', onde: `/guarnicoes/${r.guarnicao_id}` });
    if (r.guarnicao_id && b.lancamento_id && r.funcao_id && b.funcao_ese === null) {
      // na guarnição que vai na exportação acumulada a marca que falta pode ser a do bloco acumulado: a falta diz de qual bloco
      falta({ cadastro: 'funcao', id: `${r.guarnicao_id}:${modo}:${r.funcao_id}`, nome: `${r.guarnicao}, ${r.funcao}`, campo: modo === 'acumulada' ? 'Função (No ESE, bloco acumulado)' : 'Função (No ESE)', onde: `/guarnicoes/${r.guarnicao_id}` });
    }
    if (b.combinada) combinadas.add(r.alocacao_id);
    else if (r.guarnicao_id && b.lancamento_id && r.funcao_id && acumuladas.length) {
      const nomes = acumuladas.map((f) => nomeDaFuncao.get(f)!).sort(ptBr.compare).join(' + ');
      falta({
        cadastro: 'combinacao', id: `${r.guarnicao_id}:${modo}:${r.funcao_id}+${acumuladas.join(',')}`, nome: r.guarnicao!, campo: 'Combinação (No ESE)', onde: `/guarnicoes/${r.guarnicao_id}`,
        // sem a marca simples da função principal o militar nem sai na exportação: o texto diz isso, e não que ele "vai como" a principal
        texto: `${r.guarnicao}: a combinação ${r.funcao} + ${nomes} no bloco ${NOME_DO_MODO[modo]} (${b.funcao_ese === null ? 'fica de fora' : `vai como ${r.funcao}`} enquanto não marcar).`,
      });
    }
  }
  const acumuladasNaExportacao: { guarnicao: string; dias: number }[] = [];
  for (const [guarnicaoId, d] of diasAbsorvendo) {
    const nome = nomeDaGuarnicao.get(guarnicaoId)!;
    if (d.comAcumulada.size) acumuladasNaExportacao.push({ guarnicao: nome, dias: d.comAcumulada.size });
    if (d.semAcumulada.size) {
      falta({
        cadastro: 'acumulada', id: guarnicaoId, nome, campo: 'Exportação acumulada (No ESE)', onde: `/guarnicoes/${guarnicaoId}`,
        texto: `${nome}: a exportação acumulada (foi na normal em ${d.semAcumulada.size} ${d.semAcumulada.size === 1 ? 'dia' : 'dias'}).`,
      });
    }
  }
  acumuladasNaExportacao.sort((x, y) => ptBr.compare(x.guarnicao, y.guarnicao));

  // as guarnições cujas vagas foram acumuladas por militares de duas guarnições ou mais: essa guarnição vai na exportação normal. Um aviso por guarnição, por conjunto de origens e por turno, com os dias juntos e em ordem
  const turnoDaFaixa = new Map<string, string>();
  for (const r of rows) if (r.turno_ese) turnoDaFaixa.set(chaveDaFaixa(r.dia, r.inicio, r.fim), r.turno_ese);
  const misturadasJuntas = new Map<string, { guarnicao: string; origens: string[]; turno: string; dias: Set<string> }>();
  for (const m of misturadas) {
    const turno = turnoDaFaixa.get(chaveDaFaixa(m.faixa.data, m.faixa.inicio, m.faixa.fim)) ?? `${m.faixa.inicio.slice(0, 5)} às ${m.faixa.fim.slice(0, 5)}`;
    const origens = m.origens.map((o) => nomeDaGuarnicao.get(o)!).sort(ptBr.compare);
    const chave = [m.guarnicao, ...origens, turno].join('|');
    const junto = misturadasJuntas.get(chave) ?? { guarnicao: nomeDaGuarnicao.get(m.guarnicao)!, origens, turno, dias: new Set<string>() };
    junto.dias.add(m.faixa.data);
    misturadasJuntas.set(chave, junto);
  }
  const avisos = [...misturadasJuntas.values()].map((j) => {
    const dias = listaDeNomes([...j.dias].sort().map(ddmm));
    return `${j.guarnicao} em ${dias}, ${j.turno}: as vagas foram acumuladas por militares de ${listaDeNomes(j.origens)}, e a ${j.guarnicao} vai na exportação normal.`;
  });
  return { alocacoes, faltando: [...faltando.values()], combinadas, acumuladas: acumuladasNaExportacao, avisos };
}

type Cadeia = { cadeia: ExportacaoParaOEsperado[]; ultima: { id: string; em: string; por: string | null; tipo: TipoDeExportacaoDoEse; recorte: RecorteDoEse | null } | null };

/** Os dois campos do banco (`dia` e `ate`, nulos juntos) viram o recorte. */
const recorteDoBanco = (dia: string | null, ate: string | null): RecorteDoEse | null => (dia === null ? null : { de: dia, ate: ate ?? dia });

/**
 * As exportações da escala no mês (da última completa do mês inteiro em diante, da mais antiga para a mais nova) com as linhas de cada uma: a base da diferença. Duas consultas, qualquer que seja o tamanho da
 * cadeia. A completa de alguns dias (6.292, 6.302) não recomeça a cadeia: ela só recomeça aqueles dias dentro do esperado. `ultima` é a última exportação que cobriu algum dia do recorte
 * (`recortesSeCruzam`: o mês inteiro cruza com tudo); sem recorte, qualquer uma (a completa do mês repetiria o que ela lançou).
 */
export async function cadeiaDeExportacoes(c: Consulta, escalaId: string, unidadeId: string, mes: string, recorte: RecorteDoEse | null = null): Promise<Cadeia> {
  const bruto = (
    await c.query<{ id: string; tipo: TipoDeExportacaoDoEse; dia: string | null; ate: string | null; em: string; por: string | null }>(
      `select e.id, e.tipo, to_char(e.dia, 'YYYY-MM-DD') as dia, to_char(e.ate, 'YYYY-MM-DD') as ate, to_char(e.feita_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as em, ${POR} as por
         from ese_exportacao e where e.escala_id = $1 and e.unidade_id = $2 and e.mes = $3::date order by e.feita_em, e.id`,
      [escalaId, unidadeId, mesParaData(mes)],
    )
  ).rows;
  const todas = bruto.map(({ dia, ate, ...resto }) => ({ ...resto, recorte: recorteDoBanco(dia, ate) }));
  if (!todas.length) return { cadeia: [], ultima: null };
  const ultimaCompletaDoMes = todas.map((e) => e.tipo === 'completa' && e.recorte === null).lastIndexOf(true);
  const daCadeia = todas.slice(Math.max(0, ultimaCompletaDoMes));
  const linhas = (
    await c.query<{ exportacao_id: string; acao: 'incluir' | 'tirar' } & Record<keyof LinhaDoEse, string>>(
      `select exportacao_id, acao, to_char(dia, 'YYYY-MM-DD') as dia, ome, ponto_base as "pontoBase", grupo, lancamento, turno, categoria, funcao, matricula
         from ese_exportacao_linha where exportacao_id = any($1::uuid[])`,
      [daCadeia.map((e) => e.id)],
    )
  ).rows;
  const cadeia = daCadeia.map((e) => {
    const doItem = linhas.filter((l) => l.exportacao_id === e.id);
    const linha = ({ exportacao_id: _e, acao: _a, ...l }: (typeof doItem)[number]): LinhaDoEse => l;
    return { tipo: e.tipo, recorte: e.recorte, incluir: doItem.filter((l) => l.acao === 'incluir').map(linha), tirar: doItem.filter((l) => l.acao === 'tirar').map(linha) };
  });
  const cobrindo = todas.filter((e) => recortesSeCruzam(e.recorte, recorte));
  const ultima = cobrindo[cobrindo.length - 1];
  return { cadeia, ultima: ultima ? { id: ultima.id, em: ultima.em, por: ultima.por, tipo: ultima.tipo, recorte: ultima.recorte } : null };
}

/** O que a exportação mandaria agora: as linhas da escala, o que fica de fora e, conforme o tipo, o que incluir e o que tirar à mão. */
export async function calcularExportacao(c: Consulta, escalaId: string, unidadeId: string, mes: string, tipo: TipoDeExportacaoDoEse, recorte: RecorteDoEse | null = null) {
  const leitura = await lerAlocacoesParaOEse(c, escalaId, unidadeId, mes, recorte);
  const { linhas, deFora } = montarLinhas(leitura.alocacoes);
  const atuais: LinhaDoEse[] = doRecorte(linhas.map(({ alocacaoId: _a, ...l }) => l), recorte);
  const base = await cadeiaDeExportacoes(c, escalaId, unidadeId, mes, recorte);
  // a diferença de alguns dias compara só esses dias (o esperado dos outros dias não entra); a do mês, o esperado inteiro
  const esperado = recorte === null ? esperadoNoEse(base.cadeia) : restringirAoRecorte(esperadoNoEse(base.cadeia), recorte);
  const { incluir, tirar } = tipo === 'completa' ? { incluir: atuais, tirar: [] as LinhaDoEse[] } : diferenca(esperado, atuais);
  const doAlocacao = new Map(linhas.map((l) => [chaveDaLinha(l), l.alocacaoId]));
  const foraPorMotivo = new Map<MotivoDeForaDoEse, number>();
  for (const f of deFora) foraPorMotivo.set(f.motivo, (foraPorMotivo.get(f.motivo) ?? 0) + 1);
  // as linhas que foram com a função de uma combinação (nos dias do recorte)
  const combinadas = doRecorte(linhas, recorte).filter((l) => leitura.combinadas.has(l.alocacaoId)).length;
  return { leitura, incluir, tirar, doAlocacao, base, foraPorMotivo, combinadas };
}

const blocosDe = (linhas: LinhaDoEse[]) => new Set(linhas.map((l) => JSON.stringify([l.ome, l.pontoBase, l.grupo, l.lancamento, l.turno, l.dia]))).size;

/** O aviso de quando já houve exportação de algum dia do recorte e se pede a completa: ela lança tudo de novo (com alguns dias, esses dias). */
function avisoDaCompleta(tipo: TipoDeExportacaoDoEse, recorte: RecorteDoEse | null, ultima: Cadeia['ultima']): string | null {
  if (tipo !== 'completa' || !ultima) return null;
  const quando = ultima.em.slice(0, 10).split('-').reverse().join('/');
  const curto = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
  if (recorte && recorte.de === recorte.ate) return `O dia ${curto(recorte.de)} já foi exportado em ${quando}: a completa lança o dia todo de novo e pode repetir militares no ESE. Prefira Só a diferença.`;
  if (recorte) return `Os dias de ${curto(recorte.de)} a ${curto(recorte.ate)} já foram exportados em ${quando}: a completa lança esses dias de novo e pode repetir militares no ESE. Prefira Só a diferença.`;
  return `O ESE já recebeu esta escala em ${quando}. A completa lança tudo de novo e pode repetir militares no ESE: prefira Só a diferença.`;
}

/** A conferência antes de gerar o script. O rascunho é 409. */
export async function conferir(c: Consulta, escalaId: string, unidadeId: string, mes: string, tipo: TipoDeExportacaoDoEse, recorte: RecorteDoEse | null = null): Promise<ConferenciaDoEse> {
  const estado = await estadoDoMes(c, escalaId, mes, unidadeId);
  if (estado.estado === 'rascunho') throw new Recusa(MSG_RASCUNHO_NAO_EXPORTA);
  const r = await calcularExportacao(c, escalaId, unidadeId, mes, tipo, recorte);
  return {
    tipo,
    recorte,
    incluir: r.incluir.length,
    blocos: blocosDe(r.incluir),
    tirar: r.tirar.length,
    deFora: [...r.foraPorMotivo].map(([motivo, quantidade]) => ({ motivo, quantidade })).sort((a, b) => b.quantidade - a.quantidade),
    faltando: r.leitura.faltando,
    combinadas: r.combinadas,
    acumuladas: r.leitura.acumuladas,
    avisos: r.leitura.avisos,
    anterior: r.base.ultima ? { em: r.base.ultima.em, por: r.base.ultima.por, tipo: r.base.ultima.tipo, recorte: r.base.ultima.recorte } : null,
    avisoDaCompleta: avisoDaCompleta(tipo, recorte, r.base.ultima),
  };
}

/**
 * Grava a exportação e as linhas, na transação do pedido. Duas exportações da mesma escala, unidade e mês esperam uma pela outra (a segunda já vê a primeira como base) e todas esperam a passagem de
 * estado em curso (a trava compartilhada do estado). Sem linha a incluir nem a tirar, não grava e responde 409. `recorte` são os "Alguns dias" (6.292, 6.302): a exportação guarda o primeiro e o último dia
 * e leva só as linhas deles (nulo é o mês inteiro). O modo ensaio saiu: toda exportação é gravada.
 */
export async function gravarExportacao(tx: Consulta, escalaId: string, unidadeId: string, mes: string, tipo: TipoDeExportacaoDoEse, recorte: RecorteDoEse | null, usuarioId: string): Promise<{ id: string; em: string; incluir: LinhaDoEse[]; tirar: LinhaDoEse[] }> {
  const recusa = recusaDoRecorte(recorte?.de ?? null, recorte?.ate ?? null, mes);
  if (recusa) throw new Recusa(recusa);
  const estado = await estadoParaAlterar(tx, escalaId, mes, unidadeId);
  if (estado.estado === 'rascunho') throw new Recusa(MSG_RASCUNHO_NAO_EXPORTA);
  await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`ese|${escalaId}|${mesParaData(mes)}|${unidadeId}`]);
  const r = await calcularExportacao(tx, escalaId, unidadeId, mes, tipo, recorte);
  if (!r.incluir.length && !r.tirar.length) throw new Recusa(tipo === 'diferenca' && r.base.ultima ? MSG_NADA_MUDOU_NO_ESE : MSG_NADA_VAI_AO_ESE);
  const { id, em } = (
    await tx.query<{ id: string; em: string }>(
      // `clock_timestamp()` (e não o `now()` do começo da transação): a hora é a de depois da trava, então a ordem das exportações é a ordem em que elas se enxergaram
      `insert into ese_exportacao (escala_id, unidade_id, mes, tipo, dia, ate, estado_da_escala, feita_em, feita_por, base_id, incluir, tirar)
       values ($1, $2, $3::date, $4, $10::date, $11::date, $5, clock_timestamp(), $6, $7, $8, $9)
       returning id, to_char(feita_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as em`,
      [escalaId, unidadeId, mesParaData(mes), tipo, estado.estado, usuarioId, r.base.ultima?.id ?? null, r.incluir.length, r.tirar.length, recorte?.de ?? null, recorte?.ate ?? null],
    )
  ).rows[0]!;
  // todas as linhas de uma vez (unnest): mil linhas não são mil comandos
  const grava = async (acao: 'incluir' | 'tirar', linhas: LinhaDoEse[]) => {
    if (!linhas.length) return;
    const col = (f: (l: LinhaDoEse) => string) => linhas.map(f);
    await tx.query(
      `insert into ese_exportacao_linha (exportacao_id, acao, dia, ome, ponto_base, grupo, lancamento, turno, categoria, funcao, matricula, alocacao_id)
       select $1, $2, d::date, o, p, g, l, t, c, f, m, a::uuid
         from unnest($3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::text[]) as x (d, o, p, g, l, t, c, f, m, a)`,
      [id, acao, col((l) => l.dia), col((l) => l.ome), col((l) => l.pontoBase), col((l) => l.grupo), col((l) => l.lancamento), col((l) => l.turno), col((l) => l.categoria), col((l) => l.funcao), col((l) => l.matricula),
        linhas.map((l) => (acao === 'incluir' ? r.doAlocacao.get(chaveDaLinha(l)) ?? null : null))],
    );
  };
  await grava('incluir', r.incluir);
  await grava('tirar', r.tirar);
  return { id, em, incluir: r.incluir, tirar: r.tirar };
}

/** O histórico das exportações da escala no mês, da mais nova para a mais velha. */
export async function historicoDaEscala(c: Consulta, escalaId: string, unidadeId: string, mes: string): Promise<ItemDoHistoricoDoEse[]> {
  const { rows } = await c.query<Omit<ItemDoHistoricoDoEse, 'recorte'> & { dia: string | null; ate: string | null }>(
    `select e.id, e.tipo, to_char(e.dia, 'YYYY-MM-DD') as dia, to_char(e.ate, 'YYYY-MM-DD') as ate, to_char(e.feita_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as em, ${POR} as por, e.estado_da_escala as "estadoDaEscala", e.incluir, e.tirar
       from ese_exportacao e where e.escala_id = $1 and e.unidade_id = $2 and e.mes = $3::date order by e.feita_em desc, e.id desc`,
    [escalaId, unidadeId, mesParaData(mes)],
  );
  return rows.map(({ dia, ate, ...resto }) => ({ ...resto, recorte: recorteDoBanco(dia, ate) }));
}

/** Uma exportação gravada: o que ela mandou incluir e o que mandou tirar, e onde ela é (para a permissão). `null` se não existe. */
export async function exportacaoGravada(c: Consulta, id: string): Promise<{ id: string; tipo: TipoDeExportacaoDoEse; recorte: RecorteDoEse | null; em: string; escalaId: string; unidadeId: string; escala: string; incluir: LinhaDoEse[]; tirar: LinhaDoEse[] } | null> {
  const e = (
    await c.query<{ id: string; tipo: TipoDeExportacaoDoEse; dia: string | null; ate: string | null; em: string; escalaId: string; unidadeId: string; escala: string }>(
      `select e.id, e.tipo, to_char(e.dia, 'YYYY-MM-DD') as dia, to_char(e.ate, 'YYYY-MM-DD') as ate, to_char(e.feita_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as em, e.escala_id as "escalaId", e.unidade_id as "unidadeId", es.nome as escala
         from ese_exportacao e join escala es on es.id = e.escala_id where e.id = $1`,
      [id],
    )
  ).rows[0];
  if (!e) return null;
  const linhas = (
    await c.query<{ acao: 'incluir' | 'tirar' } & Record<keyof LinhaDoEse, string>>(
      `select acao, to_char(dia, 'YYYY-MM-DD') as dia, ome, ponto_base as "pontoBase", grupo, lancamento, turno, categoria, funcao, matricula from ese_exportacao_linha where exportacao_id = $1`,
      [id],
    )
  ).rows;
  const linha = ({ acao: _a, ...l }: (typeof linhas)[number]): LinhaDoEse => l;
  // as linhas voltam na mesma ordem em que o script as agrupou: o número do bloco é o que se usa para retomar
  const { dia, ate, ...resto } = e;
  return { ...resto, recorte: recorteDoBanco(dia, ate), incluir: ordenarLinhas(linhas.filter((l) => l.acao === 'incluir').map(linha)), tirar: ordenarLinhas(linhas.filter((l) => l.acao === 'tirar').map(linha)) };
}

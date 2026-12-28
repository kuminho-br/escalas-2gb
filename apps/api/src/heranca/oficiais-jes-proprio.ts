// 6.313.1: o JES próprio dos oficiais e o Saldo comum (spec da escala dos oficiais, seção 3). O que o script `oficiais-jes-proprio` faz, separado dele para o teste rodar no banco de teste.
// Para cada escala de rodada de cotas:
//  - o serviço lançado antes que também está numa escala que não é de rodada (o JES das praças) ganha um serviço próprio, o "JES Oficiais": uma CÓPIA (não uma adaptação, que esconderia o JES das praças da
//    mesma unidade), na unidade da escala. A escala passa a ligá-lo, com o mesmo papel e a mesma ordem; a cota da unidade no JES e as alocações da escala nele, dos meses de `--desde` em diante, passam para ele;
//  - o serviço do saldo da escala passa a ser o Saldo comum (o serviço do papel Operacional da unidade), com as alocações dos meses abertos (rascunho e prévia); os publicados ou remessados não mudam.
// SEM `--aplicar` é só a PRÉVIA: tudo roda dentro de uma transação que termina em `rollback`. Com `--aplicar`, grava só se nada foi recusado e as conferências do fim batem; senão, desfaz tudo.
// Uso único, como o das fusões. A prévia também lista os militares num quadro que não é QOC, QOA nem QBMG (serve à 6.313.2) e as alocações antes de `--desde` que ficam no JES.
import { writeFile } from 'node:fs/promises';
import type { Banco, Consulta } from '../banco/banco.ts';
import { chaveDaCotaSql } from '../cadastros/chave-da-cota.ts';
import { nomeNaLinha, textoDoNomeNaLinha } from '../cadastros/nome-na-linha.ts';
import { ehDoPapelSql, servicosDosPapeis } from '../cadastros/servico-do-papel.ts';
import { hojeRecife } from '../datas.ts';
import { rotulosDoBanco } from '../importacao/caminho-da-unidade.ts';
import { ESPELHO_PAPEL, SCHEMA_ESPELHO } from '../laboratorio/constantes.ts';
import { postoCurto } from '../oficiais/participantes.ts';
import { abrirEsquema } from './levantamento.ts';

export const DESDE_PADRAO = '2026-12';
export const SAIDA_DO_JES_PROPRIO = 'oficiais-jes-proprio.md';
/** O sufixo do serviço próprio dos oficiais: "JES" vira "JES Oficiais". */
export const SUFIXO_DOS_OFICIAIS = 'Oficiais';

export type ArgumentosDoJesProprio = { desde: string; saida: string; esquema: string; aplicar: boolean };
/** `--desde <aaaa-mm>` (padrão 2026-12), `--saida <arquivo.md>` (padrão `oficiais-jes-proprio.md`), `--esquema <nome>` (padrão `public`) e `--aplicar` (sem ele, é só a prévia). */
export function argumentosDoJesProprio(argv: string[]): ArgumentosDoJesProprio {
  const comValor = new Set(['--desde', '--saida', '--esquema']);
  const desconhecido = argv.find((a, i) => a.startsWith('--') && a !== '--aplicar' && !comValor.has(a) && !(i > 0 && comValor.has(argv[i - 1]!)));
  if (desconhecido) throw new Error(`Argumento desconhecido: ${desconhecido}. Use --desde <aaaa-mm>, --saida <arquivo.md>, --esquema <nome> e --aplicar.`);
  const valor = (nome: string): string | undefined => {
    const i = argv.indexOf(nome);
    if (i < 0) return undefined;
    const v = argv[i + 1];
    if (!v || v.startsWith('--')) throw new Error(`Falta o valor de ${nome}.`);
    return v;
  };
  const desde = valor('--desde') ?? DESDE_PADRAO;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(desde)) throw new Error(`--desde precisa ser um mês no formato aaaa-mm (veio "${desde}").`);
  return { desde, saida: valor('--saida') ?? SAIDA_DO_JES_PROPRIO, esquema: valor('--esquema') ?? 'public', aplicar: argv.includes('--aplicar') };
}

export type PorMes = { mes: string; n: number };
export type JesPlanejado = {
  servicoId: string;
  nome: string;
  novoNome: string;
  /** a cota da unidade da escala nesse serviço, por mês, de `--desde` em diante: o que passa para o serviço novo, com a mesma quantidade */
  cotas: { mes: string; quantidade: number }[];
  /** as alocações da escala nele, de `--desde` em diante, por mês */
  alocacoes: PorMes[];
  /** a cota do mês anterior a `--desde` acumula para o mês seguinte: a sobra dela fica no serviço antigo e não passa para o serviço novo (a conta de `--desde` fica sem ela) */
  sobraDoMesAnterior: boolean;
  /** as alocações da escala nele antes de `--desde`: ficam no serviço antigo, que sai da escala */
  alocacoesAntes: number;
  recusa: string | null;
};
export type SaldoPlanejado = {
  servicoId: string;
  nome: string;
  /** o serviço do saldo já é o serviço do papel Operacional da unidade ("o Saldo já é o comum") */
  jaComum: boolean;
  comumId: string | null;
  comumNome: string | null;
  /** as alocações dos meses abertos (rascunho e prévia) que acompanham a troca, por mês */
  alocacoes: PorMes[];
  /** as alocações dos meses publicados ou remessados, que ficam no serviço antigo */
  alocacoesFechadas: number;
  recusa: string | null;
  /** o que impede ou dispensa a troca sem ser uma recusa (a unidade sem serviço do papel Operacional) */
  nota: string | null;
};
export type EscalaPlanejada = { escalaId: string; escala: string; unidadeId: string; unidade: string; jes: JesPlanejado[]; saldo: SaldoPlanejado | null };
export type MilitarForaDosQuadros = { militar: string; quadro: string; lotacao: string };
export type PlanoDoJesProprio = { desde: string; escalas: EscalaPlanejada[]; quadrosFora: MilitarForaDosQuadros[] };

type LinhaDaEscala = { id: string; nome: string; unidade_id: string };
type ServicoDaEscalaLido = { servico_id: string; nome: string; papel: string | null; compartilhado: boolean };

const ABERTO = `not exists (select 1 from escala_estado e where e.escala_id = a.escala_id and e.mes = date_trunc('month', a.data)::date and e.estado in ('publicada', 'retificada', 'remessada'))`;
const MES = "to_char(date_trunc('month', a.data), 'YYYY-MM')";

async function alocacoesPorMes(c: Consulta, escalaId: string, servicoId: string, desde: string | null, filtro = ''): Promise<PorMes[]> {
  const { rows } = await c.query<{ mes: string; n: number }>(
    `select ${MES} as mes, count(*)::int as n from alocacao a
      where a.escala_id = $1 and a.servico_id = $2 ${desde ? 'and a.data >= $3::date' : ''} ${filtro}
      group by 1 order by 1`,
    desde ? [escalaId, servicoId, `${desde}-01`] : [escalaId, servicoId],
  );
  return rows;
}
const total = (l: PorMes[]) => l.reduce((n, x) => n + x.n, 0);

/** Lê o que o script faria, sem gravar nada. */
export async function planejarJesProprio(c: Consulta, desde: string): Promise<PlanoDoJesProprio> {
  const hoje = hojeRecife();
  const escalas = (await c.query<LinhaDaEscala>("select e.id, e.nome, e.unidade_id from escala e where e.distribuicao = 'rodada_de_cotas' order by e.nome")).rows;
  const rotulo = await rotulosDoBanco(c, hoje, [...new Set(escalas.map((e) => e.unidade_id))]);
  const planejadas: EscalaPlanejada[] = [];
  for (const e of escalas) {
    const servicos = (
      await c.query<ServicoDaEscalaLido>(
        `select es.servico_id, s.nome, es.papel,
                exists (select 1 from escala_servico x join escala ex on ex.id = x.escala_id where x.servico_id = es.servico_id and ex.distribuicao <> 'rodada_de_cotas') as compartilhado
           from escala_servico es join servico s on s.id = es.servico_id where es.escala_id = $1 order by es.ordem`,
        [e.id],
      )
    ).rows;
    const jes: JesPlanejado[] = [];
    for (const s of servicos.filter((x) => x.papel === 'lancado_antes' && x.compartilhado)) {
      const novoNome = `${s.nome} ${SUFIXO_DOS_OFICIAIS}`;
      const igual = await nomeNaLinha(c, 'servico', e.unidade_id, novoNome);
      const cotas = (
        await c.query<{ mes: string; quantidade: number }>(
          `select to_char(c.mes, 'YYYY-MM') as mes, sum(c.quantidade)::int as quantidade from cota c
            where c.unidade_id = $1 and c.mes >= $3::date and ${chaveDaCotaSql('c.servico_id', 'c.unidade_id', 'c.mes')} = ${chaveDaCotaSql('$2::uuid', 'c.unidade_id', 'c.mes')}
            group by 1 order by 1`,
          [e.unidade_id, s.servico_id, `${desde}-01`],
        )
      ).rows;
      const antes = (await c.query<{ n: number }>("select count(*)::int as n from alocacao where escala_id = $1 and servico_id = $2 and data < $3::date", [e.id, s.servico_id, `${desde}-01`])).rows[0]!.n;
      const sobra = (
        await c.query<{ ok: boolean }>(
          `select exists (select 1 from cota c where c.unidade_id = $1 and c.mes = ($3::date - interval '1 month')::date and c.acumula
                     and ${chaveDaCotaSql('c.servico_id', 'c.unidade_id', 'c.mes')} = ${chaveDaCotaSql('$2::uuid', 'c.unidade_id', 'c.mes')}) as ok`,
          [e.unidade_id, s.servico_id, `${desde}-01`],
        )
      ).rows[0]!.ok;
      jes.push({ servicoId: s.servico_id, nome: s.nome, novoNome, cotas, alocacoes: await alocacoesPorMes(c, e.id, s.servico_id, desde), sobraDoMesAnterior: sobra, alocacoesAntes: antes, recusa: igual ? textoDoNomeNaLinha(igual) : null });
    }
    const doSaldo = servicos.find((x) => x.papel === 'saldo');
    let saldo: SaldoPlanejado | null = null;
    if (doSaldo) {
      const jaComum = (await c.query<{ ok: boolean }>(`select ${ehDoPapelSql('operacional', '$1::uuid', '$2::uuid')} as ok`, [doSaldo.servico_id, e.unidade_id])).rows[0]!.ok;
      const comumId = jaComum ? doSaldo.servico_id : (await servicosDosPapeis(c, e.unidade_id)).operacional;
      const comumNome = comumId ? ((await c.query<{ nome: string }>('select nome from servico where id = $1', [comumId])).rows[0]?.nome ?? null) : null;
      const abertas = jaComum ? [] : await alocacoesPorMes(c, e.id, doSaldo.servico_id, null, `and ${ABERTO}`);
      const todas = jaComum ? [] : await alocacoesPorMes(c, e.id, doSaldo.servico_id, null);
      let recusa: string | null = null;
      if (!jaComum && comumId) {
        // cada alocação que acompanha a troca precisa de um turno da mesma letra no Saldo comum
        const semLetra = (
          await c.query<{ letra: string }>(
            `select distinct t.letra from alocacao a join turno t on t.id = a.turno_id
              where a.escala_id = $1 and a.servico_id = $2 and ${ABERTO} and not exists (select 1 from turno x where x.servico_id = $3 and x.letra = t.letra)`,
            [e.id, doSaldo.servico_id, comumId],
          )
        ).rows;
        if (semLetra.length) recusa = `O Saldo comum "${comumNome}" não tem o turno ${semLetra.map((l) => l.letra).join(', ')} das alocações que acompanham a troca.`;
      }
      saldo = {
        servicoId: doSaldo.servico_id, nome: doSaldo.nome, jaComum, comumId, comumNome, alocacoes: abertas, alocacoesFechadas: total(todas) - total(abertas), recusa,
        nota: !jaComum && !comumId ? 'A unidade não tem serviço do papel Operacional: o Saldo da escala não é trocado.' : null,
      };
    }
    planejadas.push({ escalaId: e.id, escala: e.nome, unidadeId: e.unidade_id, unidade: rotulo.get(e.unidade_id) ?? e.unidade_id, jes, saldo });
  }

  // spec 2.5: os militares das unidades das escalas de rodada que estão num quadro que não é QOC, QOA nem QBMG (a regra única de oficial e praça só muda o resultado para eles)
  const quadrosFora: MilitarForaDosQuadros[] = [];
  const vistos = new Set<string>();
  for (const unidadeId of new Set(escalas.map((e) => e.unidade_id))) {
    const { rows } = await c.query<{ id: string; posto: string; nome_guerra: string; quadro: string; unidade_id: string }>(
      `select distinct on (m.id) m.id, p.sigla as posto, m.nome_guerra, q.sigla as quadro, r.unidade_id
         from rastreio r
         join militar m on m.id = r.militar_id join posto_grad p on p.id = m.posto_grad_id
         join quadro q on q.id = r.quadro_id and q.sigla not in ('QOC', 'QOA', 'QBMG')
         join situacao_militar sm on sm.id = r.situacao_id and sm.escalavel
         join unidade un on un.id = r.unidade_id join unidade alvo on alvo.id = $1
        where un.caminho <@ alvo.caminho and r.desde <= $2::date and (r.ate is null or r.ate >= $2::date)
        order by m.id, r.desde desc`,
      [unidadeId, hoje],
    );
    const lotacoes = await rotulosDoBanco(c, hoje, [...new Set(rows.map((r) => r.unidade_id))]);
    for (const r of rows) {
      if (vistos.has(r.id)) continue;
      vistos.add(r.id);
      quadrosFora.push({ militar: `${postoCurto(r.posto)} ${r.nome_guerra}`, quadro: r.quadro, lotacao: lotacoes.get(r.unidade_id) ?? r.unidade_id });
    }
  }
  quadrosFora.sort((a, b) => a.quadro.localeCompare(b.quadro) || a.militar.localeCompare(b.militar, 'pt-BR'));
  return { desde, escalas: planejadas, quadrosFora };
}

export type Contagens = { alocacoesDaEscala: number; alocacoesDeOutras: number; cotasDaUnidade: number; alocacoesNoJes: number; cotasNoJes: number; alocacoesNoNovo: number; cotasNoNovo: number };

async function contar(c: Consulta, e: EscalaPlanejada, desde: string, jesId: string, novoId: string | null): Promise<Contagens> {
  const un = (sql: string, p: unknown[]) => c.query<{ n: number }>(sql, p).then((r) => r.rows[0]!.n);
  const inicio = `${desde}-01`;
  return {
    alocacoesDaEscala: await un('select count(*)::int as n from alocacao where escala_id = $1', [e.escalaId]),
    alocacoesDeOutras: await un('select count(*)::int as n from alocacao where escala_id is distinct from $1', [e.escalaId]),
    cotasDaUnidade: await un('select coalesce(sum(quantidade), 0)::int as n from cota where unidade_id = $1', [e.unidadeId]),
    alocacoesNoJes: await un('select count(*)::int as n from alocacao where escala_id = $1 and servico_id = $2 and data >= $3::date', [e.escalaId, jesId, inicio]),
    cotasNoJes: await un('select coalesce(sum(quantidade), 0)::int as n from cota where unidade_id = $1 and servico_id = $2 and mes >= $3::date', [e.unidadeId, jesId, inicio]),
    alocacoesNoNovo: novoId ? await un('select count(*)::int as n from alocacao where escala_id = $1 and servico_id = $2 and data >= $3::date', [e.escalaId, novoId, inicio]) : 0,
    cotasNoNovo: novoId ? await un('select coalesce(sum(quantidade), 0)::int as n from cota where unidade_id = $1 and servico_id = $2 and mes >= $3::date', [e.unidadeId, novoId, inicio]) : 0,
  };
}

/** O que a execução fez, para o relatório e as conferências. */
export type Execucao = { jesCriados: { escala: string; nome: string; id: string }[]; saldosTrocados: { escala: string; de: string; para: string }[]; conferencias: string[] };

/** Move as alocações de um serviço da escala para outro, com o turno da mesma letra. `filtro` limita (data a partir de `desde`, ou só os meses abertos). */
async function moverAlocacoes(tx: Consulta, escalaId: string, de: string, para: string, filtro: string, parametros: unknown[]): Promise<number> {
  const r = await tx.query(
    `update alocacao a set servico_id = $3, turno_id = tn.id
       from turno tj join turno tn on tn.servico_id = $3 and tn.letra = tj.letra
      where a.turno_id = tj.id and a.escala_id = $1 and a.servico_id = $2 ${filtro}
      returning a.id`,
    [escalaId, de, para, ...parametros],
  );
  return r.rows.length;
}

/** Grava o plano e confere. As conferências que falham voltam em `conferencias`, e quem chama desfaz tudo. */
export async function executarJesProprio(tx: Consulta, plano: PlanoDoJesProprio): Promise<Execucao> {
  const execucao: Execucao = { jesCriados: [], saldosTrocados: [], conferencias: [] };
  const inicio = `${plano.desde}-01`;
  for (const e of plano.escalas) {
    for (const j of e.jes) {
      if (j.recusa) continue;
      const antes = await contar(tx, e, plano.desde, j.servicoId, null);
      const novo = (
        await tx.query<{ id: string }>(
          `insert into servico (unidade_id, nome, tipo, operacao, rotulo_impressao, cor, ativo, tira_do_expediente, sem_escala, considera_voluntariado, ese_categoria_id, quem_tira)
           select $2, $3, tipo, operacao, rotulo_impressao, cor, true, tira_do_expediente, sem_escala, considera_voluntariado, ese_categoria_id, quem_tira from servico where id = $1 returning id`,
          [j.servicoId, e.unidadeId, j.novoNome],
        )
      ).rows[0]!.id;
      await tx.query('insert into turno (servico_id, letra, inicio, fim, ese_turno_id) select $2, letra, inicio, fim, ese_turno_id from turno where servico_id = $1', [j.servicoId, novo]);
      execucao.jesCriados.push({ escala: e.escala, nome: j.novoNome, id: novo });
      // o mesmo papel e a mesma ordem: a ligação da escala troca de serviço no lugar
      await tx.query('update escala_servico set servico_id = $3 where escala_id = $1 and servico_id = $2', [e.escalaId, j.servicoId, novo]);
      await tx.query(
        `update cota c set servico_id = $3
          where c.unidade_id = $1 and c.mes >= $4::date and ${chaveDaCotaSql('c.servico_id', 'c.unidade_id', 'c.mes')} = ${chaveDaCotaSql('$2::uuid', 'c.unidade_id', 'c.mes')}`,
        [e.unidadeId, j.servicoId, novo, inicio],
      );
      await moverAlocacoes(tx, e.escalaId, j.servicoId, novo, 'and a.data >= $4::date', [inicio]);
      const depois = await contar(tx, e, plano.desde, j.servicoId, novo);
      const confere = (ok: boolean, texto: string) => { if (!ok) execucao.conferencias.push(`${e.escala} / ${j.novoNome}: ${texto}`); };
      confere(depois.alocacoesDaEscala === antes.alocacoesDaEscala, `a escala tinha ${antes.alocacoesDaEscala} alocações e ficou com ${depois.alocacoesDaEscala}`);
      confere(depois.alocacoesDeOutras === antes.alocacoesDeOutras, 'as alocações das outras escalas mudaram');
      confere(depois.cotasDaUnidade === antes.cotasDaUnidade, `a soma das cotas da unidade era ${antes.cotasDaUnidade} e ficou ${depois.cotasDaUnidade}`);
      confere(depois.alocacoesNoNovo === antes.alocacoesNoJes && depois.alocacoesNoJes === 0, `as ${antes.alocacoesNoJes} alocações de ${plano.desde} em diante não passaram todas para o serviço novo`);
      confere(depois.cotasNoNovo === antes.cotasNoJes && depois.cotasNoJes === 0, `a cota de ${plano.desde} em diante (${antes.cotasNoJes}) não passou toda para o serviço novo`);
    }
    const s = e.saldo;
    if (s && !s.jaComum && s.comumId && !s.recusa) {
      const antes = (await tx.query<{ n: number }>('select count(*)::int as n from alocacao where escala_id = $1', [e.escalaId])).rows[0]!.n;
      await tx.query('update escala_servico set servico_id = $3 where escala_id = $1 and servico_id = $2', [e.escalaId, s.servicoId, s.comumId]);
      await moverAlocacoes(tx, e.escalaId, s.servicoId, s.comumId, `and ${ABERTO}`, []);
      const depois = (await tx.query<{ n: number }>('select count(*)::int as n from alocacao where escala_id = $1', [e.escalaId])).rows[0]!.n;
      if (depois !== antes) execucao.conferencias.push(`${e.escala} / Saldo: a escala tinha ${antes} alocações e ficou com ${depois}`);
      execucao.saldosTrocados.push({ escala: e.escala, de: s.nome, para: s.comumNome ?? s.comumId });
    }
  }
  return execucao;
}

export type ResultadoDoJesProprio = { gravou: boolean; motivos: string[]; plano: PlanoDoJesProprio; execucao: Execucao; relatorio: string };

/** O motivo de não gravar que vem do plano (o que o script recusa antes de mexer em qualquer coisa). */
export function recusasDoPlano(plano: PlanoDoJesProprio): string[] {
  const r: string[] = [];
  for (const e of plano.escalas) {
    for (const j of e.jes) if (j.recusa) r.push(`${e.escala}: ${j.recusa}`);
    if (e.saldo?.recusa) r.push(`${e.escala}: ${e.saldo.recusa}`);
  }
  return r;
}

class Desfazer extends Error {
  constructor(readonly resultado: ResultadoDoJesProprio) {
    super('desfazer');
  }
}

/** O miolo, na transação que o chamador abriu: planeja, executa e confere, e diz se gravaria. Quem decide o `commit` ou o `rollback` é o chamador. */
export async function jesProprioNaTransacao(tx: Consulta, opcoes: { desde: string; aplicar: boolean; esquema: string }): Promise<ResultadoDoJesProprio> {
  await abrirEsquema(tx, opcoes.esquema);
  if (opcoes.esquema === SCHEMA_ESPELHO) await tx.exec(`set local role ${ESPELHO_PAPEL}`);
  const plano = await planejarJesProprio(tx, opcoes.desde);
  const recusas = recusasDoPlano(plano);
  // com recusa no plano, nada é executado: a prévia mostra a recusa, e `--aplicar` não grava
  const execucao: Execucao = recusas.length ? { jesCriados: [], saldosTrocados: [], conferencias: [] } : await executarJesProprio(tx, plano);
  const motivos = [...recusas, ...execucao.conferencias];
  const gravou = opcoes.aplicar && motivos.length === 0;
  return { gravou, motivos, plano, execucao, relatorio: relatorioDoJesProprio({ esquema: opcoes.esquema, aplicar: opcoes.aplicar, gravou, motivos, plano, execucao }) };
}

/** Roda no banco: grava (`commit`) só com `--aplicar` e sem nenhum motivo para recusar; em qualquer outro caso, desfaz tudo (a prévia). */
export async function jesProprioNoBanco(banco: Banco, opcoes: { desde: string; aplicar: boolean; esquema: string }): Promise<ResultadoDoJesProprio> {
  if (opcoes.esquema !== 'public' && opcoes.esquema !== SCHEMA_ESPELHO) throw new Error(`O script só roda no banco real (public) ou no espelho (${SCHEMA_ESPELHO}), e não no esquema "${opcoes.esquema}".`);
  try {
    return await banco.transacao(async (tx) => {
      const resultado = await jesProprioNaTransacao(tx, opcoes);
      if (!resultado.gravou) throw new Desfazer(resultado);
      return resultado;
    });
  } catch (e) {
    if (e instanceof Desfazer) return e.resultado;
    throw e;
  }
}

/** Roda e grava o relatório no caminho dado. */
export async function gravarJesProprio(banco: Banco, opcoes: ArgumentosDoJesProprio): Promise<ResultadoDoJesProprio> {
  const resultado = await jesProprioNoBanco(banco, opcoes);
  await writeFile(opcoes.saida, resultado.relatorio, 'utf8');
  return resultado;
}

const mesPorMes = (l: PorMes[]) => (l.length ? l.map((x) => `${x.mes}: ${x.n}`).join('; ') : 'nenhuma');

/** O relatório em markdown: por escala o que muda e, no fim, os militares fora dos três quadros. Tem nomes reais de unidades e de militares: fica FORA do repositório. */
export function relatorioDoJesProprio(r: { esquema: string; aplicar: boolean; gravou: boolean; motivos: string[]; plano: PlanoDoJesProprio; execucao: Execucao }): string {
  const L: string[] = [];
  L.push('# O JES próprio dos oficiais e o Saldo comum (6.313.1)', '');
  L.push(`- Esquema: ${r.esquema}. Meses a partir de ${r.plano.desde}.`);
  L.push(`- ${r.gravou ? '**GRAVADO no banco.**' : r.aplicar ? `**NADA foi gravado:** ${r.motivos.join('; ')}.` : r.motivos.length ? `Prévia: nada foi gravado. **Com --aplicar, NÃO gravaria:** ${r.motivos.join('; ')}.` : 'Prévia: nada foi gravado.'}`, '');
  for (const e of r.plano.escalas) {
    L.push(`## ${e.unidade} — ${e.escala}`, '');
    if (e.jes.length === 0) L.push('- Nenhum serviço lançado antes é compartilhado com as escalas das praças: nada a criar.');
    for (const j of e.jes) {
      L.push(`- "${j.nome}" vira **${j.novoNome}** (uma cópia na unidade, com o mesmo tipo, turnos e cadastro)${j.recusa ? ` — **RECUSADO:** ${j.recusa}` : ''}.`);
      L.push(`  - Cotas que passam (mês: quantidade): ${j.cotas.length ? j.cotas.map((c) => `${c.mes}: ${c.quantidade}`).join('; ') : 'nenhuma'}.`);
      L.push(`  - Alocações que passam, por mês: ${mesPorMes(j.alocacoes)}.`);
      if (j.sobraDoMesAnterior) L.push(`  - A cota do mês anterior a ${r.plano.desde} acumula para o mês seguinte: a sobra dela fica no serviço antigo e não passa para o ${j.novoNome}, então a cota disponível de ${r.plano.desde} fica sem ela.`);
      if (j.alocacoesAntes) L.push(`  - ${j.alocacoesAntes} alocações antes de ${r.plano.desde} ficam no serviço antigo, que sai da escala: a conta e o saldo desses meses seguem como estão, mas não dá para trocar o nome do oficial nesses lugares (cobertura), porque o serviço já não está na escala.`);
    }
    const s = e.saldo;
    if (!s) L.push('- A escala não tem serviço do saldo marcado.');
    else if (s.jaComum) L.push(`- O serviço do saldo de hoje é "${s.nome}": o Saldo já é o comum.`);
    else if (!s.comumId) L.push(`- O serviço do saldo de hoje é "${s.nome}", e ele não é o comum. ${s.nota}`);
    else {
      L.push(`- O serviço do saldo de hoje é "${s.nome}", e ele não é o comum: passa a ser **"${s.comumNome}"**${s.recusa ? ` — **RECUSADO:** ${s.recusa}` : ''}.`);
      L.push(`  - Alocações dos meses abertos que acompanham a troca, por mês: ${mesPorMes(s.alocacoes)}.`);
      L.push(`  - ${s.alocacoesFechadas} alocações de meses publicados ou remessados ficam no serviço antigo${s.alocacoesFechadas ? ': nesses lugares não dá para trocar o nome do oficial (cobertura), porque o serviço já não está na escala' : ''}.`);
    }
    L.push('');
  }
  L.push('## Militares num quadro que não é QOC, QOA nem QBMG', '', 'A regra única de oficial e praça (6.313.2) só muda o resultado para quem está aqui.', '');
  if (r.plano.quadrosFora.length === 0) L.push('Nenhum.');
  for (const m of r.plano.quadrosFora) L.push(`- ${m.militar} — quadro ${m.quadro} — ${m.lotacao}`);
  L.push('');
  if (r.execucao.jesCriados.length || r.execucao.saldosTrocados.length) {
    L.push('## O que foi feito', '');
    for (const j of r.execucao.jesCriados) L.push(`- Serviço criado: ${j.nome} (${j.escala}).`);
    for (const s of r.execucao.saldosTrocados) L.push(`- Saldo trocado em ${s.escala}: de "${s.de}" para "${s.para}".`);
    L.push('');
  }
  return L.join('\n');
}

// O painel da Instrução do dia (6.88): por unidade e semana, quantos leram, os dias com e sem registro do adjunto e os pendentes. Só lê: nada aqui é guardado e nada trava.
import type { PainelDaInstrucao, PainelDaSemana, RegistrosDoDia } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { hojeRecife, somarDias } from '../datas.ts';
import { cadeiaDaUnidade } from './cronograma.ts';
import { fotosDaAplicacao } from './fotos.ts';

/** A segunda-feira da semana que contém o dia. */
export function segundaDaSemana(dia: string): string {
  const d = new Date(`${dia}T12:00:00Z`).getUTCDay();
  return somarDias(dia, -((d + 6) % 7));
}

type Linha = { id: string; titulo: string; inicio: string; fim: string };

type Leitor = { militar_id: string; nome: string; leu: boolean; sem_acesso: boolean };

/**
 * Quem conta numa instrução e se leu: os lotados na unidade ou abaixo no dia de referência (hoje, se está dentro do período; senão o início ou o fim), sem os afastados o período todo, por posto,
 * antiguidade e nome. É a conta do painel ("leram/total").
 */
export async function leitoresDaInstrucao(c: Consulta, unidadeId: string, i: { id: string; inicio: string; fim: string }, hoje: string): Promise<Leitor[]> {
  const referencia = hoje < i.inicio ? i.inicio : hoje > i.fim ? i.fim : hoje;
  return (
    await c.query<Leitor>(
      `select distinct m.id as militar_id, po.sigla || ' ' || m.nome_guerra as nome, po.ordem, m.antiguidade, m.nome_guerra,
              exists (select 1 from instrucao_leitura l where l.instrucao_id = $2 and l.militar_id = m.id) as leu,
              (u.id is null or not u.ativo or u.senha_provisoria_ate is not null) as sem_acesso
         from rastreio r join unidade l on l.id = r.unidade_id join unidade a on a.id = $1 and a.caminho @> l.caminho
         join militar m on m.id = r.militar_id join posto_grad po on po.id = m.posto_grad_id left join usuario u on u.militar_id = m.id
        where r.desde <= $3::date and (r.ate is null or r.ate >= $3::date)
          and not exists (select 1 from afastamento f where f.militar_id = m.id and f.inicio <= $4::date and f.fim >= $5::date)
        order by po.ordem desc, m.antiguidade nulls last, m.nome_guerra`,
      [unidadeId, i.id, referencia, i.inicio, i.fim],
    )
  ).rows;
}

export async function painelDaSemana(c: Consulta, unidadeId: string, diaDaSemana: string): Promise<PainelDaSemana> {
  const de = segundaDaSemana(diaDaSemana);
  const ate = somarDias(de, 6);
  // as instruções da semana: as da unidade ou, se ela não tem nenhuma, as da unidade de cima mais próxima que tenha (a unidade aplica a instrução herdada)
  let instrucoes: Linha[] = [];
  for (const u of await cadeiaDaUnidade(c, unidadeId)) {
    instrucoes = (
      await c.query<Linha>("select id, titulo, to_char(inicio, 'YYYY-MM-DD') as inicio, to_char(fim, 'YYYY-MM-DD') as fim from instrucao where unidade_id = $1 and inicio <= $3::date and fim >= $2::date order by inicio, titulo", [u.id, de, ate])
    ).rows;
    if (instrucoes.length) break;
  }
  const hoje = hojeRecife();
  const resultado: PainelDaInstrucao[] = [];
  for (const i of instrucoes) {
    // quem conta: lotado na unidade ou abaixo no dia de referência (hoje, se está dentro do período; senão o início ou o fim), sem os afastados o período todo
    const militares = await leitoresDaInstrucao(c, unidadeId, i, hoje);
    const registrados = new Set((await c.query<{ data: string }>("select to_char(a.data, 'YYYY-MM-DD') as data from instrucao_aplicacao a join unidade ua on ua.id = a.unidade_id join unidade pu on pu.id = $2 where a.instrucao_id = $1 and pu.caminho @> ua.caminho", [i.id, unidadeId])).rows.map((r) => r.data));
    const dias: PainelDaInstrucao['dias'] = [];
    for (let d = de; d <= ate; d = somarDias(d, 1)) if (d >= i.inicio && d <= i.fim) dias.push({ data: d, registrado: registrados.has(d) });
    const ausentes = (
      await c.query<{ militar_id: string; nome: string; data: string; motivo: string | null }>(
        `select p.militar_id, po.sigla || ' ' || m.nome_guerra as nome, to_char(a.data, 'YYYY-MM-DD') as data, p.motivo
           from instrucao_participacao p join instrucao_aplicacao a on a.id = p.aplicacao_id join unidade ua on ua.id = a.unidade_id join unidade pu on pu.id = $2 and pu.caminho @> ua.caminho join militar m on m.id = p.militar_id join posto_grad po on po.id = m.posto_grad_id
          where a.instrucao_id = $1 and a.data between $3::date and $4::date and not p.presente
          order by a.data, po.ordem desc, m.antiguidade nulls last, m.nome_guerra`,
        [i.id, unidadeId, de, ate],
      )
    ).rows;
    resultado.push({
      id: i.id, titulo: i.titulo, inicio: i.inicio, fim: i.fim,
      leitura: { leram: militares.filter((m) => m.leu).length, total: militares.length },
      dias,
      pendentes: {
        naoLeram: militares.filter((m) => !m.leu).map((m) => ({ militarId: m.militar_id, nome: m.nome, semAcesso: m.sem_acesso })),
        ausentes: ausentes.map((a) => ({ militarId: a.militar_id, nome: a.nome, data: a.data, motivo: a.motivo })),
      },
    });
  }
  return { semana: { de, ate }, instrucoes: resultado };
}

/**
 * Os registros de uma instrução num dia (6.270, item 207), na unidade e nas de baixo, na ordem da sigla: quem ministrou, o adjunto, a presença como foi gravada no envio, a observação e as fotos. Só lê.
 * A lista de presença é a de `instrucao_participacao` (por posto, antiguidade e nome): nada é recalculado pela escala nem pela lotação de hoje.
 */
export async function registrosDoDia(c: Consulta, unidadeId: string, instrucaoId: string, data: string): Promise<RegistrosDoDia> {
  const { rows } = await c.query<{ id: string; unidade_id: string; sigla: string; horario: string; quem_ministrou: string; adjunto: string | null; observacao: string | null; registrada_por: string | null; enviada_em: string }>(
    `select a.id, a.unidade_id, ua.sigla, to_char(a.horario, 'HH24:MI') as horario, a.quem_ministrou, a.observacao, a.enviada_em::text as enviada_em,
            (select po.sigla || ' ' || m.nome_guerra from militar m join posto_grad po on po.id = m.posto_grad_id where m.id = a.adjunto_id) as adjunto,
            coalesce(pr.sigla || ' ' || mr.nome_guerra, u.nome) as registrada_por
       from instrucao_aplicacao a join unidade ua on ua.id = a.unidade_id join unidade pu on pu.id = $3 and pu.caminho @> ua.caminho
       left join usuario u on u.id = a.registrada_por left join militar mr on mr.id = u.militar_id left join posto_grad pr on pr.id = mr.posto_grad_id
      where a.instrucao_id = $1 and a.data = $2::date
      order by ua.sigla, ua.id`,
    [instrucaoId, data, unidadeId],
  );
  const registros: RegistrosDoDia['registros'] = [];
  for (const r of rows) {
    const gente = (
      await c.query<{ nome: string; presente: boolean; motivo: string | null }>(
        `select po.sigla || ' ' || m.nome_guerra as nome, p.presente, p.motivo
           from instrucao_participacao p join militar m on m.id = p.militar_id join posto_grad po on po.id = m.posto_grad_id
          where p.aplicacao_id = $1 order by po.ordem desc, m.antiguidade nulls last, m.nome_guerra`,
        [r.id],
      )
    ).rows;
    registros.push({
      unidadeId: r.unidade_id, sigla: r.sigla, horario: r.horario, quemMinistrou: r.quem_ministrou, adjunto: r.adjunto, observacao: r.observacao, registradaPor: r.registrada_por, enviadaEm: r.enviada_em,
      presentes: gente.filter((g) => g.presente).map((g) => ({ nome: g.nome })),
      ausentes: gente.filter((g) => !g.presente).map((g) => ({ nome: g.nome, motivo: g.motivo })),
      fotos: await fotosDaAplicacao(c, r.id),
    });
  }
  return { data, registros };
}

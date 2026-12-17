// As notas do militar (6.130): ler e escrever (as rotas encerram). A nota é um recado sobre o militar, escrito no Pecúlio ou nas Escalas; a lista é uma só para as duas fichas.
// Os lembretes e as Missões deles vêm em `lembretes.ts`.
import type { MarcasDeNota, ModuloDaNota, NotaDoMilitar } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { poderNoModulo } from '../cadastros/poder-no-militar.ts';
import { lembretesDasNotas } from './lembretes.ts';

const DIA = (coluna: string) => `to_char(${coluna} at time zone 'America/Recife', 'YYYY-MM-DD')`;
/** O posto (sem " BM") e o nome de guerra de uma conta: "2º SGT QUIRINO". */
export const NOME_DA_CONTA = (usuario: string) =>
  `(select regexp_replace(p.sigla, ' BM$', '') || ' ' || m.nome_guerra from usuario x join militar m on m.id = x.militar_id join posto_grad p on p.id = m.posto_grad_id where x.id = ${usuario})`;

/** A conta é a do próprio militar da nota: ele não vê as notas sobre ele. */
export async function eAContaDoMilitar(c: Consulta, usuarioId: string, militarId: string): Promise<boolean> {
  return (await c.query('select 1 from usuario where id = $1 and militar_id::text = $2', [usuarioId, militarId])).rows.length > 0;
}

type LinhaDaNota = {
  id: string; texto: string; prazo: string | null; modulo: ModuloDaNota; autor: string | null; autor_id: string | null; criada_em: string;
  encerrada_em: string | null; encerrada_por: string | null; encerrada_como: string | null;
};

/**
 * As notas do militar, a lista das duas fichas: as abertas primeiro (a de prazo mais perto vem antes; as sem prazo no fim, da mais nova à mais velha) e depois as encerradas (a encerrada mais
 * recente primeiro). `podeEncerrar` vem de quem pergunta.
 */
export async function notasDoMilitar(c: Consulta, militarId: string, usuarioId: string, hoje: string): Promise<NotaDoMilitar[]> {
  const { rows } = await c.query<LinhaDaNota>(
    `select n.id, n.texto, to_char(n.prazo, 'YYYY-MM-DD') as prazo, n.modulo, ${NOME_DA_CONTA('n.autor_id')} as autor, n.autor_id, ${DIA('n.criada_em')} as criada_em,
            ${DIA('n.encerrada_em')} as encerrada_em, ${NOME_DA_CONTA('n.encerrada_por')} as encerrada_por, n.encerrada_como
       from nota_do_militar n where n.militar_id = $1
      order by (n.encerrada_em is not null), n.encerrada_em desc, n.prazo nulls last, n.criada_em desc, n.id`,
    [militarId],
  );
  const lembretes = await lembretesDasNotas(c, rows.map((r) => r.id));
  const poder = new Map<ModuloDaNota, boolean>();
  for (const modulo of new Set(rows.map((r) => r.modulo))) poder.set(modulo, await poderNoModulo(c, usuarioId, militarId, modulo, hoje));
  return rows.map((r): NotaDoMilitar => ({
    id: r.id, texto: r.texto, prazo: r.prazo, modulo: r.modulo, autor: r.autor, autorId: r.autor_id, criadaEm: r.criada_em, lembretes: lembretes.get(r.id) ?? [],
    podeEncerrar: r.encerrada_em === null && poder.get(r.modulo)!,
    encerrada: r.encerrada_em === null ? null : { em: r.encerrada_em, por: r.encerrada_por, como: r.encerrada_como },
  }));
}

export type NotaNova = { militarId: string; autorId: string; texto: string; prazo: string | null; modulo: ModuloDaNota; criadaEm: Date };

/** Grava a nota na transação de quem chama e devolve o id. */
export async function gravarNota(tx: Consulta, n: NotaNova): Promise<string> {
  return (await tx.query<{ id: string }>(
    'insert into nota_do_militar (militar_id, texto, prazo, modulo, autor_id, criada_em) values ($1, $2, $3::date, $4, $5, $6) returning id',
    [n.militarId, n.texto, n.prazo, n.modulo, n.autorId, n.criadaEm],
  )).rows[0]!.id;
}

/**
 * As marcas de nota (6.237): de cada militar da lista com nota aberta, quantas são e a primeira (a mesma ordem de `notasDoMilitar`: prazo mais perto, sem prazo no fim, da mais nova à mais velha). Só
 * entram os que quem pergunta vê pelas Escalas, e só a nota das Escalas conta (a do Pecúlio fica no quadro da ficha, 6.248); a conta do próprio militar nunca o vê. Sem nota aberta em ninguém, é uma consulta só (a Grade manda centenas de ids).
 */
export async function marcasDeNota(c: Consulta, usuarioId: string, militarIds: string[], hoje: string): Promise<MarcasDeNota> {
  const ids = [...new Set(militarIds)];
  if (!ids.length) return {};
  const { rows } = await c.query<{ militar_id: string; texto: string; prazo: string | null; abertas: number; meu: string | null }>(
    `select distinct on (n.militar_id) n.militar_id::text as militar_id, n.texto, to_char(n.prazo, 'YYYY-MM-DD') as prazo,
            (count(*) over (partition by n.militar_id))::int as abertas, (select x.militar_id::text from usuario x where x.id = $2) as meu
       from nota_do_militar n where n.encerrada_em is null and n.modulo = 'escalas' and n.militar_id = any($1::uuid[])
      order by n.militar_id, n.prazo nulls last, n.criada_em desc, n.id`,
    [ids, usuarioId],
  );
  const marcas: MarcasDeNota = {};
  for (const r of rows) {
    if (r.militar_id === r.meu) continue;
    if (!(await poderNoModulo(c, usuarioId, r.militar_id, 'escalas', hoje))) continue;
    marcas[r.militar_id] = { abertas: r.abertas, primeira: r.texto, prazo: r.prazo };
  }
  return marcas;
}

// As notas do militar (6.130): ler e escrever (as rotas encerram). A nota é um recado sobre o militar, escrito no Pecúlio ou nas Escalas; a lista é uma só para as duas fichas.
// Os lembretes e as Missões deles vêm em `lembretes.ts`.
import type { ModuloDaNota, NotaDoMilitar } from 'contratos';
import { CADASTRO, ehAdministrador, podeNoAssunto, temPapel } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { unidadeAtualDoMilitar, unidadesDoAcesso } from '../cadastros/alterar-situacao.ts';
import { lembretesDasNotas } from './lembretes.ts';

const DIA = (coluna: string) => `to_char(${coluna} at time zone 'America/Recife', 'YYYY-MM-DD')`;
/** O posto (sem " BM") e o nome de guerra de uma conta: "2º SGT QUIRINO". */
const NOME_DA_CONTA = (usuario: string) =>
  `(select regexp_replace(p.sigla, ' BM$', '') || ' ' || m.nome_guerra from usuario x join militar m on m.id = x.militar_id join posto_grad p on p.id = m.posto_grad_id where x.id = ${usuario})`;

/** A conta é a do próprio militar da nota: ele não vê as notas sobre ele. */
export async function eAContaDoMilitar(c: Consulta, usuarioId: string, militarId: string): Promise<boolean> {
  return (await c.query('select 1 from usuario where id = $1 and militar_id::text = $2', [usuarioId, militarId])).rows.length > 0;
}

/**
 * Quem tem poder sobre o módulo no militar: no Pecúlio, quem cuida do Pecúlio da lotação dele (o nível na unidade ou acima, ou a competência); nas Escalas, quem escala o militar (o nível em
 * alguma unidade em que ele está, ou a competência de Escalas). Sem lotação, só o administrador.
 */
export async function poderNoModulo(c: Consulta, usuarioId: string, militarId: string, modulo: ModuloDaNota, hoje: string): Promise<boolean> {
  const lotacao = await unidadeAtualDoMilitar(c, militarId, hoje);
  if (!lotacao) return ehAdministrador(c, usuarioId, hoje);
  if (modulo === 'peculio') return podeNoAssunto(c, usuarioId, 'peculio', { unidadeId: lotacao }, hoje);
  for (const u of await unidadesDoAcesso(c, militarId)) if (await temPapel(c, usuarioId, u, CADASTRO, hoje)) return true;
  return podeNoAssunto(c, usuarioId, 'escalas', { unidadeId: lotacao }, hoje);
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

// O acervo do quiz (6.118): os temas (pastas) da unidade, os baralhos de cada um e os cartões. Pegar um baralho de uma unidade de baixo faz uma cópia própria, que guarda de onde veio
// (decisão 8): mudar a cópia não mexe no original.
import { tipoDoCartao, type BaralhoDeBaixo, type BaralhoDoQuiz, type CartaoDoQuiz, type DadosCartao, type TemaDoQuiz } from 'contratos';
import { normalizar } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { limiteDaSala } from './validade.ts';

export const MSG_TEMA_CHEIO = 'O tema tem baralhos ou subtemas.';
export const MSG_BARALHO_USADO = 'Este baralho já foi usado numa sessão.';
export const MSG_CARTAO_NA_SALA = 'Esta pergunta está numa sala aberta. Mude depois que o quiz acabar.';
export const MSG_SO_DE_BAIXO = 'Só dá para pegar baralhos das unidades de baixo.';

export async function temasDaUnidade(c: Consulta, unidadeId: string): Promise<TemaDoQuiz[]> {
  const { rows } = await c.query<{ id: string; nome: string; tema_pai_id: string | null; baralhos: number }>(
    `select t.id, t.nome, t.tema_pai_id, (select count(*)::int from quiz_baralho b where b.tema_id = t.id) as baralhos
       from quiz_tema t where t.unidade_id = $1 order by lower(t.nome)`,
    [unidadeId],
  );
  return rows.map((r) => ({ id: r.id, nome: r.nome, temaPaiId: r.tema_pai_id, baralhos: r.baralhos }));
}

export async function lerTema(c: Consulta, id: string): Promise<{ id: string; nome: string; temaPaiId: string | null; unidadeId: string; unidadeSigla: string } | null> {
  const r = (
    await c.query<{ id: string; nome: string; tema_pai_id: string | null; unidade_id: string; sigla: string }>(
      'select t.id, t.nome, t.tema_pai_id, t.unidade_id, u.sigla from quiz_tema t join unidade u on u.id = t.unidade_id where t.id = $1',
      [id],
    )
  ).rows[0];
  return r ? { id: r.id, nome: r.nome, temaPaiId: r.tema_pai_id, unidadeId: r.unidade_id, unidadeSigla: r.sigla } : null;
}

export async function criarTema(tx: Consulta, unidadeId: string, usuarioId: string, nome: string, temaPaiId: string | null): Promise<string> {
  if (temaPaiId && !(await tx.query('select 1 from quiz_tema where id = $1 and unidade_id = $2', [temaPaiId, unidadeId])).rows.length) throw new Recusa('O tema de cima não é desta unidade.');
  return (await tx.query<{ id: string }>('insert into quiz_tema (unidade_id, nome, tema_pai_id, criado_por) values ($1, $2, $3, $4) returning id', [unidadeId, nome, temaPaiId, usuarioId])).rows[0]!.id;
}

export async function apagarTema(tx: Consulta, id: string): Promise<void> {
  const cheio = (await tx.query('select 1 from quiz_baralho where tema_id = $1 union all select 1 from quiz_tema where tema_pai_id = $1', [id])).rows.length > 0;
  if (cheio) throw new Recusa(MSG_TEMA_CHEIO);
  await tx.query('delete from quiz_tema where id = $1', [id]);
}

type LinhaDoBaralho = { id: string; tema_id: string; nome: string; unidade_id: string; sigla: string; cartoes: number; origem_sigla: string | null; copiado_em: string | null; usado_em: string | null };
const BARALHOS = `select b.id, b.tema_id, b.nome, b.unidade_id, u.sigla, (select count(*)::int from quiz_cartao k where k.baralho_id = b.id and k.retirado_em is null) as cartoes,
    o.sigla as origem_sigla, to_char(b.copiado_em at time zone 'America/Recife', 'YYYY-MM-DD') as copiado_em,
    (select to_char(max(s.data), 'YYYY-MM-DD') from quiz_sessao s where s.baralho_id = b.id) as usado_em
  from quiz_baralho b join unidade u on u.id = b.unidade_id left join unidade o on o.id = b.origem_unidade_id`;
const paraBaralho = (r: LinhaDoBaralho): BaralhoDoQuiz => ({
  id: r.id, temaId: r.tema_id, nome: r.nome, unidadeId: r.unidade_id, unidadeSigla: r.sigla, cartoes: r.cartoes,
  copia: r.copiado_em ? { de: r.origem_sigla, em: r.copiado_em } : null, usadoEm: r.usado_em,
});

export async function baralhosDoTema(c: Consulta, temaId: string): Promise<BaralhoDoQuiz[]> {
  return (await c.query<LinhaDoBaralho>(`${BARALHOS} where b.tema_id = $1 order by lower(b.nome), b.criado_em`, [temaId])).rows.map(paraBaralho);
}

export async function lerBaralho(c: Consulta, id: string): Promise<BaralhoDoQuiz | null> {
  const r = (await c.query<LinhaDoBaralho>(`${BARALHOS} where b.id = $1`, [id])).rows[0];
  return r ? paraBaralho(r) : null;
}

export async function criarBaralho(tx: Consulta, tema: { id: string; unidadeId: string }, usuarioId: string, nome: string): Promise<string> {
  return (await tx.query<{ id: string }>('insert into quiz_baralho (tema_id, unidade_id, nome, criado_por) values ($1, $2, $3, $4) returning id', [tema.id, tema.unidadeId, nome, usuarioId])).rows[0]!.id;
}

export async function apagarBaralho(tx: Consulta, id: string): Promise<void> {
  if ((await tx.query('select 1 from quiz_sessao where baralho_id = $1', [id])).rows.length) throw new Recusa(MSG_BARALHO_USADO);
  await tx.query('delete from quiz_baralho where id = $1', [id]);
}

export async function cartoesDoBaralho(c: Consulta, baralhoId: string): Promise<CartaoDoQuiz[]> {
  const { rows } = await c.query<{ id: string; ordem: number; pergunta: string; tipo: 'multipla' | 'vf'; a: string; b: string; c: string | null; d: string | null; certa: CartaoDoQuiz['certa']; tempo_segundos: number }>(
    'select id, ordem, pergunta, tipo, a, b, c, d, certa, tempo_segundos from quiz_cartao where baralho_id = $1 and retirado_em is null order by ordem, id',
    [baralhoId],
  );
  return rows.map(({ tempo_segundos, ...r }) => ({ ...r, tempoSegundos: tempo_segundos }));
}

/** Os valores de um cartão, na ordem das colunas (o verdadeiro ou falso é escrito como o sistema escreve). */
function valores(d: DadosCartao) {
  const tipo = tipoDoCartao(d);
  const [a, b] = tipo === 'vf' ? ['Verdadeiro', 'Falso'] : [d.a, d.b];
  return [d.pergunta, tipo, a, b, d.c, d.d, d.certa, d.tempoSegundos];
}

export async function criarCartao(tx: Consulta, baralhoId: string, d: DadosCartao): Promise<string> {
  return (
    await tx.query<{ id: string }>(
      `insert into quiz_cartao (baralho_id, pergunta, tipo, a, b, c, d, certa, tempo_segundos, ordem)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, (select coalesce(max(ordem), 0) + 1 from quiz_cartao where baralho_id = $1)) returning id`,
      [baralhoId, ...valores(d)],
    )
  ).rows[0]!.id;
}

/** O cartão está numa sala aberta (no ar ou na tela)? E já saiu em alguma? A sala esquecida não segura a pergunta. */
async function usoDoCartao(c: Consulta, id: string, agora: Date): Promise<{ naSala: boolean; saiu: boolean }> {
  const r = (
    await c.query<{ na_sala: boolean; saiu: boolean }>(
      `select exists (select 1 from quiz_sessao where cartao_atual_id = $1 and estado <> 'encerrada' and criada_em > $2) as na_sala,
              exists (select 1 from quiz_resposta where cartao_id = $1) or exists (select 1 from quiz_sessao where cartao_atual_id = $1) as saiu`,
      [id, limiteDaSala(agora)],
    )
  ).rows[0]!;
  return { naSala: r.na_sala, saiu: r.saiu };
}

const retirar = (tx: Consulta, id: string, agora: Date) => tx.query('update quiz_cartao set retirado_em = $2 where id = $1', [id, agora]);

/** Muda a pergunta. A que já saiu numa sala não é reescrita: a versão nova entra no lugar dela, e a antiga guarda o que foi respondido. */
export async function mudarCartao(tx: Consulta, id: string, d: DadosCartao, agora: Date): Promise<void> {
  const uso = await usoDoCartao(tx, id, agora);
  if (uso.naSala) throw new Recusa(MSG_CARTAO_NA_SALA);
  if (!uso.saiu) {
    await tx.query('update quiz_cartao set pergunta = $2, tipo = $3, a = $4, b = $5, c = $6, d = $7, certa = $8, tempo_segundos = $9 where id = $1', [id, ...valores(d)]);
    return;
  }
  await tx.query(
    'insert into quiz_cartao (baralho_id, pergunta, tipo, a, b, c, d, certa, tempo_segundos, ordem) select baralho_id, $2, $3, $4, $5, $6, $7, $8, $9, ordem from quiz_cartao where id = $1',
    [id, ...valores(d)],
  );
  await retirar(tx, id, agora);
}

/** Tira a pergunta do baralho; a que já saiu numa sala fica guardada com as respostas. */
export async function apagarCartao(tx: Consulta, id: string, agora: Date): Promise<void> {
  const uso = await usoDoCartao(tx, id, agora);
  if (uso.naSala) throw new Recusa(MSG_CARTAO_NA_SALA);
  if (uso.saiu) await retirar(tx, id, agora);
  else await tx.query('delete from quiz_cartao where id = $1', [id]);
}

/**
 * O militar montou o baralho ou um dos que deram origem a ele (a cadeia de cópias: quem copiou e, para trás, quem montou cada original)? A origem apagada corta a cadeia ali
 * (`origem_baralho_id` fica vazio): quem a montou deixa de ser conhecido.
 */
export async function montouOBaralho(c: Consulta, baralhoId: string, militarId: string): Promise<boolean> {
  const { rows } = await c.query(
    `with recursive cadeia as (
       select id, origem_baralho_id, criado_por from quiz_baralho where id = $1
       union
       select b.id, b.origem_baralho_id, b.criado_por from quiz_baralho b join cadeia x on b.id = x.origem_baralho_id
     )
     select 1 from cadeia x join usuario u on u.id = x.criado_por where u.militar_id = $2`,
    [baralhoId, militarId],
  );
  return rows.length > 0;
}

/** A unidade `deBaixo` está abaixo (e não é) da unidade `deCima`. */
export async function estaAbaixo(c: Consulta, deBaixo: string, deCima: string): Promise<boolean> {
  return (await c.query('select 1 from unidade x, unidade y where x.id = $1 and y.id = $2 and x.id <> y.id and x.caminho <@ y.caminho', [deBaixo, deCima])).rows.length > 0;
}

/** Os baralhos das unidades de baixo da unidade do tema: os do tema de mesmo nome primeiro. */
export async function baralhosDeBaixo(c: Consulta, tema: { id: string; nome: string; unidadeId: string }): Promise<BaralhoDeBaixo[]> {
  const { rows } = await c.query<{ id: string; nome: string; cartoes: number; sigla: string; tema: string; ja: boolean }>(
    `select b.id, b.nome, (select count(*)::int from quiz_cartao k where k.baralho_id = b.id and k.retirado_em is null) as cartoes, u.sigla, t.nome as tema,
            exists (select 1 from quiz_baralho x where x.origem_baralho_id = b.id and x.unidade_id = $1) as ja
       from quiz_baralho b join quiz_tema t on t.id = b.tema_id join unidade u on u.id = b.unidade_id, unidade eu
      where eu.id = $1 and u.id <> eu.id and u.caminho <@ eu.caminho
      order by u.sigla, lower(b.nome)`,
    [tema.unidadeId],
  );
  const doTema = normalizar(tema.nome);
  return rows
    .map((r) => ({ id: r.id, nome: r.nome, cartoes: r.cartoes, unidadeSigla: r.sigla, tema: r.tema, mesmoTema: normalizar(r.tema) === doTema, jaCopiado: r.ja }))
    .sort((x, y) => Number(y.mesmoTema) - Number(x.mesmoTema));
}

/** A cópia própria no tema `tema`: os cartões vão junto, e a origem (o baralho, a unidade e quando) fica anotada. */
export async function copiarBaralho(tx: Consulta, origem: BaralhoDoQuiz, tema: { id: string; unidadeId: string }, usuarioId: string): Promise<string> {
  const id = (
    await tx.query<{ id: string }>(
      'insert into quiz_baralho (tema_id, unidade_id, nome, criado_por, origem_baralho_id, origem_unidade_id, copiado_em) values ($1, $2, $3, $4, $5, $6, now()) returning id',
      [tema.id, tema.unidadeId, origem.nome, usuarioId, origem.id, origem.unidadeId],
    )
  ).rows[0]!.id;
  await tx.query(
    'insert into quiz_cartao (baralho_id, pergunta, tipo, a, b, c, d, certa, tempo_segundos, ordem) select $2, pergunta, tipo, a, b, c, d, certa, tempo_segundos, ordem from quiz_cartao where baralho_id = $1 and retirado_em is null',
    [origem.id, id],
  );
  return id;
}

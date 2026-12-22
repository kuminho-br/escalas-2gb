// O acervo do quiz (6.118): os baralhos (dentro das pastas do acervo das Instruções, 6.245.1) e os cartões. Pegar um baralho de uma unidade de baixo faz uma cópia própria, que guarda de onde veio
// (decisão 8): mudar a cópia não mexe no original.
import { tipoDoCartao, type BaralhoDeBaixo, type BaralhoDoQuiz, type CartaoDoQuiz, type DadosCartao, type GrupoDeBaralhos } from 'contratos';
import { normalizar } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { caminhosDasPastas } from '../acervo/acervo.ts';
import { limiteDaSala } from './validade.ts';

export const MSG_BARALHO_USADO = 'Este baralho já foi usado numa sessão.';
export const MSG_CARTAO_NA_SALA = 'Esta pergunta está numa sala aberta. Mude depois que o quiz acabar.';
export const MSG_SO_DE_BAIXO = 'Só dá para pegar baralhos das unidades de baixo.';

type LinhaDoBaralho = { id: string; pasta_id: string; nome: string; unidade_id: string; sigla: string; cartoes: number; origem_sigla: string | null; copiado_em: string | null; usado_em: string | null };
const BARALHOS = `select b.id, b.pasta_id, b.nome, b.unidade_id, u.sigla, (select count(*)::int from quiz_cartao k where k.baralho_id = b.id and k.retirado_em is null) as cartoes,
    o.sigla as origem_sigla, to_char(b.copiado_em at time zone 'America/Recife', 'YYYY-MM-DD') as copiado_em,
    (select to_char(max(s.data), 'YYYY-MM-DD') from quiz_sessao s where s.baralho_id = b.id) as usado_em
  from quiz_baralho b join unidade u on u.id = b.unidade_id left join unidade o on o.id = b.origem_unidade_id`;
const paraBaralho = (r: LinhaDoBaralho): BaralhoDoQuiz => ({
  id: r.id, pastaId: r.pasta_id, nome: r.nome, unidadeId: r.unidade_id, unidadeSigla: r.sigla, cartoes: r.cartoes,
  copia: r.copiado_em ? { de: r.origem_sigla, em: r.copiado_em } : null, usadoEm: r.usado_em,
});

/**
 * Os baralhos da unidade, por pasta do acervo, com o caminho da pasta: é de onde quem conduz escolhe. São só os dela: a sala abre na unidade do baralho, e quem conduz em L não abre sala em outra.
 * As pastas sem baralho da unidade não entram.
 */
export async function baralhosParaConduzir(c: Consulta, unidadeId: string, podeMexer: boolean): Promise<GrupoDeBaralhos[]> {
  const rows = (await c.query<LinhaDoBaralho>(`${BARALHOS}, unidade l where l.id = $1 and u.id = l.id order by lower(b.nome), b.criado_em`, [unidadeId])).rows;
  const caminhoDe = await caminhosDasPastas(c, unidadeId, false);
  const grupos = new Map<string, GrupoDeBaralhos>();
  for (const r of rows) {
    const g = grupos.get(r.pasta_id) ?? { pastaId: r.pasta_id, pasta: caminhoDe(r.pasta_id), podeMexer, baralhos: [] };
    g.baralhos.push(paraBaralho(r));
    grupos.set(r.pasta_id, g);
  }
  return [...grupos.values()].sort((a, b) => a.pasta.localeCompare(b.pasta, 'pt-BR', { sensitivity: 'base' }));
}

export async function lerBaralho(c: Consulta, id: string): Promise<BaralhoDoQuiz | null> {
  const r = (await c.query<LinhaDoBaralho>(`${BARALHOS} where b.id = $1`, [id])).rows[0];
  return r ? paraBaralho(r) : null;
}

export async function criarBaralho(tx: Consulta, pastaId: string, unidadeId: string, usuarioId: string, nome: string): Promise<string> {
  return (await tx.query<{ id: string }>('insert into quiz_baralho (pasta_id, unidade_id, nome, criado_por) values ($1, $2, $3, $4) returning id', [pastaId, unidadeId, nome, usuarioId])).rows[0]!.id;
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

/**
 * O militar já conduziu uma sala deste baralho ou de uma cópia dele (6.271)? Desde a 6.288 "conduziu" é ter passado pelo menos uma pergunta na sala (`primeira_pergunta_em`): quem só abriu e fechou a sala
 * não conta (a sala que ele conduz agora, antes da primeira pergunta, não passa por aqui: `entrar` a barra pelo `conduz_usuario_id`). A família é a árvore inteira de cópias: sobe pela `origem_baralho_id` até a raiz e desce por todas as cópias dela (cópias de
 * cópias e cópias irmãs, que têm os mesmos cartões); a origem apagada corta a cadeia, como em `montouOBaralho` (só um baralho sem sala pode ser apagado: o corte é o de uma cópia do meio, sem sala). Vale qualquer estado de sala em que a pergunta já foi ao ar, a atual (aberta, com a pergunta no ar) inclusive. Quem conduz fica guardado ao abrir a sala (`conduz_usuario_id`): quem substitui uma sala abre outra, e a antiga guarda o condutor dela. Quem já era jogador de uma sala aberta antes
 * de passar a conduzir outra da família continua nela (a checagem é só na entrada). Uma consulta só (a entrada na sala é um momento de pico).
 */
export async function conduziuOBaralho(c: Consulta, baralhoId: string, militarId: string): Promise<boolean> {
  const { rows } = await c.query(
    `with recursive sobe as (
       select id, origem_baralho_id from quiz_baralho where id = $1
       union
       select b.id, b.origem_baralho_id from quiz_baralho b join sobe x on b.id = x.origem_baralho_id
     ), familia as (
       select id from sobe where origem_baralho_id is null
       union
       select b.id from quiz_baralho b join familia f on b.origem_baralho_id = f.id
     )
     select 1 from quiz_sessao s join usuario u on u.id = s.conduz_usuario_id
      where s.baralho_id in (select id from familia) and u.militar_id = $2 and s.primeira_pergunta_em is not null limit 1`,
    [baralhoId, militarId],
  );
  return rows.length > 0;
}

/** A unidade `deBaixo` está abaixo (e não é) da unidade `deCima`. */
export async function estaAbaixo(c: Consulta, deBaixo: string, deCima: string): Promise<boolean> {
  return (await c.query('select 1 from unidade x, unidade y where x.id = $1 and y.id = $2 and x.id <> y.id and x.caminho <@ y.caminho', [deBaixo, deCima])).rows.length > 0;
}

/** Os baralhos das unidades de baixo da unidade: os da pasta de mesmo nome primeiro. */
export async function baralhosDeBaixo(c: Consulta, pasta: { nome: string }, unidadeId: string): Promise<BaralhoDeBaixo[]> {
  const { rows } = await c.query<{ id: string; nome: string; cartoes: number; sigla: string; pasta: string; ja: boolean }>(
    `select b.id, b.nome, (select count(*)::int from quiz_cartao k where k.baralho_id = b.id and k.retirado_em is null) as cartoes, u.sigla, t.nome as pasta,
            exists (select 1 from quiz_baralho x where x.origem_baralho_id = b.id and x.unidade_id = $1) as ja
       from quiz_baralho b join acervo_pasta t on t.id = b.pasta_id join unidade u on u.id = b.unidade_id, unidade eu
      where eu.id = $1 and u.id <> eu.id and u.caminho <@ eu.caminho
      order by u.sigla, lower(b.nome)`,
    [unidadeId],
  );
  const daPasta = normalizar(pasta.nome);
  return rows
    .map((r) => ({ id: r.id, nome: r.nome, cartoes: r.cartoes, unidadeSigla: r.sigla, pasta: r.pasta, mesmaPasta: normalizar(r.pasta) === daPasta, jaCopiado: r.ja }))
    .sort((x, y) => Number(y.mesmaPasta) - Number(x.mesmaPasta));
}

/** A cópia própria na pasta: os cartões vão junto, e a origem (o baralho, a unidade e quando) fica anotada. */
export async function copiarBaralho(tx: Consulta, origem: BaralhoDoQuiz, pastaId: string, unidadeId: string, usuarioId: string): Promise<string> {
  const id = (
    await tx.query<{ id: string }>(
      'insert into quiz_baralho (pasta_id, unidade_id, nome, criado_por, origem_baralho_id, origem_unidade_id, copiado_em) values ($1, $2, $3, $4, $5, $6, now()) returning id',
      [pastaId, unidadeId, origem.nome, usuarioId, origem.id, origem.unidadeId],
    )
  ).rows[0]!.id;
  await tx.query(
    'insert into quiz_cartao (baralho_id, pergunta, tipo, a, b, c, d, certa, tempo_segundos, ordem) select $2, pergunta, tipo, a, b, c, d, certa, tempo_segundos, ordem from quiz_cartao where baralho_id = $1 and retirado_em is null',
    [origem.id, id],
  );
  return id;
}

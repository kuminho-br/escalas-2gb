// As fotos de comprovação do registro da instrução do dia (6.204): sobem uma a uma para o depósito, o envio do registro as anexa, o gestor e a SICT apagam uma, e a SICT zera um mês da unidade.
import { MSG_SEM_FOTO, MSG_TIPO_DA_FOTO, type FotoDaAplicacao, type FotosDaUnidade } from 'contratos';
import { CADASTRO, donaDaCompetencia, ehAdministrador, GESTAO, temPapel } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { Recusa } from '../escala/alocacoes.ts';
import { guardarArquivo, RecusaDoArquivo, tipoAceito } from './arquivos.ts';

export const MSG_FOTO_NAO_ENCONTRADA = 'Foto não encontrada.';
export const MSG_FOTO_PERDIDA = 'Foto não encontrada. Tire de novo.';

/** A SICT sobre a unidade: quem tem a competência Instrução nela (ou o administrador). É quem zera um mês. */
export async function ehSictDe(c: Consulta, usuarioId: string, unidadeId: string): Promise<boolean> {
  const hoje = hojeRecife();
  return (await ehAdministrador(c, usuarioId, hoje)) || (await donaDaCompetencia(c, usuarioId, 'instrucao', unidadeId, hoje)) !== null;
}
/** Quem zera as fotos de um mês (6.270, item 206): o auxiliar administrativo (qualquer nível de acesso de cadastro, na unidade ou numa de cima) ou a SICT. */
export async function podeZerarFotos(c: Consulta, usuarioId: string, unidadeId: string): Promise<boolean> {
  return (await temPapel(c, usuarioId, unidadeId, CADASTRO, hojeRecife())) || ehSictDe(c, usuarioId, unidadeId);
}
/** Quem apaga uma foto (decisão 15): o gestor da unidade ou a SICT. */
export async function podeApagarFoto(c: Consulta, usuarioId: string, unidadeId: string): Promise<boolean> {
  return (await temPapel(c, usuarioId, unidadeId, GESTAO, hojeRecife())) || ehSictDe(c, usuarioId, unidadeId);
}

export async function fotosDaAplicacao(c: Consulta, aplicacaoId: string): Promise<FotoDaAplicacao[]> {
  const { rows } = await c.query<{ id: string; enviada_em: string; enviada_por: string | null; apagada_em: string | null }>(
    `select f.id, f.enviada_em::text as enviada_em, coalesce(po.sigla || ' ' || m.nome_guerra, u.nome) as enviada_por, to_char(f.apagada_em at time zone 'America/Recife', 'YYYY-MM-DD') as apagada_em
       from instrucao_foto f left join usuario u on u.id = f.enviada_por left join militar m on m.id = u.militar_id left join posto_grad po on po.id = m.posto_grad_id
      where f.aplicacao_id = $1 order by f.enviada_em, f.id`,
    [aplicacaoId],
  );
  return rows.map((r) => ({ id: r.id, enviadaEm: r.enviada_em, enviadaPor: r.enviada_por, apagadaEm: r.apagada_em }));
}

/** Apaga as linhas de foto escolhidas pelo trecho, com o arquivo delas. */
async function descartar(tx: Consulta, onde: string, params: unknown[]): Promise<void> {
  const { rows } = await tx.query<{ arquivo_id: string | null }>(`delete from instrucao_foto f where ${onde} returning f.arquivo_id`, params);
  const arquivos = rows.map((r) => r.arquivo_id).filter(Boolean);
  if (arquivos.length) await tx.query('delete from arquivo where id = any($1::uuid[])', [arquivos]);
}

/** Guarda a foto (JPG ou PNG, até 4 MB), pendente até o envio do registro. Aproveita para apagar as pendentes da unidade que ficaram para trás há mais de um dia. */
export async function guardarFoto(tx: Consulta, unidadeId: string, usuarioId: string, f: { nome: string; tipo: string; conteudo: Uint8Array }): Promise<string> {
  const tipo = tipoAceito(f.nome, f.tipo);
  if (tipo !== 'image/jpeg' && tipo !== 'image/png') throw new RecusaDoArquivo(MSG_TIPO_DA_FOTO);
  await descartar(tx, "f.aplicacao_id is null and f.enviada_em < now() - interval '1 day' and f.arquivo_id in (select a.id from arquivo a where a.unidade_id = $1)", [unidadeId]);
  const arquivo = await guardarArquivo(tx, unidadeId, usuarioId, f);
  return (await tx.query<{ id: string }>('insert into instrucao_foto (arquivo_id, enviada_por) values ($1, $2) returning id', [arquivo.id, usuarioId])).rows[0]!.id;
}

/**
 * Anexa ao registro as fotos pendentes de quem o envia (as que já são dele ficam como estão) e exige que ele tenha foto. O registro que já teve foto continua válido mesmo com todas apagadas: é a linha da
 * foto que conta, não o conteúdo.
 */
export async function anexarFotos(tx: Consulta, unidadeId: string, usuarioId: string, aplicacaoId: string, ids: string[]): Promise<void> {
  for (const id of ids) {
    const f = (await tx.query<{ aplicacao_id: string | null; enviada_por: string | null; unidade_id: string | null }>(
      'select f.aplicacao_id, f.enviada_por, a.unidade_id from instrucao_foto f left join arquivo a on a.id = f.arquivo_id where f.id = $1',
      [id],
    )).rows[0];
    if (f?.aplicacao_id === aplicacaoId) continue;
    if (!f || f.aplicacao_id || f.enviada_por !== usuarioId || f.unidade_id !== unidadeId) throw new Recusa(MSG_FOTO_PERDIDA);
    await tx.query('update instrucao_foto set aplicacao_id = $2 where id = $1', [id, aplicacaoId]);
  }
  if (!(await tx.query('select 1 from instrucao_foto where aplicacao_id = $1 limit 1', [aplicacaoId])).rows.length) throw new Recusa(MSG_SEM_FOTO);
}

/** A foto anexada a um registro desta unidade, com o arquivo (nulo se apagado) e o dia do registro; null se não há. */
export async function fotoDaUnidade(c: Consulta, unidadeId: string, fotoId: string): Promise<{ arquivoId: string | null; data: string } | null> {
  const r = (await c.query<{ arquivo_id: string | null; data: string }>(
    `select f.arquivo_id, to_char(a.data, 'YYYY-MM-DD') as data from instrucao_foto f join instrucao_aplicacao a on a.id = f.aplicacao_id where f.id = $1 and a.unidade_id = $2`,
    [fotoId, unidadeId],
  )).rows[0];
  return r ? { arquivoId: r.arquivo_id, data: r.data } : null;
}

/** Apaga o conteúdo das fotos (as que ainda o têm), marcando quem e quando; devolve quantas. */
export async function apagarFotos(tx: Consulta, usuarioId: string, fotoIds: string[]): Promise<number> {
  const { rows } = await tx.query<{ arquivo_id: string }>('select arquivo_id from instrucao_foto where id = any($1::uuid[]) and arquivo_id is not null', [fotoIds]);
  await tx.query('update instrucao_foto set arquivo_id = null, apagada_por = $2, apagada_em = now() where id = any($1::uuid[]) and arquivo_id is not null', [fotoIds, usuarioId]);
  if (rows.length) await tx.query('delete from arquivo where id = any($1::uuid[])', [rows.map((r) => r.arquivo_id)]);
  return rows.length;
}

/** As fotos com conteúdo dos registros da unidade e das de baixo, só as das unidades em que a pessoa zera (auxiliar administrativo ou SICT). */
async function fotosDoAlcance(c: Consulta, usuarioId: string, unidadeId: string): Promise<{ id: string; mes: string }[]> {
  const { rows } = await c.query<{ id: string; mes: string; unidade_id: string }>(
    `select f.id, to_char(a.data, 'YYYY-MM') as mes, a.unidade_id
       from instrucao_foto f join instrucao_aplicacao a on a.id = f.aplicacao_id join unidade u on u.id = a.unidade_id join unidade r on r.id = $1
      where u.caminho <@ r.caminho and f.arquivo_id is not null`,
    [unidadeId],
  );
  const alcanca = new Map<string, boolean>();
  for (const id of new Set(rows.map((r) => r.unidade_id))) alcanca.set(id, await podeZerarFotos(c, usuarioId, id));
  return rows.filter((r) => alcanca.get(r.unidade_id)).map((r) => ({ id: r.id, mes: r.mes }));
}
export async function mesesComFoto(c: Consulta, usuarioId: string, unidadeId: string): Promise<FotosDaUnidade> {
  const porMes = new Map<string, number>();
  for (const f of await fotosDoAlcance(c, usuarioId, unidadeId)) porMes.set(f.mes, (porMes.get(f.mes) ?? 0) + 1);
  return { meses: [...porMes].sort(([a], [b]) => a.localeCompare(b)).map(([mes, fotos]) => ({ mes, fotos })) };
}
/** O zeramento (decisão 16): apaga o conteúdo das fotos dos registros do mês; os registros e o material ficam. */
export async function apagarFotosDoMes(tx: Consulta, usuarioId: string, unidadeId: string, mes: string): Promise<number> {
  return apagarFotos(tx, usuarioId, (await fotosDoAlcance(tx, usuarioId, unidadeId)).filter((f) => f.mes === mes).map((f) => f.id));
}

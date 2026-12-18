// As operações da árvore de unidades (criar, renomear e mover, extinguir, gravar o endereço), sem Hono (6.124): uma regra só, usada pelas rotas da tela (`estrutura.ts`) e pela carga da planilha da Estrutura
// (`importacao/estrutura.ts`), para a planilha nunca ter regra própria. Cada operação confere o poder de quem pede, as regras do modelo e só então grava, e devolve o que fez ou o que recusou (o status e o corpo que a
// rota responderia). Elas leem e gravam pela `Consulta` que recebem: a rota passa a transação aberta pela `comUsuario` (que leva a conta à auditoria); a carga passa a transação da planilha inteira (tudo ou nada).
import { MSG_TRAVADO, type EnderecoDaUnidade, type AlteracaoDeUnidade, type NovaUnidade } from 'contratos';
import { ehAdministrador, GESTAO, recusaDePapel, temPapel, temPapelAcima } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { inicioDoMes } from '../datas.ts';
import { travaDoTema } from '../travas/travas.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const MSG_SEM_ACIMA = 'Você não tem nível de acesso de gestor acima desta unidade.';
export const MSG_SEM_DESTINO = 'Você não tem nível de acesso de gestor no destino.';
export const MSG_CICLO = 'Uma unidade não pode ficar abaixo de si mesma.';
export const MSG_RAIZ_NAO_MUDA = 'A unidade raiz não muda de lugar.';
export const MSG_RAIZ_NAO_EXTINGUE = 'A unidade raiz não é extinta.';
export const MSG_RAIZ_NAO_EXCLUI = 'A unidade raiz não é excluída.';
export const MSG_EXTINTA = 'Esta unidade foi extinta: escolha uma em vigor.';
export const MSG_TIPO = 'Escolha o tipo.';
export const MSG_NAO_ENCONTRADA = 'Unidade não encontrada.';
export const MSG_TIPO_COM_OME = 'Esta unidade tem a OME do ESE marcada, que só vale no Grupamento. Tire a marca antes de mudar o tipo.';
export const MSG_TIPO_COM_PONTO_BASE = 'Esta unidade tem o Ponto-base do ESE marcado, que só vale na Seção. Tire a marca antes de mudar o tipo.';
export const MSG_FIM_ANTES = 'A unidade não pode terminar antes de começar.';
export const msgSiglaRepetida = (sigla: string, cima: string) => `Já existe ${sigla} abaixo de ${cima}.`;

export type UnidadeBasica = { id: string; sigla: string; mae_id: string | null; desde: string; ate: string | null; extinta: boolean };

/** O que uma operação recusou: o status e o corpo da resposta (a rota os devolve como estão). */
export type Falha = { ok: false; status: 400 | 403 | 404 | 409; corpo: { erro: string; [campo: string]: unknown } };
export type Resultado<T> = { ok: true; valor: T } | Falha;
const falha = (status: Falha['status'], erro: string, extra: Record<string, unknown> = {}): Falha => ({ ok: false, status, corpo: { erro, ...extra } });
const feito = <T>(valor: T): Resultado<T> => ({ ok: true, valor });

export async function unidadePorId(c: Consulta, id: string, hoje: string): Promise<UnidadeBasica | undefined> {
  if (!UUID.test(id)) return undefined;
  return (await c.query<UnidadeBasica>(
    `select id, sigla, mae_id, to_char(desde, 'YYYY-MM-DD') as desde, to_char(ate, 'YYYY-MM-DD') as ate, (ate is not null and ate < $2::date) as extinta from unidade where id = $1`,
    [id, hoje],
  )).rows[0];
}

/** Outra unidade em vigor, com a mesma sigla (sem diferenciar maiúsculas), debaixo da mesma unidade de cima? Devolve o aviso, ou null. */
export async function avisoDeSiglaRepetida(c: Consulta, maeId: string, sigla: string, menosId: string | null, hoje: string): Promise<string | null> {
  const { rows } = await c.query<{ sigla: string; cima: string }>(
    `select u.sigla, m.sigla as cima from unidade u join unidade m on m.id = u.mae_id
      where u.mae_id = $1 and lower(u.sigla) = lower($2) and u.id::text is distinct from $3 and (u.ate is null or u.ate >= $4::date) limit 1`,
    [maeId, sigla, menosId, hoje],
  );
  return rows[0] ? msgSiglaRepetida(rows[0].sigla, rows[0].cima) : null;
}

export const tipoExiste = async (c: Consulta, codigo: string) => (await c.query('select 1 from tipo_unidade where codigo = $1', [codigo])).rows.length > 0;

/** O "mover" pede nível de gestão ACIMA da unidade e no destino, e o destino não pode ser ela nem uma de baixo. Devolve o destino, ou o que recusou. */
export async function conferirMovimento(c: Consulta, usuarioId: string, un: UnidadeBasica, destinoId: string, hoje: string): Promise<Resultado<UnidadeBasica>> {
  if (un.mae_id === null) return falha(400, MSG_RAIZ_NAO_MUDA);
  if (!(await temPapelAcima(c, usuarioId, un.id, GESTAO, hoje))) return falha(403, MSG_SEM_ACIMA);
  const destino = await unidadePorId(c, destinoId, hoje);
  if (!destino) return falha(404, MSG_NAO_ENCONTRADA);
  const ciclo = (await c.query<{ ok: boolean }>('select d.caminho <@ u.caminho as ok from unidade u, unidade d where u.id = $1 and d.id = $2', [un.id, destino.id])).rows[0]!.ok;
  if (ciclo) return falha(400, MSG_CICLO, { campos: { maeId: MSG_CICLO } });
  if (destino.extinta) return falha(400, MSG_EXTINTA, { campos: { maeId: MSG_EXTINTA } });
  if (!(await temPapel(c, usuarioId, destino.id, GESTAO, hoje))) return falha(403, MSG_SEM_DESTINO);
  return feito(destino);
}

/** Cria a unidade debaixo de `d.maeId`: nível de gestão nela, a de cima em vigor, o tipo que existe e a sigla que não se repete entre irmãs. Devolve o id. */
export async function criarUnidade(c: Consulta, usuarioId: string, hoje: string, d: NovaUnidade): Promise<Resultado<string>> {
  const recusa = await recusaDePapel(c, usuarioId, d.maeId, GESTAO, hoje);
  if (recusa) return falha(recusa.status, recusa.erro);
  const mae = (await unidadePorId(c, d.maeId, hoje))!;
  if (mae.extinta) return falha(400, MSG_EXTINTA, { campos: { maeId: MSG_EXTINTA } });
  if (!(await tipoExiste(c, d.tipo))) return falha(400, MSG_TIPO, { campos: { tipo: MSG_TIPO } });
  // a trava na unidade de cima põe em fila dois pedidos com a mesma sigla
  await c.query('select 1 from unidade where id = $1 for update', [d.maeId]);
  const aviso = await avisoDeSiglaRepetida(c, d.maeId, d.sigla, null, hoje);
  if (aviso) return falha(409, aviso, { campos: { sigla: aviso } });
  const id = (await c.query<{ id: string }>('insert into unidade (tipo, sigla, nome, mae_id, desde) values ($1, $2, $3, $4, $5) returning id', [d.tipo, d.sigla, d.nome, d.maeId, inicioDoMes(d.desde)])).rows[0]!.id;
  return feito(id);
}

/**
 * Renomeia (sigla, nome, tipo) e move (`maeId`) a unidade; só o que `d` manda é gravado. Pede nível de gestão na unidade; o mover pede também nível acima dela e no destino (`conferirMovimento`). Devolve
 * `null` quando deu certo (mesmo se nada mudou).
 */
export async function alterarUnidade(c: Consulta, usuarioId: string, hoje: string, un: UnidadeBasica, d: AlteracaoDeUnidade): Promise<Resultado<null>> {
  // quem não tem nível de gestão na unidade (nem acima dela) não passa, qualquer que seja o pedido: renomear e mover pedem isso, no mínimo
  if (!(await temPapel(c, usuarioId, un.id, GESTAO, hoje))) return falha(403, MSG_SEM_ACIMA);
  if (un.extinta) return falha(409, 'Esta unidade foi extinta.');
  const muda = d.maeId !== undefined && d.maeId !== un.mae_id;
  let maeId = un.mae_id;
  if (muda) {
    const destino = await conferirMovimento(c, usuarioId, un, d.maeId!, hoje);
    if (!destino.ok) return destino;
    maeId = destino.valor.id;
  }
  if (d.tipo !== undefined && !(await tipoExiste(c, d.tipo))) return falha(400, MSG_TIPO, { campos: { tipo: MSG_TIPO } });
  // 6.264.1: a OME do ESE só vale no Grupamento e o Ponto-base só na Seção; o tipo não muda com a marca posta
  if (d.tipo !== undefined) {
    const marcas = (await c.query<{ ome: boolean; ponto: boolean }>('select ese_ome_id is not null as ome, ese_ponto_base_id is not null as ponto from unidade where id = $1', [un.id])).rows[0]!;
    const recusa = marcas.ome && d.tipo !== 'grupamento' ? MSG_TIPO_COM_OME : marcas.ponto && d.tipo !== 'secao' ? MSG_TIPO_COM_PONTO_BASE : null;
    if (recusa) return falha(409, recusa, { campos: { tipo: recusa } });
  }
  // a unidade é lida de novo, já travada: renomear não desfaz um "mover" que outra pessoa fez entre a leitura de cima e esta gravação
  const atual = (await c.query<{ mae_id: string | null; sigla: string }>('select mae_id, sigla from unidade where id = $1 for update', [un.id])).rows[0]!;
  const maeEfetiva = muda ? maeId : atual.mae_id;
  if (maeEfetiva) {
    await c.query('select 1 from unidade where id = $1 for update', [maeEfetiva]);
    const repetida = (muda || d.sigla !== undefined) && (await avisoDeSiglaRepetida(c, maeEfetiva, d.sigla ?? atual.sigla, un.id, hoje));
    if (repetida) return falha(409, repetida, { campos: { sigla: repetida } });
  }
  // só o que o pedido manda é gravado: o lugar (`mae_id`) só muda quando o pedido é de mover
  await c.query(
    `update unidade set sigla = coalesce($2, sigla), nome = coalesce($3, nome), tipo = coalesce($4, tipo), mae_id = case when $6::boolean then $5::uuid else mae_id end
      where id = $1 and (sigla, nome, tipo, mae_id) is distinct from (coalesce($2, sigla), coalesce($3, nome), coalesce($4, tipo), case when $6::boolean then $5::uuid else mae_id end)`,
    [un.id, d.sigla ?? null, d.nome ?? null, d.tipo ?? null, maeId, muda],
  );
  return feito(null);
}

/** Extingue a unidade no último dia `ate`: nível de gestão nela e acima dela, não é a raiz, `ate` não antes do início e nada ainda ligado (unidades de baixo e militares lotados depois dessa data). */
export async function extinguirUnidade(c: Consulta, usuarioId: string, hoje: string, un: UnidadeBasica, ate: string): Promise<Resultado<null>> {
  if (!(await temPapel(c, usuarioId, un.id, GESTAO, hoje))) return falha(403, MSG_SEM_ACIMA);
  if (un.mae_id === null) return falha(400, MSG_RAIZ_NAO_EXTINGUE);
  if (!(await temPapelAcima(c, usuarioId, un.id, GESTAO, hoje))) return falha(403, MSG_SEM_ACIMA);
  if (ate < un.desde) return falha(400, MSG_FIM_ANTES, { campos: { ate: MSG_FIM_ANTES } });
  const { rows } = await c.query<{ unidades: number; militares: number }>(
    `select (select count(*)::int from unidade d where d.caminho <@ u.caminho and d.id <> u.id and (d.ate is null or d.ate > $2::date)) as unidades,
            (select count(distinct r.militar_id)::int from rastreio r where r.unidade_id = u.id and (r.ate is null or r.ate > $2::date)) as militares
       from unidade u where u.id = $1`,
    [un.id, ate],
  );
  const { unidades, militares } = rows[0]!;
  if (unidades || militares) return falha(409, `Antes de extinguir, mova ${unidades} unidades e ${militares} militares lotados.`, { unidades, militares });
  await c.query('update unidade set ate = $2 where id = $1', [un.id, ate]);
  return feito(null);
}

/** Grava o endereço próprio da unidade, ou o tira (`null`: ela volta a usar o da de cima): nível de gestão nela, o assunto Endereço não travado por cima (o administrador nunca é travado) e a unidade em vigor. */
export async function gravarEnderecoDaUnidade(c: Consulta, usuarioId: string, hoje: string, un: UnidadeBasica, endereco: EnderecoDaUnidade | null): Promise<Resultado<null>> {
  const recusa = await recusaDePapel(c, usuarioId, un.id, GESTAO, hoje);
  if (recusa) return falha(recusa.status, recusa.erro);
  if (!(await ehAdministrador(c, usuarioId, hoje))) {
    const trava = await travaDoTema(c, un.id, 'endereco', hoje);
    if (trava) return falha(409, MSG_TRAVADO(trava.rotulo));
  }
  if (un.extinta) return falha(409, 'Esta unidade foi extinta.');
  await c.query('update unidade set cep = $2, logradouro = $3, numero = $4, complemento = $5, bairro = $6, cidade = $7, uf = $8 where id = $1', [
    un.id, endereco?.cep ?? null, endereco?.logradouro ?? null, endereco?.numero ?? null, endereco?.complemento ?? null, endereco?.bairro ?? null, endereco?.cidade ?? null, endereco?.uf ?? null,
  ]);
  // a posição no mapa (6.102.7) anda com o endereço próprio: tirar o endereço a tira; gravar sem as duas chaves (a planilha da Estrutura) a deixa como está
  if (!endereco) await c.query('update unidade set latitude = null, longitude = null where id = $1', [un.id]);
  else if (endereco.latitude !== undefined || endereco.longitude !== undefined) {
    await c.query('update unidade set latitude = $2, longitude = $3 where id = $1', [un.id, endereco.latitude ?? null, endereco.longitude ?? null]);
  }
  return feito(null);
}

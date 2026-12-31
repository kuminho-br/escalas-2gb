// As operações da árvore de unidades (criar, renomear e mover, extinguir, gravar o endereço), sem Hono (6.124): uma regra só, usada pelas rotas da tela (`estrutura.ts`) e pela carga da planilha da Estrutura
// (`importacao/estrutura.ts`), para a planilha nunca ter regra própria. Cada operação confere o poder de quem pede, as regras do modelo e só então grava, e devolve o que fez ou o que recusou (o status e o corpo que a
// rota responderia). Elas leem e gravam pela `Consulta` que recebem: a rota passa a transação aberta pela `comUsuario` (que leva a conta à auditoria); a carga passa a transação da planilha inteira (tudo ou nada).
import { MSG_TRAVADO, oQueMoverAntesDeExtinguir, type EnderecoDaUnidade, type AlteracaoDeUnidade, type NovaUnidade } from 'contratos';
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

/** Os cadastros com nome único na linha da árvore (a migração 0130), na ordem em que a conferência os trava, lista e conta. */
const CADASTROS_COM_NOME_NA_LINHA = ['servico', 'escala', 'modelo_guarnicao', 'funcao', 'equipe'] as const;
const LISTA_DOS_NOMES_REPETIDOS = 20;
export type NomeRepetidoAoMover = { cadastro: (typeof CADASTROS_COM_NOME_NA_LINHA)[number]; nome: string; unidadeDeBaixo: string; unidadeDeCima: string };

/** O texto da recusa do mover por nome repetido: um nome conta qual é; vários, quantos. */
export function msgNomesRepetidosAoMover(total: number, primeiro: NomeRepetidoAoMover | undefined): string {
  if (total === 1 && primeiro) {
    const cadastro = { servico: 'serviço', escala: 'escala', modelo_guarnicao: 'guarnição', funcao: 'função', equipe: 'equipe' }[primeiro.cadastro];
    return `Não dá para mover: "${primeiro.nome}" (${cadastro}) de ${primeiro.unidadeDeBaixo} já existe em ${primeiro.unidadeDeCima}. Troque o nome antes de mover.`;
  }
  return `Não dá para mover: ${total} nomes já existem na nova linha da árvore. Troque os nomes antes de mover.`;
}

/**
 * 6.306.2: mover a unidade muda a linha de toda a subárvore dela sem tocar nos itens, e a 0130 só confere ao criar, renomear e trocar a dona do item. Aqui, cada item da unidade ou de uma de baixo (serviço, escala,
 * guarnição, função, equipe) é comparado com os da nova linha de cima (o destino e as acima dele), por `lower(btrim(nome))`, como a 0130; desativados e guardados contam. Uma consulta só para os cinco cadastros (duas listas ligadas por cadastro e nome, e não uma busca para cada item);
 * `itens` traz até 20, na ordem de cadastro e nome, e `total` conta todos. Os advisory locks são os da 0130 (a mesma chave e a mesma ordem), para o item criado ao mesmo tempo no destino esperar o mover.
 */
export async function nomesRepetidosAoMover(c: Consulta, unidadeId: string, destinoId: string): Promise<{ total: number; itens: NomeRepetidoAoMover[] }> {
  for (const tabela of CADASTROS_COM_NOME_NA_LINHA) await c.query("select pg_advisory_xact_lock(hashtext('nome_unico_' || $1::text))", [tabela]);
  const todos = CADASTROS_COM_NOME_NA_LINHA.map((t, i) => `select ${i + 1} as ordem, '${t}'::text as cadastro, id, nome, lower(btrim(nome)) as chave, unidade_id from ${t}`).join(' union all ');
  // duas listas pequenas ligadas por (cadastro, chave), o que deixa o banco usar um hash join: os itens da subárvore e, de cada nome, a unidade mais alta da linha do destino que o tem
  const { rows } = await c.query<NomeRepetidoAoMover & { total: number }>(
    `with todos as (${todos}),
          movida as (select caminho from unidade where id = $1),
          destino as (select caminho from unidade where id = $2),
          de_baixo as (
            select t.ordem, t.cadastro, t.id, t.nome, t.chave, ub.sigla
              from todos t join unidade ub on ub.id = t.unidade_id
             where ub.caminho <@ (select caminho from movida)
          ),
          de_cima as (
            select distinct on (t.cadastro, t.chave) t.cadastro, t.chave, uc.sigla
              from todos t join unidade uc on uc.id = t.unidade_id
             where uc.caminho @> (select caminho from destino)
             order by t.cadastro, t.chave, uc.caminho
          )
     select b.cadastro, b.nome, b.sigla as "unidadeDeBaixo", c.sigla as "unidadeDeCima", (count(*) over ())::int as total
       from de_baixo b
       join de_cima c on c.cadastro = b.cadastro and c.chave = b.chave
      order by b.ordem, b.nome, b.id
      limit ${LISTA_DOS_NOMES_REPETIDOS}`,
    [unidadeId, destinoId],
  );
  return { total: rows[0]?.total ?? 0, itens: rows.map(({ total: _total, ...item }) => item) };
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
  // a unidade é lida de novo, já travada: renomear não desfaz um "mover" que outra pessoa fez entre a leitura de cima e esta gravação
  const atual = (await c.query<{ mae_id: string | null; sigla: string }>('select mae_id, sigla from unidade where id = $1 for update', [un.id])).rows[0]!;
  const maeEfetiva = muda ? maeId : atual.mae_id;
  if (maeEfetiva) {
    await c.query('select 1 from unidade where id = $1 for update', [maeEfetiva]);
    const repetida = (muda || d.sigla !== undefined) && (await avisoDeSiglaRepetida(c, maeEfetiva, d.sigla ?? atual.sigla, un.id, hoje));
    if (repetida) return falha(409, repetida, { campos: { sigla: repetida } });
  }
  // 6.306.2: mover muda a linha da árvore da unidade e das de baixo: o nome de serviço, escala, guarnição, função e equipe não pode repetir na nova linha (renomear só a sigla não confere nada)
  if (muda) {
    const repetidos = await nomesRepetidosAoMover(c, un.id, maeId!);
    if (repetidos.total) {
      const erro = msgNomesRepetidosAoMover(repetidos.total, repetidos.itens[0]);
      return falha(409, erro, { campos: { maeId: erro }, nomesRepetidos: repetidos.itens });
    }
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
  if (unidades || militares) return falha(409, oQueMoverAntesDeExtinguir(unidades, militares), { unidades, militares });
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

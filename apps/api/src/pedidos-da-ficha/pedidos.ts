// O pedido de atualização da própria ficha (6.116): criar ou juntar o pedido do militar, ler o pedido (o dele e a fila de quem cuida do Pecúlio) e as seções que ele pode editar.
import { MSG_SECAO_NAO_EDITAVEL, MSG_SEM_MUDANCA, SECOES_DO_PEDIDO, SECOES_LIBERADAS_POR_PADRAO, type CampoDoPedido, type MeuPedidoDaFicha, type PedidoDaFicha, type PedidoNaFicha, type PedidoNaFila, type SecaoDoPedido, type SecaoEditavelNaUnidade } from 'contratos';
import { ehAdministrador, podeNoAssunto } from '../acesso.ts';
import type { Consulta } from '../banco/banco.ts';
import { unidadeAtualDoMilitar } from '../cadastros/alterar-situacao.ts';
import { poderNoModulo } from '../cadastros/poder-no-militar.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { conferirCampo, iguais, valoresDaFicha, type Json } from './campos.ts';

/** Um pedido que o militar enviou foi recusado por inteiro: o status e o corpo da resposta. */
export class RecusaDoPedido extends Error {
  constructor(readonly status: 400 | 404 | 409, readonly corpo: { erro: string; campos?: Record<string, string> }) {
    super(corpo.erro);
  }
}

const DIA = (coluna: string) => `to_char(${coluna} at time zone 'America/Recife', 'YYYY-MM-DD')`;

type LinhaDoPedido = { id: string; militar_id: string; situacao: 'aguardando' | 'concluido'; pedido_em: string; concluido_em: string | null };
type LinhaDoCampo = {
  id: string; pedido_id: string; secao: SecaoDoPedido; campo: string; valor_atual: Json; valor_pedido: Json; situacao: 'pendente' | 'aprovado' | 'recusado'; motivo: string | null; decidido_em: string | null;
  analisando_nome: string | null; analisando_desde: string | null; ciente_em: string | null;
};

const COLUNAS_DO_PEDIDO = `p.id, p.militar_id, p.situacao, ${DIA('p.pedido_em')} as pedido_em, ${DIA('p.concluido_em')} as concluido_em`;
/** Quem analisa o campo (6.127): o posto sem " BM" e o nome de guerra de quem assumiu; sem conta (apagada) ou sem ninguém, vazio. */
const COLUNAS_DO_CAMPO = `pc.id, pc.pedido_id, pc.secao, pc.campo, pc.valor_atual, pc.valor_pedido, pc.situacao, pc.motivo, ${DIA('pc.decidido_em')} as decidido_em,
  regexp_replace(pa.sigla, ' BM$', '') || ' ' || ma.nome_guerra as analisando_nome, ${DIA('pc.analisando_desde')} as analisando_desde, ${DIA('pc.ciente_em')} as ciente_em`;
const QUEM_ANALISA = `left join usuario ua on ua.id = pc.analisando_por left join militar ma on ma.id = ua.militar_id left join posto_grad pa on pa.id = ma.posto_grad_id`;

/** Os pedidos dados, com os campos (o valor que a ficha tem AGORA ao lado do pedido: lido na hora, pode ser outro que o do dia do pedido). */
async function comCampos(c: Consulta, linhas: LinhaDoPedido[]): Promise<PedidoDaFicha[]> {
  if (!linhas.length) return [];
  const { rows } = await c.query<LinhaDoCampo>(
    `select ${COLUNAS_DO_CAMPO} from pedido_campo pc ${QUEM_ANALISA} where pc.pedido_id = any($1::uuid[]) order by pc.campo`,
    [linhas.map((l) => l.id)],
  );
  const atuais = new Map<string, Record<string, Json>>();
  for (const m of new Set(linhas.map((l) => l.militar_id))) atuais.set(m, await valoresDaFicha(c, m));
  return linhas.map((l) => ({
    id: l.id,
    situacao: l.situacao,
    pedidoEm: l.pedido_em,
    concluidoEm: l.concluido_em,
    campos: rows
      .filter((r) => r.pedido_id === l.id)
      .map((r): CampoDoPedido => ({
        id: r.id, secao: r.secao, campo: r.campo, pedido: r.valor_pedido, atual: atuais.get(l.militar_id)![r.campo] ?? null, noPedido: r.valor_atual,
        situacao: r.situacao, motivo: r.motivo, decididoEm: r.decidido_em,
        emAnalise: r.analisando_nome && r.analisando_desde ? { por: r.analisando_nome, desde: r.analisando_desde } : null,
        cienteEm: r.ciente_em,
        ...(r.campo === 'voluntarioPjes' ? { processoAtual: (atuais.get(l.militar_id)!.voluntarioPjesProcesso ?? null) as string | null } : {}),
      })),
  }));
}

/** O pedido `id` (ou null). */
export async function lerPedido(c: Consulta, id: string): Promise<(PedidoDaFicha & { militarId: string }) | null> {
  const { rows } = await c.query<LinhaDoPedido>(`select ${COLUNAS_DO_PEDIDO} from pedido_de_atualizacao p where p.id = $1`, [id]);
  const [p] = await comCampos(c, rows);
  return p ? { ...p, militarId: rows[0]!.militar_id } : null;
}

/** O militar da conta (a sessão); null se a conta não é de um militar ativo. */
export async function militarDaConta(c: Consulta, usuarioId: string): Promise<string | null> {
  return (await c.query<{ militar_id: string | null }>('select militar_id from usuario where id = $1 and ativo', [usuarioId])).rows[0]?.militar_id ?? null;
}

type LinhaDaConfiguracao = { secao: SecaoDoPedido; editavel: boolean; unidade_id: string; sigla: string; nivel: number };

/** As configurações das seções que valem para `unidadeId`: as da unidade e as das de cima (a mais próxima primeiro). */
async function configuracoesQueValemPara(c: Consulta, unidadeId: string): Promise<LinhaDaConfiguracao[]> {
  return (await c.query<LinhaDaConfiguracao>(
    `select se.secao, se.editavel, se.unidade_id, a.sigla, nlevel(a.caminho) as nivel
       from secao_editavel se join unidade a on a.id = se.unidade_id join unidade un on un.id = $1
      where a.caminho @> un.caminho order by nlevel(a.caminho) desc`,
    [unidadeId],
  )).rows;
}

/** As seções, cada uma com a regra que vale numa unidade: a da própria unidade, senão a da unidade de cima mais próxima, senão o padrão (todas editáveis). */
export async function secoesDaUnidade(c: Consulta, unidadeId: string): Promise<SecaoEditavelNaUnidade[]> {
  const linhas = await configuracoesQueValemPara(c, unidadeId);
  return SECOES_DO_PEDIDO.map((secao): SecaoEditavelNaUnidade => {
    const regra = linhas.find((l) => l.secao === secao);
    if (!regra) return { secao, editavel: SECOES_LIBERADAS_POR_PADRAO.includes(secao), origem: 'padrao', deUnidade: null };
    const propria = regra.unidade_id === unidadeId;
    return { secao, editavel: regra.editavel, origem: propria ? 'propria' : 'herdada', deUnidade: propria ? null : regra.sigla };
  });
}

/** Marca ou desmarca uma seção como editável pelo militar, na unidade (uma linha por unidade e seção). Na transação de quem chama. */
export async function definirSecaoEditavel(tx: Consulta, unidadeId: string, secao: SecaoDoPedido, editavel: boolean, usuarioId: string): Promise<void> {
  await tx.query(
    `insert into secao_editavel (unidade_id, secao, editavel, definida_por) values ($1, $2, $3, $4)
       on conflict (unidade_id, secao) do update set editavel = excluded.editavel, definida_por = excluded.definida_por, definida_em = now()`,
    [unidadeId, secao, editavel, usuarioId],
  );
}

/**
 * As seções que o militar pode editar (pedir): a configuração mais próxima de cada seção na hierarquia da lotação dele (a da própria unidade, senão a da de cima mais próxima), senão o padrão.
 * Sem lotação hoje, o padrão.
 */
export async function secoesEditaveis(c: Consulta, militarId: string, hoje: string): Promise<SecaoDoPedido[]> {
  const unidade = await unidadeAtualDoMilitar(c, militarId, hoje);
  const regras = unidade ? await secoesDaUnidade(c, unidade) : SECOES_DO_PEDIDO.map((secao) => ({ secao, editavel: SECOES_LIBERADAS_POR_PADRAO.includes(secao) }));
  return regras.filter((r) => r.editavel).map((r) => r.secao);
}

/**
 * Junta os campos ao pedido que espera (ou abre um): só o que mudou, com o valor conferido pelas regras da ficha. O campo repetido fica com o valor novo (e volta a pendente, se já tinha sido decidido);
 * o que voltou a ser igual ao da ficha sai do pedido; o pedido que fica sem campo pendente conclui (se tem decididos) ou some (se não tem nada). Na transação de quem chama.
 * Devolve o pedido, ou null quando ele deixou de existir. Recusa com `RecusaDoPedido`.
 */
export async function pedirAtualizacao(tx: Consulta, militarId: string, campos: { secao: SecaoDoPedido; campo: string; valor: Json }[], hoje: string): Promise<{ pedido: PedidoDaFicha | null; criado: boolean }> {
  // um pedido por vez: as duas gravações do mesmo militar esperam uma pela outra
  await tx.query('select id from militar where id = $1 for update', [militarId]);
  const editaveis = await secoesEditaveis(tx, militarId, hoje);
  const atual = await valoresDaFicha(tx, militarId);
  let pedidoId = (await tx.query<{ id: string }>("select id from pedido_de_atualizacao where militar_id = $1 and situacao = 'aguardando' for update", [militarId])).rows[0]?.id ?? null;
  // o que o militar já pediu e espera: o campo composto (o endereço, o nascimento) que ele pede de novo soma a isso, e não ao que a ficha tem (senão o segundo pedido apagaria o primeiro)
  const queEsperam = pedidoId
    ? Object.fromEntries((await tx.query<{ campo: string; valor_pedido: Json }>("select campo, valor_pedido from pedido_campo where pedido_id = $1 and situacao = 'pendente'", [pedidoId])).rows.map((r) => [r.campo, r.valor_pedido]))
    : {};
  const base = { ...atual, ...queEsperam };
  const erros: Record<string, string> = {};
  const conferidos: { secao: SecaoDoPedido; campo: string; valor: Json }[] = [];
  for (const x of campos) {
    if (!editaveis.includes(x.secao)) throw new RecusaDoPedido(400, { erro: MSG_SECAO_NAO_EDITAVEL, campos: { [x.campo]: MSG_SECAO_NAO_EDITAVEL } });
    const r = conferirCampo(x.secao, x.campo, x.valor, base);
    if (!r.ok) Object.assign(erros, r.campos);
    else conferidos.push({ secao: x.secao, campo: x.campo, valor: r.valor });
  }
  if (Object.keys(erros).length) throw new RecusaDoPedido(400, { erro: 'Confira os campos destacados.', campos: erros });

  let criado = false;
  let mudou = 0;
  for (const x of conferidos) {
    const igual = iguais(x.valor, atual[x.campo]);
    if (igual) {
      // voltou ao que a ficha já tem: o campo que esperava sai do pedido (o já decidido fica como está)
      if (pedidoId) mudou += (await tx.query("delete from pedido_campo where pedido_id = $1 and campo = $2 and situacao = 'pendente' returning id", [pedidoId, x.campo])).rows.length;
      continue;
    }
    if (!pedidoId) {
      pedidoId = (await tx.query<{ id: string }>('insert into pedido_de_atualizacao (militar_id) values ($1) returning id', [militarId])).rows[0]!.id;
      criado = true;
    }
    await tx.query(
      `insert into pedido_campo (pedido_id, secao, campo, valor_atual, valor_pedido) values ($1, $2, $3, $4::jsonb, $5::jsonb)
         on conflict (pedido_id, campo) do update set valor_atual = excluded.valor_atual, valor_pedido = excluded.valor_pedido, secao = excluded.secao,
           situacao = 'pendente', motivo = null, decidido_por = null, decidido_em = null, ciente_em = null`,
      [pedidoId, x.secao, x.campo, JSON.stringify(atual[x.campo] ?? null), JSON.stringify(x.valor)],
    );
    // pedir de novo um campo é ter visto a decisão dele no pedido anterior (6.127): o aviso da tela inicial não fica preso num "Ciente" que a ficha já não mostra (ela mostra o campo do pedido novo)
    await tx.query(
      `update pedido_campo set ciente_em = coalesce(ciente_em, now())
        where campo = $2 and situacao <> 'pendente' and pedido_id <> $3 and pedido_id in (select id from pedido_de_atualizacao where militar_id = $1)`,
      [militarId, x.campo, pedidoId],
    );
    mudou++;
  }
  if (!mudou || !pedidoId) throw new RecusaDoPedido(400, { erro: MSG_SEM_MUDANCA });
  // o pedido que ficou sem campo pendente: conclui (há decididos) ou some (não há nada)
  const { rows: restantes } = await tx.query<{ pendentes: number; todos: number }>(
    "select count(*) filter (where situacao = 'pendente')::int as pendentes, count(*)::int as todos from pedido_campo where pedido_id = $1",
    [pedidoId],
  );
  if (restantes[0]!.todos === 0) {
    await tx.query('delete from pedido_de_atualizacao where id = $1', [pedidoId]);
    return { pedido: null, criado: false };
  }
  if (restantes[0]!.pendentes === 0) await tx.query("update pedido_de_atualizacao set situacao = 'concluido', concluido_em = now() where id = $1", [pedidoId]);
  const pedido = await lerPedido(tx, pedidoId);
  return { pedido: pedido ? { id: pedido.id, situacao: pedido.situacao, pedidoEm: pedido.pedidoEm, concluidoEm: pedido.concluidoEm, campos: pedido.campos } : null, criado };
}

/**
 * O que o militar vê: as seções que edita, o pedido que espera, o último concluído e se há campo decidido em que ele ainda não deu "Ciente" (6.127: o aviso da tela inicial fica até o último "Ciente"
 * e não some mais só por abrir a ficha). Só contam os pedidos que a ficha mostra (o que espera e o último concluído).
 */
export async function meuPedido(c: Consulta, militarId: string, hoje: string): Promise<MeuPedidoDaFicha> {
  const { rows } = await c.query<LinhaDoPedido>(
    `select ${COLUNAS_DO_PEDIDO} from pedido_de_atualizacao p
      where p.militar_id = $1 and (p.situacao = 'aguardando' or p.id = (select x.id from pedido_de_atualizacao x where x.militar_id = $1 and x.situacao = 'concluido' order by x.concluido_em desc, x.pedido_em desc limit 1))`,
    [militarId],
  );
  const pedidos = await comCampos(c, rows);
  return {
    secoesEditaveis: await secoesEditaveis(c, militarId, hoje),
    aguardando: pedidos.find((p) => p.situacao === 'aguardando') ?? null,
    ultimo: pedidos.find((p) => p.situacao === 'concluido') ?? null,
    analisadoNaoVisto: pedidos.some((p) => p.campos.some((k) => k.situacao !== 'pendente' && k.cienteEm === null)),
  };
}

/** A pessoa que cuida do Pecúlio assumiu a análise do campo `campoId` (que ainda espera): troca quem analisa, se outra pessoa já tinha assumido. Na transação de quem chama, com o campo travado. */
export async function assumirAnalise(tx: Consulta, campoId: string, usuarioId: string): Promise<void> {
  await tx.query('update pedido_campo set analisando_por = $2, analisando_desde = now() where id = $1', [campoId, usuarioId]);
}

/** Largar a análise: só tira o "em análise" se ele é de quem larga (se outra pessoa assumiu depois, a análise continua dela). Na transação de quem chama, com o campo travado. */
export async function largarAnalise(tx: Consulta, campoId: string, usuarioId: string): Promise<void> {
  await tx.query('update pedido_campo set analisando_por = null, analisando_desde = null where id = $1 and analisando_por = $2', [campoId, usuarioId]);
}

/** O "Ciente" do militar no campo decidido: guarda o dia (o primeiro ciente vale; o seguinte não muda nada). Na transação de quem chama. */
export async function darCiente(tx: Consulta, campoId: string): Promise<void> {
  await tx.query('update pedido_campo set ciente_em = coalesce(ciente_em, now()) where id = $1', [campoId]);
}

/**
 * Quem pode decidir os campos do militar: quem cuida do Pecúlio da lotação atual dele (o poder ou a competência, também de cima); sem lotação, só o administrador. Os campos da seção Habilitações
 * (motorista e CNH) também são decididos por quem escala o militar (6.130, item 144): `secao` diz de que seção é o campo; sem ela, vale só o Pecúlio.
 */
export async function podeDecidirDe(c: Consulta, usuarioId: string, militarId: string, hoje: string, secao?: SecaoDoPedido): Promise<boolean> {
  const unidade = await unidadeAtualDoMilitar(c, militarId, hoje);
  const peculio = unidade ? await podeNoAssunto(c, usuarioId, 'peculio', { unidadeId: unidade }, hoje) : await ehAdministrador(c, usuarioId, hoje);
  return peculio || (secao === 'habilitacoes' && (await poderNoModulo(c, usuarioId, militarId, 'escalas', hoje)));
}

/**
 * O pedido sem os campos de Dados pessoais (CPF, nascimento, RG e endereço, com o valor pedido e o de hoje): quem só escala decide as Habilitações (6.130, item 144) e não vê esses dados, nem na resposta da decisão.
 */
export function semDadosPessoais<T extends PedidoDaFicha>(pedido: T): T {
  return { ...pedido, campos: pedido.campos.filter((c) => c.secao !== 'dados_pessoais') };
}

/** O que a ficha mostra do pedido do militar: o que espera e, por seção, se a pessoa decide. */
export async function pedidoNaFicha(c: Consulta, usuarioId: string, militarId: string, hoje: string): Promise<PedidoNaFicha> {
  const podeDecidir = Object.fromEntries(await Promise.all(SECOES_DO_PEDIDO.map(async (s) => [s, await podeDecidirDe(c, usuarioId, militarId, hoje, s)]))) as Record<SecaoDoPedido, boolean>;
  const { aguardando } = await meuPedido(c, militarId, hoje);
  // os dados pessoais pedidos (CPF, nascimento, endereço) só aparecem para quem cuida do Pecúlio, como na ficha
  const pedido = aguardando ? { ...aguardando, campos: aguardando.campos.filter((x) => x.secao !== 'dados_pessoais' || podeDecidir.dados_pessoais) } : null;
  return { pedido: pedido && pedido.campos.length ? pedido : null, podeDecidir };
}

type LinhaDoPedidoDeUm = LinhaDoPedido & { posto: string; nome_guerra: string; matricula: string; unidade_id: string | null };

/** Os pedidos com quem pediu (posto, nome de guerra, matrícula e a lotação pelo rótulo da 6.92). */
async function comMilitar(c: Consulta, linhas: LinhaDoPedidoDeUm[], hoje: string): Promise<PedidoNaFila[]> {
  const pedidos = await comCampos(c, linhas);
  const rotulos = await rotuloDaLotacao(c, linhas.map((r) => r.unidade_id), hoje);
  return linhas.map((r, i) => ({ ...pedidos[i]!, militar: { id: r.militar_id, posto: r.posto, nomeGuerra: r.nome_guerra, matricula: r.matricula, lotacao: (r.unidade_id && rotulos.get(r.unidade_id)) || null } }));
}

/** A fila de uma unidade: os pedidos aguardando dos militares lotados nela ou abaixo, que a pessoa cuida do Pecúlio, do mais antigo para o mais novo. */
export async function filaDaUnidade(c: Consulta, usuarioId: string, unidadeId: string, hoje: string): Promise<PedidoNaFila[]> {
  const { rows } = await c.query<LinhaDoPedidoDeUm>(
    `select ${COLUNAS_DO_PEDIDO}, po.sigla as posto, m.nome_guerra, m.matricula, un.id as unidade_id
       from pedido_de_atualizacao p
       join militar m on m.id = p.militar_id join posto_grad po on po.id = m.posto_grad_id
       join rastreio r on r.militar_id = m.id and r.desde <= $2::date and (r.ate is null or r.ate >= $2::date)
       join unidade un on un.id = r.unidade_id
       join unidade alvo on alvo.id = $1 and alvo.caminho @> un.caminho
      where p.situacao = 'aguardando'
      order by p.pedido_em, p.id`,
    [unidadeId, hoje],
  );
  // só os militares que a pessoa cuida (uma pergunta por unidade de lotação, não por pedido)
  const podePorUnidade = new Map<string, boolean>();
  for (const u of new Set(rows.map((r) => r.unidade_id!))) podePorUnidade.set(u, await podeNoAssunto(c, usuarioId, 'peculio', { unidadeId: u }, hoje));
  return comMilitar(c, rows.filter((r) => podePorUnidade.get(r.unidade_id!)), hoje);
}

/** O pedido `id` na forma da fila (com quem pediu), para devolver depois de assumir ou largar uma análise; null se ele não existe. */
export async function lerPedidoNaFila(c: Consulta, id: string, hoje: string): Promise<PedidoNaFila | null> {
  const { rows } = await c.query<LinhaDoPedidoDeUm>(
    `select ${COLUNAS_DO_PEDIDO}, po.sigla as posto, m.nome_guerra, m.matricula,
            (select r.unidade_id from rastreio r where r.militar_id = m.id and r.desde <= $2::date and (r.ate is null or r.ate >= $2::date) order by r.desde desc limit 1) as unidade_id
       from pedido_de_atualizacao p
       join militar m on m.id = p.militar_id join posto_grad po on po.id = m.posto_grad_id
      where p.id = $1`,
    [id, hoje],
  );
  return (await comMilitar(c, rows, hoje))[0] ?? null;
}

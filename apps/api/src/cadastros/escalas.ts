// Escalas: serviços reunidos na ordem de preenchimento, publicação e guarnições por turno, com versões
// por vigência (RN-93). Excluir escala é desativar.
import {
  EdicaoEscala,
  Mes,
  mesParaData,
  NovaEscala,
  ServicosDaEscala,
  MarcaDeBlocos,
  MudancaDeLigamentoDaEquipe,
  SituacaoEscala,
  textoFaixa,
  tituloPadraoEscala,
  VinculosDaEscala,
  type DesligamentoDaEscala,
  type Escala,
  type LinhaEscala,
  type PapelNaRodada,
  type VinculoSalvo,
  mesPorExtenso,
} from 'contratos';
import { candidatos, COLUNAS_DA_ADAPTACAO, encobrir, marcasDaAdaptacao, naArvore, unidadeQueLe, type LinhaDaAdaptacao } from './heranca.ts';
import { normalizar } from 'dominio';
import { Hono, type Context } from 'hono';
import { CADASTRO, GESTAO, exigirPapel, exigirSessao, unidadeDoRegistro, type AmbienteApi } from '../acesso.ts';
import { exigirLeituraDaEscala } from '../visao/leitura.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { mesPassado, versoesDasGuarnicoes, type MemoDoPedido } from './guarnicoes.ts';
import { faixasDosTurnos } from './escalas-regras.ts';
import { versaoNoMes } from './guarnicoes-regras.ts';
import { nomeNaLinha, nomeNaLinhaAoRenomear, recusaDoNomeNaLinha } from './nome-na-linha.ts';
import { ehDoPapelSql } from './servico-do-papel.ts';
import { exigirSemTrava, travarSeOTemaEstiver } from '../travas/travas.ts';
import { adaptacaoNaFicha } from './adaptacao.ts';
import { registrarMudanca } from './mudanca.ts';
import { marcaDosBlocosSql, marcaQueVem, quemMarcou } from '../voluntariado/marca-dos-blocos.ts';

type Ctx = Context<AmbienteApi>;
const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR');

/** Serviços da escala na ordem de preenchimento; `papel` é o da escala de rodada de cotas (6.313.1) e nulo nas outras. */
async function servicosDaEscala(c: Consulta, escalaId: string) {
  return (
    await c.query<{ id: string; nome: string; cor: string; ativo: boolean; papel: PapelNaRodada | null }>(
      `select s.id, s.nome, s.cor, s.ativo, es.papel from escala_servico es join servico s on s.id = es.servico_id
        where es.escala_id = $1 order by es.ordem`,
      [escalaId],
    )
  ).rows;
}

/** Faixas de horário dos turnos dos serviços (cada coluna da matriz) e se a letra acompanha a faixa. */
export async function faixasDaEscala(c: Consulta, servicoIds: string[]) {
  if (!servicoIds.length) return faixasDosTurnos([]);
  const { rows } = await c.query<{ servico: string; letra: 'A' | 'B' | 'C'; inicio: string; fim: string }>(
    `select s.nome as servico, t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim
       from turno t join servico s on s.id = t.servico_id
      where t.servico_id = any($1)`,
    [servicoIds],
  );
  return faixasDosTurnos(rows);
}

/**
 * Versões de vínculos, a mais recente primeiro, com a situação da guarnição em cada vigência. Com `vista` (6.98.6), como a unidade as lê no mês: cada guarnição é a que vale para ela, e a faixa acompanha
 * o serviço adaptado (o vínculo das 07h do GB passa às 08h quando o turno da mesma letra, na adaptação da unidade, começa às 08h). Sem `vista`, o que a dona gravou. Uma consulta só para os itens.
 */
export async function vinculosDaEscala(c: Consulta, escalaId: string, vista?: { unidadeId: string; mes: string }, memo?: MemoDoPedido): Promise<Escala['vinculos']> {
  return (await vinculosDasEscalas(c, [escalaId], vista, memo)).get(escalaId.toLowerCase()) ?? [];
}

/**
 * Os vínculos de várias escalas de uma vez (6.219): uma leitura das versões e uma dos itens para todas, em vez de uma de cada por escala. Cada escala sai como sai de `vinculosDaEscala`; a que não
 * tem versão devolve a lista vazia (e, sem nenhuma versão, nem os itens são lidos). O mapa tem os ids em minúsculas. Com o `memo` do pedido, só vai ao banco pelas escalas que ele ainda não leu. Sem escala, não consulta.
 */
export async function vinculosDasEscalas(c: Consulta, escalaIds: string[], vista?: { unidadeId: string; mes: string }, memo?: MemoDoPedido): Promise<Map<string, Escala['vinculos']>> {
  const sufixo = vista ? `|${vista.unidadeId}|${vista.mes}` : '|';
  const chaveDe = (id: string) => `${id}${sufixo}`;
  const pedidas = [...new Set(escalaIds.map((id) => id.toLowerCase()))];
  const faltam = memo ? pedidas.filter((id) => !memo.vinculos.has(chaveDe(id))) : pedidas;
  const lidos = faltam.length ? await lerVinculos(c, faltam, vista, memo) : new Map<string, Escala['vinculos']>();
  if (memo) for (const [id, v] of lidos) memo.vinculos.set(chaveDe(id), v);
  return new Map(pedidas.map((id) => [id, (memo ? memo.vinculos.get(chaveDe(id)) : lidos.get(id)) ?? []]));
}

async function lerVinculos(c: Consulta, escalaIds: string[], vista?: { unidadeId: string; mes: string }, memo?: MemoDoPedido): Promise<Map<string, Escala['vinculos']>> {
  // com uma escala só (o painel do dia lê uma por vez), todas as versões são dela: a linha não traz o escala_id (menos bytes)
  const vs = (
    await c.query<{ id: string; escala_id?: string; vigencia: string }>(
      escalaIds.length === 1
        ? `select id, to_char(vigencia_desde, 'YYYY-MM') as vigencia from escala_vinculo_versao where escala_id = $1::uuid order by vigencia_desde desc`
        : `select id, escala_id, to_char(vigencia_desde, 'YYYY-MM') as vigencia from escala_vinculo_versao where escala_id = any($1::uuid[]) order by escala_id, vigencia_desde desc`,
      escalaIds.length === 1 ? [escalaIds[0]] : [escalaIds],
    )
  ).rows;
  const porEscala = new Map<string, Escala['vinculos']>(escalaIds.map((id) => [id, []]));
  if (!vs.length) return porEscala;
  const itens = (
    await c.query<{ versao_id: string; modelo_id: string; guarnicao: string; inicio: string; fim: string }>(
      vista
        ? `select distinct eg.versao_id, g.id as modelo_id, g.nome as guarnicao, to_char(coalesce(f.inicio, eg.inicio), 'HH24:MI') as inicio, to_char(coalesce(f.fim, eg.fim), 'HH24:MI') as fim
             from escala_modelo_guarnicao eg join escala_vinculo_versao ev on ev.id = eg.versao_id
             join modelo_guarnicao g on g.id = modelo_em_vigor(eg.modelo_id, $2, $3::date)
             left join lateral (
               select n.inicio, n.fim from escala_servico es join turno t on t.servico_id = es.servico_id
                      join turno n on n.servico_id = servico_em_vigor(es.servico_id, $2, $3::date) and n.letra = t.letra
                where es.escala_id = ev.escala_id and t.inicio = eg.inicio and t.fim = eg.fim) f on true
            where eg.versao_id = any($1) order by g.nome, inicio, fim`
        : `select eg.versao_id, eg.modelo_id, g.nome as guarnicao, to_char(eg.inicio, 'HH24:MI') as inicio, to_char(eg.fim, 'HH24:MI') as fim
             from escala_modelo_guarnicao eg join modelo_guarnicao g on g.id = eg.modelo_id
            where eg.versao_id = any($1) order by g.nome, eg.inicio, eg.fim`,
      vista ? [vs.map((v) => v.id), vista.unidadeId, mesParaData(vista.mes)] : [vs.map((v) => v.id)],
    )
  ).rows;
  const versoesG = await versoesDasGuarnicoes(c, [...new Set(itens.map((i) => i.modelo_id))], memo);
  for (const v of vs) {
    porEscala.get(v.escala_id ?? escalaIds[0]!)!.push({
      vigencia: v.vigencia,
      itens: itens
        .filter((i) => i.versao_id === v.id)
        .map(
          (i): VinculoSalvo => ({
            modeloId: i.modelo_id,
            guarnicao: i.guarnicao,
            // guarnição que só começa depois não está desativada
            ativaNoMes: versaoNoMes(versoesG.get(i.modelo_id) ?? [], v.vigencia)?.ativa ?? true,
            inicio: i.inicio,
            fim: i.fim,
          }),
        ),
    });
  }
  return porEscala;
}

async function carregarEscala(c: Consulta, id: string): Promise<Escala> {
  const e = (
    await c.query<{ id: string; nome: string; titulo: string; militares_doc: Escala['militaresDoc']; dias_doc: Escala['diasDoc']; resumo_por_militar: boolean; servico_no_pdf: boolean; ativa: boolean; monta_blocos_voluntariado: boolean; distribuicao: Escala['distribuicao']; assinante_funcao: string | null; assinante_id: string | null; assinante_posto: string | null; assinante_nome_guerra: string | null }>(
      `select e.id, e.nome, e.titulo, e.militares_doc, e.dias_doc, e.resumo_por_militar, e.servico_no_pdf, e.ativa, e.monta_blocos_voluntariado, e.distribuicao, e.assinante_funcao,
              m.id as assinante_id, p.sigla as assinante_posto, m.nome_guerra as assinante_nome_guerra
         from escala e left join militar m on m.id = e.assinante_id left join posto_grad p on p.id = m.posto_grad_id where e.id = $1`,
      [id],
    )
  ).rows[0]!;
  const servicos = await servicosDaEscala(c, id);
  return {
    id: e.id,
    nome: e.nome,
    titulo: e.titulo,
    militaresDoc: e.militares_doc,
    diasDoc: e.dias_doc,
    resumoPorMilitar: e.resumo_por_militar,
    servicoNoPdf: e.servico_no_pdf,
    assinante: e.assinante_id ? { militarId: e.assinante_id, posto: e.assinante_posto!, nomeGuerra: e.assinante_nome_guerra! } : null,
    assinanteFuncao: e.assinante_funcao,
    ativa: e.ativa,
    distribuicao: e.distribuicao,
    montaBlocosVoluntariado: e.monta_blocos_voluntariado,
    servicos,
    ...(await faixasDaEscala(c, servicos.map((s) => s.id))),
    vinculos: await vinculosDaEscala(c, id),
  };
}

/** A escala da unidade com o mesmo nome (sem caixa nem acento), fora a própria. */
async function escalaComNome(c: Consulta, unidadeId: string, nome: string, exceto?: string): Promise<string | null> {
  const { rows } = await c.query<{ id: string; nome: string }>('select id, nome from escala where unidade_id = $1', [unidadeId]);
  return rows.find((e) => e.id !== exceto && normalizar(e.nome) === normalizar(nome))?.nome ?? null;
}

export const MSG_SERVICO_SEM_PAPEL = 'Na escala dos oficiais, escolha o papel de cada serviço: o do saldo ou lançado antes.';
export const MSG_DOIS_SERVICOS_DO_SALDO = 'Na escala dos oficiais, só um serviço é o do saldo.';

/**
 * 6.313.1: o papel de cada serviço na escala de rodada de cotas: todos precisam de um (do saldo ou lançado antes) e só um é o do saldo. Devolve a frase da recusa, ou nulo se a lista está certa. A falta do serviço do
 * saldo não é recusada aqui: só ao abrir o mês.
 */
export function recusaDosPapeis(servicoIds: string[], papeis: Record<string, PapelNaRodada> | undefined): string | null {
  if (servicoIds.some((s) => !papeis?.[s])) return MSG_SERVICO_SEM_PAPEL;
  if (servicoIds.filter((s) => papeis![s] === 'saldo').length > 1) return MSG_DOIS_SERVICOS_DO_SALDO;
  return null;
}

/** Substitui os serviços da escala, regravando a ordem de 1 em diante. `papeis` só vale na escala de rodada de cotas; nas outras, a coluna fica nula. */
export async function gravarServicosDaEscala(tx: Consulta, escalaId: string, servicoIds: string[], papeis?: Record<string, PapelNaRodada>): Promise<void> {
  await tx.query('delete from escala_servico where escala_id = $1', [escalaId]);
  for (const [i, s] of servicoIds.entries()) {
    await tx.query('insert into escala_servico (escala_id, servico_id, ordem, papel) values ($1, $2, $3, $4)', [escalaId, s, i + 1, papeis?.[s] ?? null]);
  }
}

/** Nome do primeiro serviço que sairia da escala e já tem militares escalados nela; null se nenhum. */
export async function servicoComAlocacaoQueSai(c: Consulta, escalaId: string, ficam: string[]): Promise<string | null> {
  const { rows } = await c.query<{ nome: string }>(
    `select s.nome from escala_servico es join servico s on s.id = es.servico_id
      where es.escala_id = $1 and not (es.servico_id = any($2))
        and exists (select 1 from alocacao a where a.escala_id = es.escala_id and a.servico_id = es.servico_id)
      order by es.ordem limit 1`,
    [escalaId, ficam],
  );
  return rows[0]?.nome ?? null;
}
export const mensagemServicoComAlocacao = (nome: string) => `O serviço ${nome} já tem militares escalados nesta escala.`;

/** Cria ou substitui a versão de vínculos da vigência (aaaa-mm). */
export async function gravarVinculos(tx: Consulta, escalaId: string, vigencia: string, itens: VinculosDaEscala['itens']): Promise<void> {
  const id = (
    await tx.query<{ id: string }>(
      `insert into escala_vinculo_versao (escala_id, vigencia_desde) values ($1, $2)
       on conflict (escala_id, vigencia_desde) do update set vigencia_desde = excluded.vigencia_desde returning id`,
      [escalaId, mesParaData(vigencia)],
    )
  ).rows[0]!.id;
  await tx.query('delete from escala_modelo_guarnicao where versao_id = $1', [id]);
  for (const it of itens) {
    await tx.query('insert into escala_modelo_guarnicao (versao_id, modelo_id, inicio, fim) values ($1, $2, $3, $4)', [id, it.modeloId, it.inicio, it.fim]);
  }
}

/**
 * As escalas que a unidade vê (no mês, quando dado: é ele que diz que adaptação vale), por nome: as dela e as que descem, com os serviços e as marcas da adaptação. 6.322: a escala herdada que a
 * unidade (ou uma de cima) desligou no mês sai da lista; com `comDesligadas` ela volta (para o "Mostrar desativadas"), e todas as linhas com desligamento em vigor ou por começar levam o campo `desligada`.
 */
export async function listaDeEscalas(c: Consulta, u: string, mes?: string, opcoes: { comDesligadas?: boolean } = {}): Promise<LinhaEscala[]> {
  const todos = await candidatos(c, 'escala', u, mes);
  const encobertos = encobrir(todos);
  const desligadas = opcoes.comDesligadas ? todos.filter((t) => t.desligada && t.herdadoDe !== null && !encobertos.some((v) => v.id === t.id)).map((t) => ({ ...t, guardadoPor: null })) : [];
  const vistos = [...encobertos, ...desligadas];
  const guardados = new Map(vistos.map((v) => [v.id, v.guardadoPor]));
  const valem = new Map(vistos.map((v) => [v.id, v.apto]));
  const escalas = (
    await c.query<LinhaDaAdaptacao & { id: string; nome: string; ativa: boolean; montaBlocosVoluntariado: boolean; distribuicao: LinhaEscala['distribuicao']; herdadoDe: string | null }>(
      // 6.98.5: as escalas da unidade e as que descem; a rodada dos oficiais é só da dona e não desce
      `select x.id, x.nome, x.ativa, ${marcaDosBlocosSql('x.id', '$2')} as "montaBlocosVoluntariado", x.distribuicao, case when x.unidade_id = $2 then null else un.sigla end as "herdadoDe", ${COLUNAS_DA_ADAPTACAO('escala').colunas}
         from escala x join unidade un on un.id = x.unidade_id where x.id = any($1::uuid[]) and (x.unidade_id = $2 or x.distribuicao = 'pre_escala')`,
      [vistos.map((v) => v.id), u],
    )
  ).rows;
  const servicos = (
    await c.query<{ escala_id: string; nome: string; rodizio: boolean }>(
      // 6.307.1: o serviço do rodízio (o Pronto) é o do papel na unidade que lê a lista, e não o de nome "Pronto"
      `select es.escala_id, s.nome, ${ehDoPapelSql('rodizio', 's.id', '$2')} as rodizio from escala_servico es join servico s on s.id = es.servico_id
        where es.escala_id = any($1) order by es.ordem`,
      [escalas.map((e) => e.id), u],
    )
  ).rows;
  // 6.236: na escala que desce, quem decide a marca dos blocos (a sigla); nulo quando é da unidade (a dona ou a marca própria que vale)
  const quem = await quemMarcou(c, escalas.filter((e) => e.herdadoDe !== null).map((e) => e.id), u);
  const desligamentos = await desligamentosDaUnidade(c, u, escalas.filter((e) => e.herdadoDe !== null).map((e) => e.id), mes);
  const linhas: LinhaEscala[] = escalas
    .map(({ origemId, origemNome, origemDe, adaptacaoDesde, adaptacaoAte, mudouEmCima, guardadaDesde, ...e }) => ({ ...e, ...(desligamentos.has(e.id) ? { desligada: desligamentos.get(e.id)! } : {}), ...(e.herdadoDe === null ? {} : { blocosDe: quem.get(e.id)?.unidadeId === u ? null : (quem.get(e.id)?.sigla ?? e.herdadoDe) }), servicos: servicos.filter((s) => s.escala_id === e.id).map((s) => s.nome), comRodizio: servicos.some((s) => s.escala_id === e.id && s.rodizio), ...marcasDaAdaptacao({ origemId, origemNome, origemDe, adaptacaoDesde, adaptacaoAte, mudouEmCima, guardadaDesde }, guardados.get(e.id), { mes, vale: valem.get(e.id) }) }))
    .sort(porNome);
  return linhas;
}

/**
 * 6.322: o desligamento de cada escala herdada para a unidade `u` (a que ela mesma fez ou a de uma acima), o que vale no mês da lista (`mes`; o padrão é o de hoje) ou, sem ele, o que ainda vai começar.
 * `por` é a sigla de quem desligou quando é uma unidade de cima, e nulo quando foi `u`; com mais de um, vale o da unidade mais alta (é ele que `u` não desfaz). `ate` é o mês em que a escala volta
 * a valer, quando o religar foi marcado para depois (nulo no desligamento aberto).
 */
async function desligamentosDaUnidade(c: Consulta, u: string, escalaIds: string[], mes?: string): Promise<Map<string, DesligamentoDaEscala>> {
  if (!escalaIds.length) return new Map();
  const { rows } = await c.query<{ escala_id: string; desde: string; por: string | null; ate: string | null }>(
    `select distinct on (d.escala_id) d.escala_id, to_char(d.desde, 'YYYY-MM') as desde, case when du.id = alvo.id then null else du.sigla end as por, to_char(d.ate, 'YYYY-MM') as ate
       from escala_desligada d join unidade du on du.id = d.unidade_id join unidade alvo on alvo.id = $2
      where d.escala_id = any($1::uuid[]) and du.caminho @> alvo.caminho and (d.ate is null or d.ate > $3::date)
      order by d.escala_id, (d.desde <= $3::date) desc, nlevel(du.caminho), d.desde`,
    [escalaIds, u, mesParaData(mes ?? hojeRecife().slice(0, 7))],
  );
  return new Map(rows.map((r) => [r.escala_id, { desde: r.desde, por: r.por, ate: r.ate }]));
}

export function rotasEscalas(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/unidades/:u/escalas', '/unidades/:u/escalas/*', '/escalas/*']) r.use(caminho, sessao);

  async function daEscala(c: Ctx, id: string): Promise<{ resposta: Response } | { unidadeId: string }> {
    const unidadeId = await unidadeDoRegistro(dep.banco, 'escala', id);
    if (!unidadeId) return { resposta: c.json({ erro: 'Escala não encontrada.' }, 404) };
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    return negado ? { resposta: negado } : { unidadeId };
  }

  r.get('/unidades/:u/escalas', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirLeituraDaEscala(c, u);
    if (negado) return negado;
    // 6.98.6: a lista pode ser pedida por mês (a Escala do mês pede o da tela): é ele que diz que adaptação vale
    const mes = c.req.query('mes');
    if (mes !== undefined && !Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    // 6.322: `?comDesligadas=1` traz de volta a escala herdada que a unidade desligou (o "Mostrar desativadas" da tela Escalas)
    return c.json(await listaDeEscalas(dep.banco, u, mes, { comDesligadas: c.req.query('comDesligadas') === '1' }));
  });

  r.post('/unidades/:u/escalas', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, u, 'escalas');
    if (travado) return travado;
    const corpo = await lerCorpo(c, NovaEscala);
    if (!corpo.ok) return corpo.resposta;
    const nome = corpo.dados.nome;
    const igual = await escalaComNome(dep.banco, u, nome);
    if (igual) return c.json({ erro: `Já existe a escala "${igual}".` }, 409);
    const naLinha = await nomeNaLinha(dep.banco, 'escala', u, nome);
    if (naLinha) return recusaDoNomeNaLinha(c, naLinha);
    try {
      const e = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        const id = (
          await tx.query<{ id: string }>(
            `insert into escala (unidade_id, nome, titulo, militares_doc, dias_doc) values ($1, $2, $3, 'escalados', 'todos') returning id`,
            [u, nome, tituloPadraoEscala(nome)],
          )
        ).rows[0]!.id;
        await travarSeOTemaEstiver(tx, 'escalas', u, id);
        return carregarEscala(tx, id);
      });
      return c.json(e, 201);
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  r.get('/escalas/:id', async (c) => {
    const id = c.req.param('id');
    const donaId = await unidadeDoRegistro(dep.banco, 'escala', id);
    if (!donaId) return c.json({ erro: 'Escala não encontrada.' }, 404);
    // 6.98.5: a ficha herdada abre só para leitura: o acesso é conferido na unidade de quem lê (`?unidade=`, a dona ou uma abaixo dela)
    const leitor = await unidadeQueLe(c, dep.banco, donaId);
    if (leitor instanceof Response) return leitor;
    const negado = await exigirPapel(c, leitor.unidadeId, CADASTRO);
    if (negado) return negado;
    return c.json({ ...(await carregarEscala(dep.banco, id)), herdadoDe: leitor.herdadoDe, ...(await adaptacaoNaFicha(c, dep.banco, 'escala', id, donaId, leitor.unidadeId)) });
  });

  r.patch('/escalas/:id', async (c) => {
    const id = c.req.param('id');
    const acesso = await daEscala(c, id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'escalas');
    if (travado) return travado;
    const corpo = await lerCorpo(c, EdicaoEscala);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const igual = await escalaComNome(dep.banco, acesso.unidadeId, d.nome, id);
    if (igual) return c.json({ erro: `Já existe a escala "${igual}".` }, 409);
    const naLinha = await nomeNaLinhaAoRenomear(dep.banco, 'escala', id, acesso.unidadeId, d.nome);
    if (naLinha) return recusaDoNomeNaLinha(c, naLinha);
    // 6.161.1: quem assina é qualquer militar da lista (o oficial pode ser de uma unidade de cima)
    if (d.assinanteId && !(await dep.banco.query('select 1 from militar where id = $1', [d.assinanteId])).rows.length) {
      return c.json({ erro: 'Escolha um militar da lista.', campos: { assinanteId: 'Escolha um militar da lista.' } }, 400);
    }
    // o jeito de distribuir só muda enquanto a escala está vazia: com militares escalados (ou um mês dos oficiais gravado), trocar mudaria o que as telas fazem com eles
    if (d.distribuicao) {
      const atual = (await dep.banco.query<{ distribuicao: string; em_uso: boolean }>(
        'select distribuicao, (exists (select 1 from alocacao where escala_id = $1) or exists (select 1 from oficiais_mes where escala_id = $1)) as em_uso from escala where id = $1', [id])).rows[0]!;
      if (atual.distribuicao !== d.distribuicao && atual.em_uso) return c.json({ erro: 'Esta escala já tem militares escalados ou um mês dos oficiais: o jeito de distribuir não muda.', campos: { distribuicao: 'O jeito de distribuir não muda com militares escalados.' } }, 409);
      // 6.313.2: o oficial de outra unidade só vale na escala de rodada de cotas; mudar o jeito de distribuir o deixaria sem uso, escondido: tira-se antes
      if (atual.distribuicao !== d.distribuicao && (await dep.banco.query('select 1 from oficiais_externo where escala_id = $1 limit 1', [id])).rows.length) {
        return c.json({ erro: 'Esta escala tem oficiais de outras unidades: tire-os antes de mudar o jeito de distribuir.', campos: { distribuicao: 'Tire os oficiais de outras unidades antes de mudar o jeito de distribuir.' } }, 409);
      }
    }
    try {
      const e = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        // 6.161.1: quem assina. Ausente no corpo não muda nada; `null` tira (por isso não é um `coalesce`, que não deixaria tirar). A função só com espaços vira null.
        const funcao = d.assinanteFuncao === undefined ? null : d.assinanteFuncao?.trim() || null;
        await tx.query(
          `update escala set nome = $2, titulo = $3, militares_doc = $4, dias_doc = $5, distribuicao = coalesce($6, distribuicao), resumo_por_militar = coalesce($7, resumo_por_militar),
                  assinante_id = case when $8::boolean then $9::uuid else assinante_id end, assinante_funcao = case when $10::boolean then $11::text else assinante_funcao end,
                  servico_no_pdf = coalesce($12, servico_no_pdf) where id = $1`,
          [id, d.nome, d.titulo, d.militaresDoc, d.diasDoc, d.distribuicao ?? null, d.resumoPorMilitar ?? null, d.assinanteId !== undefined, d.assinanteId ?? null, d.assinanteFuncao !== undefined, funcao, d.servicoNoPdf ?? null],
        );
        // 6.313.1: o papel do serviço só existe na escala de rodada de cotas: ao sair dela, a coluna volta a ficar nula
        if (d.distribuicao && d.distribuicao !== 'rodada_de_cotas') await tx.query('update escala_servico set papel = null where escala_id = $1', [id]);
        await registrarMudanca(tx, 'escala', id, 'os dados', c.get('usuarioId'));
        return carregarEscala(tx, id);
      });
      return c.json(e);
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  r.post('/escalas/:id/situacao', async (c) => {
    const id = c.req.param('id');
    const acesso = await daEscala(c, id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'escalas');
    if (travado) return travado;
    const corpo = await lerCorpo(c, SituacaoEscala);
    if (!corpo.ok) return corpo.resposta;
    const e = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      await tx.query('update escala set ativa = $2 where id = $1', [id, corpo.dados.ativa]);
      await registrarMudanca(tx, 'escala', id, 'a situação', c.get('usuarioId'));
      return carregarEscala(tx, id);
    });
    return c.json(e);
  });

  // 6.236: a marca "Entra nos blocos" da unidade, numa escala dela ou herdada. Quem grava: o gestor da unidade e o administrador, sem a trava "Voluntariado" de cima. A dona grava a coluna; a de baixo
  // grava a marca dela (voltar ao valor que vem de cima apaga a linha, e a unidade volta a seguir a de cima). Responde com a linha da escala como a unidade a vê.
  r.patch('/unidades/:u/escalas/:id/blocos-do-voluntariado', async (c) => {
    const u = c.req.param('u');
    const id = c.req.param('id');
    const negado = await exigirPapel(c, u, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, u, 'voluntariado');
    if (travado) return travado;
    const dona = await unidadeDoRegistro(dep.banco, 'escala', id);
    if (!dona || (dona !== u && !(await listaDeEscalas(dep.banco, u)).some((e) => e.id === id))) return c.json({ erro: 'Escala não encontrada.' }, 404);
    const corpo = await lerCorpo(c, MarcaDeBlocos);
    if (!corpo.ok) return corpo.resposta;
    const linha = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      if (dona === u) await tx.query('update escala set monta_blocos_voluntariado = $2 where id = $1', [id, corpo.dados.montaBlocos]);
      else if (corpo.dados.montaBlocos === (await marcaQueVem(tx, id, u)).monta) await tx.query('delete from marca_de_blocos where escala_id = $1 and unidade_id = $2', [id, u]);
      else {
        await tx.query(
          `insert into marca_de_blocos (escala_id, unidade_id, monta, definida_por) values ($1, $2, $3, $4)
           on conflict (escala_id, unidade_id) do update set monta = excluded.monta, definida_por = excluded.definida_por, definida_em = now()`,
          [id, u, corpo.dados.montaBlocos, c.get('usuarioId')],
        );
      }
      return (await listaDeEscalas(tx, u)).find((e) => e.id === id)!;
    });
    return c.json(linha);
  });

  /**
   * 6.322: desligar e religar a escala herdada, só para a unidade (e as de baixo), a partir de um mês que não passou, como a equipe (`mudarLigamento` em equipes.ts). Quem grava: o gestor da unidade e o
   * administrador. Sem `exigirSemTrava`: a trava do assunto Escalas, vinda de cima, só impede criar; desligar só esconde na unidade o que ela não usa. `aPartirDe` é o mês; o desligamento vale desde o dia 1
   * dele. Religar tira o desligamento desta unidade de `aPartirDe` em diante: fecha no dia 1 dele o que começou antes e apaga o que começa nele ou depois. O que uma unidade de cima desligou, esta não religa.
   */
  async function mudarLigamento(c: Ctx, ligar: boolean) {
    const u = c.req.param('u')!;
    const negado = await exigirPapel(c, u, GESTAO);
    if (negado) return negado;
    const corpo = await lerCorpo(c, MudancaDeLigamentoDaEquipe);
    if (!corpo.ok) return corpo.resposta;
    const atual = hojeRecife().slice(0, 7);
    const id = c.req.param('id')!;
    const vista = async (consulta: Consulta) => (await listaDeEscalas(consulta, u, atual, { comDesligadas: true })).find((e) => e.id === id);
    const e = await vista(dep.banco);
    if (!e) return c.json({ erro: 'Escala não encontrada.' }, 404);
    if (e.herdadoDe === null || e.herdadoDe === undefined) return c.json({ erro: 'Esta escala é desta unidade: desative-a em vez de desligar.' }, 400);
    if (corpo.dados.aPartirDe < atual) return c.json({ erro: `Só dá para mudar a partir de ${mesPorExtenso(atual)}.` }, 409);
    const dia1 = mesParaData(corpo.dados.aPartirDe);
    try {
      const resposta = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        const abertas = (await tx.query<{ id: string; desde: string }>("select id, to_char(desde, 'YYYY-MM-DD') as desde from escala_desligada where escala_id = $1 and unidade_id = $2 and (ate is null or ate > $3::date)", [id, u, dia1])).rows;
        if (ligar) {
          if (!abertas.length) return 'Esta escala não está desligada nesta unidade.';
          for (const a of abertas) {
            if (dia1 <= a.desde) await tx.query('delete from escala_desligada where id = $1', [a.id]);
            else await tx.query('update escala_desligada set ate = $2 where id = $1', [a.id, dia1]);
          }
        } else {
          if (abertas.length) return 'Esta escala já está desligada nesta unidade.';
          await tx.query('insert into escala_desligada (escala_id, unidade_id, desde, desligada_por) values ($1, $2, $3, $4)', [id, u, dia1, c.get('usuarioId')]);
        }
        return (await vista(tx))!;
      });
      return typeof resposta === 'string' ? c.json({ erro: resposta }, 409) : c.json(resposta);
    } catch (falha) {
      // duas pessoas desligando ao mesmo tempo: o índice único do desligamento aberto barra a segunda (23505), e isso é "já está desligada", e não um erro do servidor
      return respostaDoErroDoBanco(c, falha, ligar ? {} : { '23505': 'Esta escala já está desligada nesta unidade.' });
    }
  }
  r.post('/unidades/:u/escalas/:id/desligar', (c) => mudarLigamento(c, false));
  r.post('/unidades/:u/escalas/:id/religar', (c) => mudarLigamento(c, true));

  // só o gestor e o administrador decidem quais escalas montam os blocos do dia no voluntariado (a rota da dona, sem a unidade: vale a coluna)
  r.patch('/escalas/:id/blocos-do-voluntariado', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'escala', id);
    if (!unidadeId) return c.json({ erro: 'Escala não encontrada.' }, 404);
    const negado = await exigirPapel(c, unidadeId, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, unidadeId, 'voluntariado');
    if (travado) return travado;
    const corpo = await lerCorpo(c, MarcaDeBlocos);
    if (!corpo.ok) return corpo.resposta;
    const e = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      await tx.query('update escala set monta_blocos_voluntariado = $2 where id = $1', [id, corpo.dados.montaBlocos]);
      return carregarEscala(tx, id);
    });
    return c.json(e);
  });

  r.put('/escalas/:id/servicos', async (c) => {
    const id = c.req.param('id');
    const acesso = await daEscala(c, id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'escalas');
    if (travado) return travado;
    const corpo = await lerCorpo(c, ServicosDaEscala);
    if (!corpo.ok) return corpo.resposta;
    const ids = corpo.dados.servicoIds;
    // 6.98.5: a escala aceita os serviços da unidade e os de cima (na árvore, sem o encobrimento: o id já gravado continua valendo)
    if ((await naArvore(dep.banco, 'servico', acesso.unidadeId, ids)).size !== new Set(ids).size) {
      return c.json({ erro: 'Confira os campos destacados.', campos: { servicoIds: 'Use só serviços desta seção ou das unidades acima dela.' } }, 400);
    }
    // 6.313.1: na escala dos oficiais cada serviço leva o papel dele; nas outras o campo é ignorado
    const daRodada = (await dep.banco.query<{ distribuicao: string }>('select distribuicao from escala where id = $1', [id])).rows[0]!.distribuicao === 'rodada_de_cotas';
    const papeis = daRodada ? corpo.dados.papeis : undefined;
    if (daRodada) {
      const recusa = recusaDosPapeis(ids, papeis);
      if (recusa) return c.json({ erro: recusa }, 400);
    }
    const sai = await servicoComAlocacaoQueSai(dep.banco, id, ids);
    if (sai) return c.json({ erro: mensagemServicoComAlocacao(sai) }, 409);
    const e = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      await gravarServicosDaEscala(tx, id, ids, papeis);
      await registrarMudanca(tx, 'escala', id, 'os serviços', c.get('usuarioId'));
      return carregarEscala(tx, id);
    });
    return c.json(e);
  });

  r.put('/escalas/:id/vinculos/:mes', async (c) => {
    const id = c.req.param('id');
    const acesso = await daEscala(c, id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'escalas');
    if (travado) return travado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const corpo = await lerCorpo(c, VinculosDaEscala);
    if (!corpo.ok) return corpo.resposta;
    const passado = mesPassado(c, mes);
    if (passado) return passado;
    const itens = corpo.dados.itens;
    const { faixas } = await faixasDaEscala(dep.banco, (await servicosDaEscala(dep.banco, id)).map((s) => s.id));
    const existentes = new Set(faixas.map((f) => `${f.inicio}|${f.fim}`));
    const daArvore = await naArvore(dep.banco, 'modelo_guarnicao', acesso.unidadeId, itens.map((i) => i.modeloId));
    const campos: Record<string, string> = {};
    itens.forEach((it, i) => {
      if (!daArvore.has(it.modeloId)) campos[`itens.${i}.modeloId`] = 'Use só guarnições desta seção ou das unidades acima dela.';
      else if (!existentes.has(`${it.inicio}|${it.fim}`)) campos[`itens.${i}.inicio`] = `A faixa ${textoFaixa(it.inicio, it.fim)} não existe nos serviços desta escala.`;
    });
    if (Object.keys(campos).length) return c.json({ erro: 'Confira os campos destacados.', campos }, 400);
    const e = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      await gravarVinculos(tx, id, mes, itens);
      await registrarMudanca(tx, 'escala', id, `os vínculos de ${mesPorExtenso(mes)}`, c.get('usuarioId'));
      return carregarEscala(tx, id);
    });
    return c.json(e);
  });

  return r;
}

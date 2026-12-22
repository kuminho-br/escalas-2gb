// Cotas das operações: por mês e por serviço (PJES ou diária), com prioridade e, opcionalmente, os dias (meta e máximo; 6.72).
// A chave é (mês, unidade, serviço): o índice único do banco a impõe, e a API confere antes para dar a frase.
import { naArvore } from './heranca.ts';
import { CopiaDeCotas, Data, diaSemCota, DiasDaCota, EdicaoCota, mesParaData, mesPorExtenso, NovaCota, Mes, PedidoDeExportacaoDasCotas, type Cota, type CotasDaUnidadeAbaixo, type EscaladosNoDia, type ResultadoDaCopiaDeCotas } from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, unidadeDoRegistro, type AmbienteApi } from '../acesso.ts';
import { exigirLeituraDaEscala } from '../visao/leitura.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { chaveDaCotaSql, equivalentesSql } from './chave-da-cota.ts';
import { contaDoServico, diasDasCotas, escaladosDosServicos, lerContaDasCotas } from './cota-do-servico.ts';
import { rotulosDoBanco } from '../importacao/caminho-da-unidade.ts';
import { escaladosNoDiaDaCota, fraseDoDiaSemCotaComEscalados } from './escalados-da-cota.ts';
import { exportarCotas } from './exportar-cotas.ts';
import { ordemDaArvore } from '../arvore.ts';
import { exigirSemTrava } from '../travas/travas.ts';

type Ctx = Context<AmbienteApi>;
const MSG_SERVICO = 'Use um serviço cadastrado nesta seção.';

type LinhaCota = Omit<Cota, 'id' | 'distribuidas' | 'dias' | 'sobra' | 'disponivel' | 'usadaPeloSeguinte'> & { id: string };

/**
 * Cotas do mês da unidade, por prioridade, com os dias, as alocações já feitas no serviço (as do mês, em escalas da unidade) e a sobra do mês anterior (6.178, RN-143): `disponivel` é a quantidade
 * recebida mais a sobra; `usadaPeloSeguinte` (6.200) é quanto da sobra própria o mês seguinte já usou. O serviço com sobra e sem cota no mês ganha uma linha só da sobra (`id` nulo, `quantidade` 0, a prioridade da cota do mês anterior).
 */
export async function cotasDoMes(c: Consulta, unidadeId: string, mes: string): Promise<Cota[]> {
  // `valeId` (6.98.6): o serviço que vale para a unidade no mês; as distribuídas se contam nele
  const { rows } = await c.query<LinhaCota & { valeId: string; equivalentes: string[] }>(
    `select c.id, to_char(c.mes, 'YYYY-MM') as mes, c.servico_id as "servicoId", c.quantidade, c.prioridade, c.acumula,
            s.nome as servico, s.cor, ${chaveDaCotaSql('c.servico_id', 'c.unidade_id', 'c.mes')} as "valeId", ${equivalentesSql('c.servico_id', 'c.unidade_id')} as equivalentes
       from cota c join servico s on s.id = c.servico_id
      where c.unidade_id = $1 and c.mes = $2::date
      order by c.prioridade, s.nome`,
    [unidadeId, mesParaData(mes)],
  );
  const conta = await lerContaDasCotas(c, unidadeId);
  const sobras = conta.sobras(mes);
  const comCota = new Set(rows.map((r) => r.valeId));
  const soSobra = [...sobras].filter(([valeId]) => !comCota.has(valeId));
  if (!rows.length && !soSobra.length) return [];
  const escalados = await escaladosDosServicos(c, unidadeId, [...comCota, ...soSobra.map(([valeId]) => valeId)], mes);
  const dias = await diasDasCotas(c, rows.map((r) => r.id));
  const cotas: Cota[] = [];
  // 6.211: os serviços que contam como o da cota (o JES de cima e o da escala) vêm na consulta; as linhas só da sobra, que quase nunca existem, perguntam todas de uma vez
  const equivalentesDaSobra = new Map<string, string[]>();
  if (soSobra.length) {
    const { rows: linhas } = await c.query<{ id: string; equivalentes: string[] }>(`select p.id, ${equivalentesSql('p.id', '$1::uuid')} as equivalentes from unnest($2::uuid[]) as p(id)`, [unidadeId, soSobra.map(([valeId]) => valeId)]);
    for (const l of linhas) equivalentesDaSobra.set(l.id, l.equivalentes);
  }
  // duas cotas do mês na mesma chave (dado de antes da regra nova) dividem uma contagem só: o que foi escalado, a sobra e o "usado pelo seguinte" saem na primeira (a de maior prioridade)
  const vistas = new Set<string>();
  for (const { valeId, equivalentes, ...r } of rows) {
    const primeira = !vistas.has(valeId);
    vistas.add(valeId);
    const sobra = primeira ? sobras.get(valeId) : undefined;
    const distribuidas = primeira ? (escalados.get(valeId)?.total ?? 0) : 0;
    cotas.push({ ...r, distribuidas, usadaPeloSeguinte: primeira ? conta.doSeguinte(valeId, mes, r.servicoId).usada : 0, dias: dias.get(r.id) ?? [], sobra: sobra ? { quantidade: sobra.quantidade, mes: sobra.mes } : null, disponivel: r.quantidade + (sobra?.quantidade ?? 0), equivalentes });
  }
  for (const [valeId, s] of soSobra) {
    cotas.push({
      id: null, mes, servicoId: valeId, quantidade: 0, prioridade: s.prioridade, acumula: false, servico: s.servico, cor: s.cor,
      distribuidas: escalados.get(valeId)?.total ?? 0, usadaPeloSeguinte: 0, dias: [], sobra: { quantidade: s.quantidade, mes: s.mes }, disponivel: s.quantidade, equivalentes: equivalentesDaSobra.get(valeId) ?? [valeId],
    });
  }
  return soSobra.length ? cotas.sort((a, b) => a.prioridade - b.prioridade || a.servico.localeCompare(b.servico, 'pt-BR')) : cotas;
}

/**
 * As cotas do mês de cada unidade abaixo desta (6.202), só para ver: as em vigor no mês que têm cota (ou sobra) nele, na ordem da árvore. A sigla é o rótulo das exportações, que cresce para cima quando
 * duas unidades têm o mesmo nome.
 */
export async function cotasDasUnidadesAbaixo(c: Consulta, unidadeId: string, mes: string): Promise<CotasDaUnidadeAbaixo[]> {
  const { rows } = await c.query<{ id: string; trilha: string[] }>(
    `select d.id, array(select a.sigla::text from unidade a where d.caminho <@ a.caminho order by nlevel(a.caminho)) as trilha
       from unidade d join unidade alvo on alvo.id = $1
      where d.caminho <@ alvo.caminho and d.id <> alvo.id and d.desde <= $2::date and (d.ate is null or d.ate >= $2::date)
        and exists (select 1 from cota x where x.unidade_id = d.id and x.mes in ($2::date, ($2::date - interval '1 month')::date))`,
    [unidadeId, mesParaData(mes)],
  );
  if (!rows.length) return [];
  rows.sort((a, b) => ordemDaArvore(a.trilha, b.trilha));
  // as extintas depois do mês também se rotulam
  const rotulos = await rotulosDoBanco(c, hojeRecife(), rows.map((r) => r.id));
  const lista: CotasDaUnidadeAbaixo[] = [];
  for (const { id } of rows) {
    const cotas = await cotasDoMes(c, id, mes);
    if (cotas.length) lista.push({ unidadeId: id, sigla: rotulos.get(id) ?? '', cotas });
  }
  return lista;
}

async function cotaPorId(c: Consulta, unidadeId: string, id: string): Promise<Cota> {
  const mes = (await c.query<{ mes: string }>("select to_char(mes, 'YYYY-MM') as mes from cota where id = $1", [id])).rows[0]!.mes;
  return (await cotasDoMes(c, unidadeId, mes)).find((x) => x.id === id)!;
}

/** A sobra do mês anterior que a cota recebe (6.259, RN-143): as metas dos dias cabem na quantidade mais ela. `servicoId` é o serviço novo, quando a edição o troca. */
async function sobraDaCota(c: Consulta, unidadeId: string, id: string, servicoId?: string): Promise<number> {
  const cota = (await c.query<{ mes: string; servico_id: string }>("select to_char(mes, 'YYYY-MM') as mes, servico_id from cota where id = $1", [id])).rows[0]!;
  return (await contaDoServico(c, unidadeId, servicoId ?? cota.servico_id, cota.mes)).sobra;
}

/** 400 por campo se o serviço não é desta unidade; null se está certo. */
async function servicoForaDaUnidade(c: Consulta, unidadeId: string, servicoId: string): Promise<Record<string, string> | null> {
  // 6.98.5: a cota não desce, mas a unidade pode lançá-la num serviço herdado (o da unidade ou de uma acima)
  return (await naArvore(c, 'servico', unidadeId, [servicoId])).size ? null : { servicoId: MSG_SERVICO };
}

/** O nome do serviço se ele está desativado (não se aceita cota nova nele); null se está ativo. */
async function servicoDesativado(c: Consulta, servicoId: string): Promise<string | null> {
  const { rows } = await c.query<{ nome: string }>('select nome from servico where id = $1 and not ativo', [servicoId]);
  return rows[0]?.nome ?? null;
}

const msgServicoDesativado = (nome: string) => ({ servicoId: `O serviço ${nome} está desativado. Reative-o na tela de Turnos ou escolha outro.` });

/**
 * A cota do mês que dá no mesmo serviço em vigor (fora a `exceto`), se houver (6.178.1, RN-35): o serviço de cima e a adaptação dele pela seção, a partir do mês em que ela vale, são um serviço só e têm
 * uma cota só. A do próprio serviço vem antes, para a frase dizer "a mesma cota" quando é ela.
 */
type CotaIgual = { servico: string; servicoId: string; dona: string };
async function cotaIgual(c: Consulta, unidadeId: string, mes: string, servicoId: string, exceto?: string): Promise<CotaIgual | null> {
  const { rows } = await c.query<{ id: string; servico: string; servicoId: string; dona: string }>(
    `select c.id, s.nome as servico, c.servico_id as "servicoId", d.sigla as dona from cota c join servico s on s.id = c.servico_id join unidade d on d.id = s.unidade_id
      where c.unidade_id = $1 and c.mes = $2::date and ${chaveDaCotaSql('c.servico_id', 'c.unidade_id', 'c.mes')} = ${chaveDaCotaSql('$3', '$1', '$2::date')}
      order by (c.servico_id = $3) desc`,
    [unidadeId, mesParaData(mes), servicoId],
  );
  return rows.find((x) => x.id !== exceto) ?? null;
}

/**
 * A frase do 409 de cota repetida: a de sempre para o mesmo serviço; para o outro serviço que vale pelo mesmo (o JES de cima e o próprio, ou a adaptação), diz o serviço e a unidade dona de cada lado
 * (6.218): "Já existe uma cota de JES (DInter/1) em janeiro de 2027, que vale para o mesmo serviço que JES (2ª SB). Aumente a quantidade dela."
 */
async function fraseDaCotaRepetida(c: Consulta, igual: CotaIgual, servicoId: string, mes: string): Promise<string> {
  if (igual.servicoId === servicoId) return `Já existe uma cota de ${igual.servico} em ${mesPorExtenso(mes)}.`;
  const nova = (await c.query<{ nome: string; dona: string }>('select s.nome, d.sigla as dona from servico s join unidade d on d.id = s.unidade_id where s.id = $1', [servicoId])).rows[0];
  const dela = nova ? `${nova.nome} (${nova.dona})` : 'este serviço';
  return `Já existe uma cota de ${igual.servico} (${igual.dona}) em ${mesPorExtenso(mes)}, que vale para o mesmo serviço que ${dela}. Aumente a quantidade dela.`;
}

const MSG_COTA_REPETIDA = { '23505': 'Já existe uma cota deste serviço neste mês.' };
const MSG_SOMA_DAS_METAS = 'A soma das metas dos dias passa da cota do mês (com a sobra).';
const MSG_DIA_FORA_DO_MES = 'O dia precisa ser do mês da cota.';
const MSG_MAXIMO_MENOR = 'O máximo não pode ser menor que a meta.';
const MSG_DIA_REPETIDO = 'Cada dia só pode aparecer uma vez na lista.';
const MSG_META_COM_QUANTIDADE_ZERO = 'A cota não aceita metas: a quantidade é 0 e não veio sobra do mês anterior.';

export function rotasCotas(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/unidades/:u/cotas', '/unidades/:u/cotas/*', '/cotas/*']) r.use(caminho, sessao);

  /** Papel de cadastro na unidade da cota; 404 se ela não existe. */
  async function daCota(c: Ctx, id: string): Promise<{ resposta: Response } | { unidadeId: string }> {
    const unidadeId = await unidadeDoRegistro(dep.banco, 'cota', id);
    if (!unidadeId) return { resposta: c.json({ erro: 'Cota não encontrada.' }, 404) };
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    return negado ? { resposta: negado } : { unidadeId };
  }

  r.get('/unidades/:u/cotas', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirLeituraDaEscala(c, u);
    if (negado) return negado;
    const mes = c.req.query('mes') ?? hojeRecife().slice(0, 7);
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    return c.json(await cotasDoMes(dep.banco, u, mes));
  });

  // 6.202: as das unidades de baixo pedem o nível na de cima; a visão de consulta se dá unidade a unidade, e não as abre por aqui
  r.get('/unidades/:u/cotas/abaixo', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    const mes = c.req.query('mes') ?? hojeRecife().slice(0, 7);
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    return c.json(await cotasDasUnidadesAbaixo(dep.banco, u, mes));
  });

  // 6.179: a planilha (.xlsx) dos serviços prestados nas cotas do mês, para quem vê a tela Cotas; sem cache
  r.post('/unidades/:u/cotas/exportar', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirLeituraDaEscala(c, u);
    if (negado) return negado;
    const corpo = await lerCorpo(c, PedidoDeExportacaoDasCotas);
    if (!corpo.ok) return corpo.resposta;
    // levar as de baixo na planilha pede o mesmo que vê-las
    if (corpo.dados.abaixo?.length) {
      const semNivel = await exigirPapel(c, u, CADASTRO);
      if (semNivel) return semNivel;
    }
    const resposta = await exportarCotas(dep.banco, c.get('usuarioId'), u, corpo.dados, hojeRecife());
    if (!resposta.ok) return c.json({ erro: resposta.erro }, resposta.status);
    return new Response(resposta.arquivo, {
      headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="cotas-${corpo.dados.mes}.xlsx"`, 'Cache-Control': 'no-store' },
    });
  });

  r.post('/unidades/:u/cotas', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, u, 'cotas');
    if (travado) return travado;
    const corpo = await lerCorpo(c, NovaCota);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const fora = await servicoForaDaUnidade(dep.banco, u, d.servicoId);
    if (fora) return c.json({ erro: 'Confira os campos destacados.', campos: fora }, 400);
    const desativado = await servicoDesativado(dep.banco, d.servicoId);
    if (desativado) return c.json({ erro: 'Confira os campos destacados.', campos: msgServicoDesativado(desativado) }, 400);
    const igual = await cotaIgual(dep.banco, u, d.mes, d.servicoId);
    if (igual) return c.json({ erro: await fraseDaCotaRepetida(dep.banco, igual, d.servicoId, d.mes) }, 409);
    try {
      const cota = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        const id = (
          await tx.query<{ id: string }>(
            'insert into cota (mes, unidade_id, servico_id, quantidade, prioridade, acumula) values ($1::date, $2, $3, $4, $5, $6) returning id',
            [mesParaData(d.mes), u, d.servicoId, d.quantidade, d.prioridade, d.acumula ?? true],
          )
        ).rows[0]!.id;
        return cotaPorId(tx, u, id);
      });
      return c.json(cota, 201);
    } catch (e) {
      // o gatilho do banco recusa cota de serviço ordinário, com a frase pronta; o índice único, a cota que já existe
      return respostaDoErroDoBanco(c, e, MSG_COTA_REPETIDA);
    }
  });

  r.patch('/cotas/:id', async (c) => {
    const id = c.req.param('id');
    const acesso = await daCota(c, id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'cotas');
    if (travado) return travado;
    const corpo = await lerCorpo(c, EdicaoCota);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    if (d.servicoId) {
      const fora = await servicoForaDaUnidade(dep.banco, acesso.unidadeId, d.servicoId);
      if (fora) return c.json({ erro: 'Confira os campos destacados.', campos: fora }, 400);
      // trocar o serviço da cota para um desativado não vale; manter o serviço que ela já tem (a tela sempre manda o servicoId) continua valendo
      const doServico = (await dep.banco.query<{ servico_id: string }>('select servico_id from cota where id = $1', [id])).rows[0]!.servico_id;
      const desativado = d.servicoId === doServico ? null : await servicoDesativado(dep.banco, d.servicoId);
      if (desativado) return c.json({ erro: 'Confira os campos destacados.', campos: msgServicoDesativado(desativado) }, 400);
    }
    if (d.servicoId) {
      const atual = (await dep.banco.query<{ mes: string; servico_id: string }>("select to_char(mes, 'YYYY-MM') as mes, servico_id from cota where id = $1", [id])).rows[0]!;
      // manter o serviço da própria cota (a tela sempre manda o servicoId) não confere: um par antigo no mesmo serviço em vigor continua editável (6.178.1)
      const igual = d.servicoId === atual.servico_id ? null : await cotaIgual(dep.banco, acesso.unidadeId, atual.mes, d.servicoId, id);
      if (igual) return c.json({ erro: await fraseDaCotaRepetida(dep.banco, igual, d.servicoId, atual.mes) }, 409);
    }
    // 6.72: baixar a quantidade abaixo da soma das metas dos dias deixaria as metas impossíveis de cumprir; 6.259: a sobra recebida do mês anterior conta no limite (RN-143)
    if (d.quantidade !== undefined) {
      const metas = (await dep.banco.query<{ soma: number }>('select coalesce(sum(minimo), 0)::int as soma from cota_dia where cota_id = $1', [id])).rows[0]!.soma;
      if (metas > d.quantidade + (await sobraDaCota(dep.banco, acesso.unidadeId, id, d.servicoId))) return c.json({ erro: MSG_SOMA_DAS_METAS, campos: { quantidade: MSG_SOMA_DAS_METAS } }, 400);
    }
    try {
      const cota = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await tx.query(
          `update cota set servico_id = coalesce($2::uuid, servico_id), quantidade = coalesce($3::int, quantidade), prioridade = coalesce($4::int, prioridade), acumula = coalesce($5::boolean, acumula)
            where id = $1`,
          [id, d.servicoId ?? null, d.quantidade ?? null, d.prioridade ?? null, d.acumula ?? null],
        );
        return cotaPorId(tx, acesso.unidadeId, id);
      });
      return c.json(cota);
    } catch (e) {
      return respostaDoErroDoBanco(c, e, MSG_COTA_REPETIDA);
    }
  });

  // 6.296 (item 263): quem está escalado no serviço da cota num dia, para a tela dizer antes de marcar "Sem cota neste dia"; o mesmo nível de quem vê as cotas
  r.get('/cotas/:id/escalados', async (c) => {
    const id = c.req.param('id');
    const unidadeId = await unidadeDoRegistro(dep.banco, 'cota', id);
    if (!unidadeId) return c.json({ erro: 'Cota não encontrada.' }, 404);
    const negado = await exigirLeituraDaEscala(c, unidadeId);
    if (negado) return negado;
    const data = c.req.query('data') ?? '';
    if (!Data.safeParse(data).success) return c.json({ erro: 'Data inválida: use o formato aaaa-mm-dd.' }, 400);
    const cota = (await dep.banco.query<{ mes: string; servico_id: string; servico: string }>("select to_char(c.mes, 'YYYY-MM') as mes, c.servico_id, s.nome as servico from cota c join servico s on s.id = c.servico_id where c.id = $1", [id])).rows[0]!;
    if (data.slice(0, 7) !== cota.mes) return c.json({ erro: MSG_DIA_FORA_DO_MES }, 400);
    const resposta: EscaladosNoDia = { servico: cota.servico, nomes: await escaladosNoDiaDaCota(dep.banco, unidadeId, cota.servico_id, data) };
    return c.json(resposta);
  });

  /**
   * Trocar os dias da cota (6.72): a lista nova substitui a inteira. Os dias são do mês da cota, a soma das metas cabe no total e o máximo não é menor que a meta.
   * 6.296: o dia sem cota (meta 0 e máximo 0) é recusado se há gente escalada nele no serviço da cota (o primeiro desses dias, em ordem de data); o que já estava sem cota e continua assim não é conferido de
   * novo (a alocação pode ter vindo antes da regra). A cota que não tem nada a distribuir (quantidade 0 e sem sobra) não aceita meta.
   */
  r.put('/cotas/:id/dias', async (c) => {
    const id = c.req.param('id');
    const acesso = await daCota(c, id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'cotas');
    if (travado) return travado;
    const corpo = await lerCorpo(c, DiasDaCota);
    if (!corpo.ok) return corpo.resposta;
    const { dias } = corpo.dados;
    const cota = (await dep.banco.query<{ mes: string; quantidade: number; servico_id: string; servico: string }>("select to_char(c.mes, 'YYYY-MM') as mes, c.quantidade, c.servico_id, s.nome as servico from cota c join servico s on s.id = c.servico_id where c.id = $1", [id])).rows[0]!;
    if (dias.some((x) => x.data.slice(0, 7) !== cota.mes)) return c.json({ erro: MSG_DIA_FORA_DO_MES }, 400);
    if (new Set(dias.map((x) => x.data)).size !== dias.length) return c.json({ erro: MSG_DIA_REPETIDO }, 400);
    if (dias.some((x) => x.maximo !== null && x.maximo < x.minimo)) return c.json({ erro: MSG_MAXIMO_MENOR }, 400);
    const disponivel = cota.quantidade + (await sobraDaCota(dep.banco, acesso.unidadeId, id));
    if (disponivel === 0 && dias.some((x) => x.minimo >= 1)) return c.json({ erro: MSG_META_COM_QUANTIDADE_ZERO }, 400);
    if (dias.reduce((soma, x) => soma + x.minimo, 0) > disponivel) return c.json({ erro: MSG_SOMA_DAS_METAS }, 400);
    const jaSemCota = new Set(((await diasDasCotas(dep.banco, [id])).get(id) ?? []).filter(diaSemCota).map((x) => x.data));
    for (const x of dias.filter((d) => diaSemCota(d) && !jaSemCota.has(d.data)).sort((a, b) => a.data.localeCompare(b.data))) {
      const nomes = await escaladosNoDiaDaCota(dep.banco, acesso.unidadeId, cota.servico_id, x.data);
      if (nomes.length) return c.json({ erro: fraseDoDiaSemCotaComEscalados(cota.servico, nomes), data: x.data }, 400);
    }
    try {
      const feita = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await tx.query('delete from cota_dia where cota_id = $1', [id]);
        for (const x of dias) await tx.query('insert into cota_dia (cota_id, data, minimo, maximo) values ($1, $2::date, $3, $4)', [id, x.data, x.minimo, x.maximo]);
        return cotaPorId(tx, acesso.unidadeId, id);
      });
      return c.json(feita);
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  r.delete('/cotas/:id', async (c) => {
    const id = c.req.param('id');
    const acesso = await daCota(c, id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'cotas');
    if (travado) return travado;
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) => tx.query('delete from cota where id = $1', [id]));
    return c.body(null, 204);
  });

  r.post('/unidades/:u/cotas/copiar', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, u, 'cotas');
    if (travado) return travado;
    const corpo = await lerCorpo(c, CopiaDeCotas);
    if (!corpo.ok) return corpo.resposta;
    const { de, para } = corpo.dados;
    try {
      const resultado = await comUsuario(dep.banco, c.get('usuarioId'), async (tx): Promise<ResultadoDaCopiaDeCotas> => {
        // as do mês de origem de serviço ativo, menos as que o destino já tem no mesmo serviço em vigor no mês de destino (6.178.1); os dias não vão: são datas do mês de origem. Se a origem tem
        // duas que dão no mesmo serviço do destino (dado antigo), vai só a do serviço mais adaptado e, no empate, a de menor prioridade
        const feito = await tx.query(
          `with recursive cadeia (raiz, adapta_id, n) as (
             select s.id, s.adapta_id, 0 from servico s where s.id in (select servico_id from cota where unidade_id = $1 and mes = $2::date)
             union all
             select k.raiz, x.adapta_id, k.n + 1 from cadeia k join servico x on x.id = k.adapta_id where k.n < 10
           ), origem as (
             select o.*, ${chaveDaCotaSql('o.servico_id', 'o.unidade_id', '$3::date')} as vale, (select max(k.n) from cadeia k where k.raiz = o.servico_id) as profundidade
               from cota o join servico s on s.id = o.servico_id and s.ativo
              where o.unidade_id = $1 and o.mes = $2::date
           )
           insert into cota (mes, unidade_id, servico_id, quantidade, prioridade, acumula)
           select $3::date, o.unidade_id, o.servico_id, o.quantidade, o.prioridade,
                  -- a opção vai junto (6.178), menos o "desligado" da migração 0097: as cotas de antes de dezembro de 2026 foram desligadas à força (esses meses não foram escalados no sistema), e a cópia
                  -- delas nasce ligada, para a sobra do primeiro mês do sistema não se perder em silêncio
                  case when o.mes < date '2026-12-01' then true else o.acumula end
             from origem o
            where not exists (select 1 from cota x where x.unidade_id = o.unidade_id and x.mes = $3::date and ${chaveDaCotaSql('x.servico_id', 'x.unidade_id', '$3::date')} = o.vale)
              and not exists (select 1 from origem p where p.vale = o.vale and p.id <> o.id and (p.profundidade, -p.prioridade, p.id::text) > (o.profundidade, -o.prioridade, o.id::text))
           on conflict do nothing
           returning id`,
          [u, mesParaData(de), mesParaData(para)],
        );
        // as de serviço desativado ficam de fora, e a tela precisa saber quantas (mesma condição de destino, na mesma transação)
        const puladas = await tx.query<{ n: number }>(
          `select count(*)::int as n
             from cota o join servico s on s.id = o.servico_id and not s.ativo
            where o.unidade_id = $1 and o.mes = $2::date
              and not exists (select 1 from cota x where x.unidade_id = o.unidade_id and x.mes = $3::date and ${chaveDaCotaSql('x.servico_id', 'x.unidade_id', '$3::date')} = ${chaveDaCotaSql('o.servico_id', 'o.unidade_id', '$3::date')})`,
          [u, mesParaData(de), mesParaData(para)],
        );
        return { copiados: feito.rows.length, puladas: puladas.rows[0]!.n };
      });
      return c.json(resultado);
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  return r;
}

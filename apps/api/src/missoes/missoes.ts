// As missões cadastradas (6.102.4): o que a pessoa recebe, e o alcance de quem cadastra.
import type { AlcanceDaMissao, FiltroDasMissoes, MinhasMissoes, MissaoCadastrada, MissaoEnviada, MissoesParaMim, ModoDaMissao, PessoaDoAlcance } from 'contratos';
import { alcanceDeCadastro, CADASTRO, ehAdministrador } from '../acesso.ts';
import { COM_CAMINHO, paraUnidade, porCaminho, type LinhaDaUnidade } from '../arvore.ts';
import { podePublicarEmAlgumaUnidade } from '../avisos/avisos.ts';
import type { Consulta } from '../banco/banco.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { somarDias } from '../datas.ts';
import { COM_ACENTO, palavrasDaBusca, SEM_ACENTO } from '../visao/consulta.ts';
import { paraQuemEm } from './destinos.ts';

/** O instante em texto (ISO, UTC). */
export const iso = (coluna: string) => `to_char(${coluna} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

/** Pode desmarcar: quem marcou, enquanto o prazo não vence (sem prazo, sempre). */
export const podeDesmarcar = (cumpridaEm: string | null, marcadaPor: string | null, prazo: string | null, usuarioId: string, hoje: string) =>
  cumpridaEm !== null && marcadaPor === usuarioId && (prazo === null || hoje <= prazo);

type Linha = {
  id: string; texto: string; prazo: string | null; modo: ModoDaMissao; criada_em: string; cumprida_em: string | null; cumprida_dia: string | null; marcada_por: string | null; autor_posto: string; autor_nome: string;
  por_id: string | null; por_posto: string | null; por_nome: string | null;
};

/** O cumprimento que vale para a pessoa: o da missão no "uma vez basta", o dela no "cada um". */
const CUMPRIDA = "(case when m.modo = 'uma_vez' then m.cumprida_em else d.cumprida_em end)";

/** As horas que a coluna da tela inicial guarda as cumpridas. */
const HORAS_DAS_CUMPRIDAS_NA_COLUNA = 24;

/** As abertas e as cumpridas da conta: as cumpridas só a partir de `cumpridasDesde` (null: todas). Cancelada e tirada não aparecem. */
async function missoesDaConta(c: Consulta, usuarioId: string, hoje: string, cumpridasDesde: Date | null) {
  const { rows } = await c.query<Linha>(
    `select m.id, m.texto, to_char(m.prazo, 'YYYY-MM-DD') as prazo, m.modo, ${iso('m.criada_em')} as criada_em, ${iso(CUMPRIDA)} as cumprida_em,
            to_char((${CUMPRIDA} at time zone 'America/Recife')::date, 'YYYY-MM-DD') as cumprida_dia,
            case when m.modo = 'uma_vez' then m.marcada_por else d.marcada_por end as marcada_por,
            ap.sigla as autor_posto, am.nome_guerra as autor_nome, cm.id as por_id, cp.sigla as por_posto, cm.nome_guerra as por_nome
       from usuario eu
       join missao_destinatario d on d.militar_id = eu.militar_id and d.tirado_em is null
       join missao m on m.id = d.missao_id and m.cancelada_em is null
       join usuario au on au.id = m.autor_id join militar am on am.id = au.militar_id join posto_grad ap on ap.id = am.posto_grad_id
       left join militar cm on cm.id = m.cumprida_por left join posto_grad cp on cp.id = cm.posto_grad_id
      where eu.id = $1 and (${CUMPRIDA} is null or $2::timestamptz is null or ${CUMPRIDA} >= $2::timestamptz)`,
    [usuarioId, cumpridasDesde],
  );
  const paraMissao = (x: Linha): MissaoCadastrada => ({
    id: x.id,
    texto: x.texto,
    prazo: x.prazo,
    atrasada: x.cumprida_em === null && x.prazo !== null && x.prazo < hoje,
    modo: x.modo,
    autor: { posto: x.autor_posto, nomeGuerra: x.autor_nome },
    cumpridaEm: x.cumprida_em,
    cumpridaPor: x.modo === 'uma_vez' && x.por_id ? { militarId: x.por_id, posto: x.por_posto!, nomeGuerra: x.por_nome! } : null,
    possoDesmarcar: podeDesmarcar(x.cumprida_em, x.marcada_por, x.prazo, usuarioId, hoje),
  });
  const texto = (a: string, b: string) => a.localeCompare(b);
  const abertas = rows
    .filter((x) => x.cumprida_em === null)
    .sort((a, b) => (a.prazo && b.prazo ? texto(a.prazo, b.prazo) || texto(b.criada_em, a.criada_em) : a.prazo ? -1 : b.prazo ? 1 : texto(b.criada_em, a.criada_em)));
  const cumpridas = rows.filter((x) => x.cumprida_em !== null).sort((a, b) => texto(b.cumprida_em!, a.cumprida_em!));
  return { abertas: abertas.map((x) => ({ linha: x, missao: paraMissao(x) })), cumpridas: cumpridas.map((x) => ({ linha: x, missao: paraMissao(x) })) };
}

/**
 * As missões da conta para a coluna da tela inicial: as abertas (as com prazo primeiro, da mais próxima à mais distante; depois as sem prazo, da mais nova à mais velha) e as cumpridas nas últimas 24 horas
 * (contadas do instante do cumprimento). Cancelada e tirada não aparecem.
 */
export async function minhasMissoes(c: Consulta, usuarioId: string, hoje: string, agora: Date): Promise<MinhasMissoes> {
  const { abertas, cumpridas } = await missoesDaConta(c, usuarioId, hoje, new Date(agora.getTime() - HORAS_DAS_CUMPRIDAS_NA_COLUNA * 3600_000));
  const cadastrei = (await c.query('select 1 from missao where autor_id = $1 and cancelada_em is null limit 1', [usuarioId])).rows.length > 0;
  return { abertas: abertas.map((x) => x.missao), cumpridas: cumpridas.map((x) => x.missao), podeCadastrar: await podePublicarEmAlgumaUnidade(c, usuarioId, hoje), cadastrei };
}

/** O primeiro dia do período (o dia de hoje conta): 7 dias vão de hoje-6 a hoje, 30 de hoje-29, "este mês" do dia 1. `null`: todo o período. */
function inicioDoPeriodo(periodo: FiltroDasMissoes['periodo'], hoje: string): string | null {
  if (periodo === 'tudo') return null;
  if (periodo === 'mes') return `${hoje.slice(0, 7)}-01`;
  return somarDias(hoje, periodo === '7d' ? -6 : -29);
}

/**
 * A tela de Missões, aba "Para mim" (6.183.1): as da conta na situação pedida e as contagens das quatro situações, no período. O período olha o prazo nas pendentes e nas atrasadas (a que não tem prazo
 * entra em todo período, e a de prazo futuro também: o período só corta as vencidas há mais tempo) e o dia do cumprimento, em Recife, nas cumpridas. `pendentes` inclui as atrasadas.
 */
export async function missoesParaMim(c: Consulta, usuarioId: string, filtro: FiltroDasMissoes, hoje: string): Promise<MissoesParaMim> {
  const { abertas, cumpridas } = await missoesDaConta(c, usuarioId, hoje, null);
  const desde = inicioDoPeriodo(filtro.periodo, hoje);
  const pendentes = abertas.filter((x) => desde === null || x.linha.prazo === null || x.linha.prazo >= desde).map((x) => x.missao);
  const atrasadas = pendentes.filter((x) => x.atrasada);
  const feitas = cumpridas.filter((x) => desde === null || x.linha.cumprida_dia! >= desde).map((x) => x.missao);
  const itens = { pendentes, atrasadas, cumpridas: feitas, todas: [...pendentes, ...feitas] }[filtro.situacao];
  return { itens, contagens: { pendentes: pendentes.length, atrasadas: atrasadas.length, cumpridas: feitas.length, todas: pendentes.length + feitas.length } };
}

/** As missões que a conta cadastrou e não cancelou, da mais nova para a mais velha, cada uma com a lista (sem os tirados): quem falta primeiro, por posto e nome. */
export async function missoesEnviadas(c: Consulta, usuarioId: string, hoje: string): Promise<MissaoEnviada[]> {
  const { rows } = await c.query<{ id: string; texto: string; prazo: string | null; modo: ModoDaMissao; criada_em: string; cumprida_em: string | null; marcada_por: string | null; por_id: string | null; por_posto: string | null; por_nome: string | null }>(
    `select m.id, m.texto, to_char(m.prazo, 'YYYY-MM-DD') as prazo, m.modo, ${iso('m.criada_em')} as criada_em, ${iso('m.cumprida_em')} as cumprida_em, m.marcada_por,
            cm.id as por_id, cp.sigla as por_posto, cm.nome_guerra as por_nome
       from missao m left join militar cm on cm.id = m.cumprida_por left join posto_grad cp on cp.id = cm.posto_grad_id
      where m.autor_id = $1 and m.cancelada_em is null order by m.criada_em desc, m.id`,
    [usuarioId],
  );
  if (!rows.length) return [];
  const lista = (await c.query<{ missao_id: string; militar_id: string; posto: string; nome_guerra: string; cumprida_em: string | null; marcada_por: string | null }>(
    `select d.missao_id, d.militar_id, p.sigla as posto, mi.nome_guerra, ${iso('d.cumprida_em')} as cumprida_em, d.marcada_por
       from missao_destinatario d join militar mi on mi.id = d.militar_id join posto_grad p on p.id = mi.posto_grad_id
      where d.missao_id = any($1::uuid[]) and d.tirado_em is null order by p.ordem desc, mi.antiguidade nulls last, mi.nome_guerra`,
    [rows.map((m) => m.id)],
  )).rows;
  const enviadas: MissaoEnviada[] = [];
  for (const m of rows) {
    const unica = m.modo === 'uma_vez';
    const possoDesmarcar = unica && podeDesmarcar(m.cumprida_em, m.marcada_por, m.prazo, usuarioId, hoje);
    const destinatarios = lista
      .filter((d) => d.missao_id === m.id)
      .map((d) => {
        // na "uma vez basta", o cumprimento é da missão: aparece em quem cumpriu
        const dele = unica && d.militar_id === m.por_id;
        const cumpridaEm = unica ? (dele ? m.cumprida_em : null) : d.cumprida_em;
        return { militarId: d.militar_id, posto: d.posto, nomeGuerra: d.nome_guerra, cumpridaEm, possoDesmarcar: unica ? dele && possoDesmarcar : podeDesmarcar(d.cumprida_em, d.marcada_por, m.prazo, usuarioId, hoje) };
      })
      .sort((a, b) => Number(a.cumpridaEm !== null) - Number(b.cumpridaEm !== null));
    const falta = unica ? m.cumprida_em === null : destinatarios.some((d) => d.cumpridaEm === null);
    enviadas.push({
      id: m.id,
      texto: m.texto,
      prazo: m.prazo,
      atrasada: falta && m.prazo !== null && m.prazo < hoje,
      modo: m.modo,
      paraQuem: await paraQuemEm(c, m.id),
      criadaEm: m.criada_em,
      cumpridaEm: unica ? m.cumprida_em : null,
      cumpridaPor: unica && m.por_id ? { militarId: m.por_id, posto: m.por_posto!, nomeGuerra: m.por_nome! } : null,
      possoDesmarcar,
      destinatarios,
    });
  }
  return enviadas;
}

/** As unidades que a pessoa alcança (na ordem da árvore, com o rótulo) e as equipes do Pronto que valem nelas. */
export async function alcanceDaMissao(c: Consulta, usuarioId: string, hoje: string): Promise<AlcanceDaMissao> {
  const alcance = await alcanceDeCadastro(c, usuarioId, hoje);
  if (!alcance.length) return { unidades: [], equipes: [] };
  const raizes = alcance.map((a) => a.unidadeId);
  const abaixo = alcance.map((a) => a.incluiAbaixo);
  const { rows } = await c.query<LinhaDaUnidade & { com_nivel: boolean; alcanca_abaixo: boolean }>(
    `select x.*, exists (select 1 from papel_usuario pu join unidade a on a.id = pu.unidade_id, unidade t
                          where t.id = x.id and pu.usuario_id = $1 and pu.desde <= $2::date and (pu.ate is null or pu.ate >= $2::date) and pu.papel = any($5) and a.caminho @> t.caminho) as com_nivel,
            exists (select 1 from unnest($3::uuid[], $4::boolean[]) as k(unidade, abaixo) join unidade n on n.id = k.unidade, unidade t where t.id = x.id and k.abaixo and n.caminho @> t.caminho) as alcanca_abaixo
       from (${COM_CAMINHO} where (u.ate is null or u.ate >= $2::date)
              and exists (select 1 from unnest($3::uuid[], $4::boolean[]) as k(unidade, abaixo) join unidade n on n.id = k.unidade
                           where case when k.abaixo then n.caminho @> u.caminho else n.id = u.id end)) x`,
    [usuarioId, hoje, raizes, abaixo, CADASTRO],
  );
  const rotulos = await rotuloDaLotacao(c, rows.map((r) => r.id), hoje);
  const doBanco = new Map(rows.map((r) => [r.id, r]));
  const unidades = rows.map(paraUnidade).sort(porCaminho).map((u) => ({ id: u.id, rotulo: rotulos.get(u.id) ?? u.sigla, comNivel: doBanco.get(u.id)!.com_nivel, alcancaAsDeBaixo: doBanco.get(u.id)!.alcanca_abaixo }));
  // as equipes do Pronto da corporação e as das unidades alcançadas (ou acima delas); a própria de uma unidade leva a sigla
  const equipes = await c.query<{ id: string; nome: string }>(
    `select e.id, case when u.mae_id is null then e.nome else e.nome || ' (' || u.sigla || ')' end as nome
       from equipe e join unidade u on u.id = e.unidade_id
      where e.tipo = 'pronto' and e.ativa and exists (select 1 from unidade n where n.id = any($1::uuid[]) and (n.caminho @> u.caminho or u.caminho @> n.caminho))
      order by (u.mae_id is not null), e.posicao_ciclo, lower(e.nome)`,
    [raizes],
  );
  return { unidades, equipes: equipes.rows };
}

const LIMITE_DA_BUSCA_DO_ALCANCE = 20;

/** Os militares do alcance pelo nome de guerra, o nome completo ou a matrícula (com ou sem o hífen), sem diferenciar acentos; menos de 3 letras não busca. */
export async function militaresDoAlcance(c: Consulta, usuarioId: string, busca: string, hoje: string): Promise<PessoaDoAlcance[]> {
  const texto = busca.trim();
  if (texto.length < 3) return [];
  const alcance = await alcanceDeCadastro(c, usuarioId, hoje);
  if (!alcance.length) return [];
  const todos = await ehAdministrador(c, usuarioId, hoje);
  const { rows } = await c.query<{ id: string; posto: string; nome_guerra: string; unidade_id: string | null; sigla: string | null }>(
    `select m.id, p.sigla as posto, m.nome_guerra, t.id as unidade_id, t.sigla
       from militar m join posto_grad p on p.id = m.posto_grad_id
       left join rastreio r on r.militar_id = m.id and r.desde <= $1::date and (r.ate is null or r.ate >= $1::date)
       left join unidade t on t.id = r.unidade_id
      where ($2::boolean or exists (select 1 from unnest($3::uuid[], $4::boolean[]) as k(unidade, abaixo) join unidade n on n.id = k.unidade
                                     where case when k.abaixo then n.caminho @> t.caminho else n.id = t.id end))
        and not exists (select 1 from unnest($5::text[]) as w(t)
                         where upper(translate(m.nome_guerra || ' ' || coalesce(m.nome_completo, '') || ' ' || m.matricula || ' ' || replace(m.matricula, '-', ''), $6, $7)) not like '%' || w.t || '%' escape '\\')
      order by m.nome_guerra, m.matricula
      limit ${LIMITE_DA_BUSCA_DO_ALCANCE}`,
    [hoje, todos, alcance.map((a) => a.unidadeId), alcance.map((a) => a.incluiAbaixo), palavrasDaBusca(texto), COM_ACENTO, SEM_ACENTO],
  );
  // a lotação de cada pessoa pelo rótulo da 6.92, lido de uma vez
  const rotulos = await rotuloDaLotacao(c, rows.map((r) => r.unidade_id), hoje);
  return rows.map((r) => ({ militarId: r.id, posto: r.posto, nomeGuerra: r.nome_guerra, lotacao: (r.unidade_id && rotulos.get(r.unidade_id)) || r.sigla || '' }));
}

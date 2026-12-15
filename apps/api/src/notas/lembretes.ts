// Os lembretes da nota do militar (6.130): cada lembrete vira uma Missão (6.102.4) no painel de quem recebe. A pessoa recebe a dela; a unidade, por um assunto, lembra quem cuida dele nela, na hora em que a
// nota é escrita (quem chega depois não recebe). "Cumprida" é a marca de cada destinatário na Missão; encerrar a nota cancela as missões.
import { detalheDoLembrete, rotuloDoLembrete, type LembreteDaNota, type LembreteNovo, type ModuloDaNota, type SugestoesDeLembrete } from 'contratos';
import { porSigla } from '../arvore.ts';
import type { Consulta } from '../banco/banco.ts';
import { unidadeAtualDoMilitar } from '../cadastros/alterar-situacao.ts';
import { gravarMissao } from '../missoes/gravar.ts';

const VIGENTE_PU = 'pu.desde <= $2::date and (pu.ate is null or pu.ate >= $2::date)';

/**
 * Quem cuida do assunto na unidade, hoje, como ids de militar: as contas ativas com nível de acesso NA PRÓPRIA unidade (no Pecúlio, gestor e auxiliar administrativo; nas Escalas, só o escalante) e as
 * que têm nível na unidade dona de uma competência vigente do assunto que a alcança (o alcance é a unidade, ou uma de cima dela com as de baixo). Ficam de fora o administrador do sistema e quem tem
 * nível só numa unidade de cima (o poder da hierarquia): o lembrete da unidade não vai a todo o grupamento.
 */
export async function quemCuidaDaUnidade(c: Consulta, assunto: ModuloDaNota, unidadeId: string, hoje: string): Promise<string[]> {
  const { rows } = await c.query<{ militar_id: string }>(
    `select distinct x.militar_id
       from papel_usuario pu join usuario x on x.id = pu.usuario_id
      where x.ativo and x.militar_id is not null and ${VIGENTE_PU}
        and (
          (pu.unidade_id = $1::uuid and pu.papel = any($3::text[]))
          or (pu.papel in ('gestor', 'escalante') and exists (
            select 1 from competencia k join unidade al on al.id = k.alcance_unidade_id, unidade t
             where k.unidade_id = pu.unidade_id and k.assunto = $4 and k.desde <= $2::date and (k.ate is null or k.ate >= $2::date)
               and t.id = $1::uuid and (case when k.inclui_abaixo then al.caminho @> t.caminho else al.id = t.id end)
          ))
        )`,
    [unidadeId, hoje, assunto === 'peculio' ? ['gestor', 'escalante'] : ['escalante'], assunto],
  );
  return rows.map((r) => r.militar_id);
}

/** O que a gravação dos lembretes pede da nota. */
export type NotaParaLembrar = { id: string; militarId: string; autorId: string; texto: string; prazo: string | null; criadaEm: Date };

/** Uma escolha do "Lembrar" que não dá para gravar: a pessoa ou a unidade não existe (400 no campo) ou é o próprio militar da nota. */
export class RecusaDoLembrete extends Error {
  constructor(mensagem: string) {
    super(mensagem);
  }
}

/**
 * Cria a Missão de cada lembrete e guarda o lembrete, na ordem em que vieram, na transação de quem chama. A missão é "cada um", de lista, em nome de quem escreveu, na unidade de lotação do militar da
 * nota. Devolve os rótulos das unidades em que ninguém recebia o lembrete: elas não criam missão, e a nota fica só na ficha. `mensagens` são as frases das recusas.
 */
export async function criarLembretes(tx: Consulta, nota: NotaParaLembrar, lembrar: LembreteNovo[], hoje: string, mensagens: { pessoa: string; unidade: string; proprio: string }): Promise<string[]> {
  const semDestinatarios: string[] = [];
  const dosOutros = (ids: string[]) => ids.filter((id) => id !== nota.militarId);
  let ordem = 0;
  for (const item of lembrar) {
    let militares: string[];
    let sigla: string | null = null;
    let unidadeLembrada: string | null = null;
    let assunto: ModuloDaNota | null = null;
    if ('pessoa' in item) {
      if (item.pessoa === nota.militarId) throw new RecusaDoLembrete(mensagens.proprio);
      if (!(await tx.query('select 1 from militar where id = $1', [item.pessoa])).rows.length) throw new RecusaDoLembrete(mensagens.pessoa);
      militares = [item.pessoa];
    } else {
      const u = (await tx.query<{ sigla: string }>('select sigla from unidade where id = $1 and desde <= $2::date and (ate is null or ate >= $2::date)', [item.unidade, hoje])).rows[0];
      if (!u) throw new RecusaDoLembrete(mensagens.unidade);
      sigla = u.sigla;
      unidadeLembrada = item.unidade;
      assunto = item.assunto;
      militares = dosOutros(await quemCuidaDaUnidade(tx, item.assunto, item.unidade, hoje));
      if (!militares.length) {
        semDestinatarios.push(rotuloDoLembrete(item.assunto, sigla));
        continue;
      }
    }
    const unidadeDaMissao = (await unidadeAtualDoMilitar(tx, nota.militarId, hoje)) ?? unidadeLembrada ?? (await unidadeAtualDoMilitar(tx, militares[0]!, hoje));
    if (!unidadeDaMissao) throw new RecusaDoLembrete(mensagens.unidade);
    const missaoId = await gravarMissao(tx, {
      unidadeId: unidadeDaMissao, autorId: nota.autorId, texto: nota.texto, prazo: nota.prazo, modo: 'cada_um', destino: { tipo: 'lista', militarIds: militares }, militares, criadaEm: nota.criadaEm,
    });
    await tx.query(
      'insert into nota_lembrete (nota_id, tipo, militar_id, unidade_id, assunto, missao_id, ordem) values ($1, $2, $3, $4, $5, $6, $7)',
      [nota.id, 'pessoa' in item ? 'pessoa' : 'unidade', 'pessoa' in item ? item.pessoa : null, unidadeLembrada, assunto, missaoId, ordem++],
    );
  }
  return semDestinatarios;
}

type LinhaDoLembrete = {
  nota_id: string; tipo: 'pessoa' | 'unidade'; missao_id: string; militar_id: string | null; nome: string | null; unidade_id: string | null; sigla: string | null; assunto: ModuloDaNota | null;
  destinatarios: number; cumpriram: number; cumprida_em: string | null;
};

/** Os lembretes de cada nota, na ordem em que foram escolhidos, com a situação das Missões (as canceladas também: a nota encerrada continua contando quem cumpriu). */
export async function lembretesDasNotas(c: Consulta, notaIds: string[]): Promise<Map<string, LembreteDaNota[]>> {
  const porNota = new Map<string, LembreteDaNota[]>();
  if (!notaIds.length) return porNota;
  const { rows } = await c.query<LinhaDoLembrete>(
    `select l.nota_id, l.tipo, l.missao_id, l.militar_id, regexp_replace(p.sigla, ' BM$', '') || ' ' || m.nome_guerra as nome, l.unidade_id, u.sigla, l.assunto,
            (select count(*)::int from missao_destinatario d where d.missao_id = l.missao_id and d.tirado_em is null) as destinatarios,
            (select count(*)::int from missao_destinatario d where d.missao_id = l.missao_id and d.tirado_em is null and d.cumprida_em is not null) as cumpriram,
            (select to_char(min(d.cumprida_em) at time zone 'America/Recife', 'YYYY-MM-DD') from missao_destinatario d where d.missao_id = l.missao_id and d.tirado_em is null and d.cumprida_em is not null) as cumprida_em
       from nota_lembrete l
       left join militar m on m.id = l.militar_id left join posto_grad p on p.id = m.posto_grad_id left join unidade u on u.id = l.unidade_id
      where l.nota_id = any($1::uuid[]) order by l.nota_id, l.ordem, l.id`,
    [notaIds],
  );
  for (const r of rows) {
    const lembrete: LembreteDaNota = r.tipo === 'pessoa'
      ? { tipo: 'pessoa', missaoId: r.missao_id, militarId: r.militar_id!, nome: r.nome!, cumpriu: r.cumpriram > 0, cumpridaEm: r.cumprida_em }
      : { tipo: 'unidade', missaoId: r.missao_id, unidadeId: r.unidade_id!, sigla: r.sigla!, assunto: r.assunto!, rotulo: rotuloDoLembrete(r.assunto!, r.sigla!), destinatarios: r.destinatarios, cumpriram: r.cumpriram };
    porNota.set(r.nota_id, [...(porNota.get(r.nota_id) ?? []), lembrete]);
  }
  return porNota;
}

/** Cancela as missões da nota (as que ainda valem), na transação de quem chama: quem não cumpriu deixa de vê-la, e o registro de quem cumpriu fica. */
export async function cancelarMissoesDaNota(tx: Consulta, notaId: string, usuarioId: string, quando: Date): Promise<void> {
  await tx.query(
    'update missao set cancelada_em = $3, cancelada_por = $2 where cancelada_em is null and id in (select missao_id from nota_lembrete where nota_id = $1)',
    [notaId, usuarioId, quando],
  );
}

const NOME_DO_NIVEL: Record<string, string> = { gestor: 'Gestor', escalante: 'Auxiliar administrativo' };
/** Quantas linhas de cada tipo o "Lembrar" sugere de uma vez. */
const LIMITE_DE_SUGESTOES = 8;
const LIMITE_DE_UNIDADES = 12;
const sem = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * As sugestões do "Lembrar" sobre o militar: sem busca, a unidade dele e a de cima (cada uma por Pecúlio e por Escalante) e quem tem nível nelas; com busca, as pessoas (contas ativas com nível de
 * acesso) pelo nome e as unidades pelo nome, pela sigla ou pelo rótulo ("pecúlio" acha o Pecúlio de cada unidade), as da cadeia do militar primeiro. Cada unidade traz quantas pessoas recebem hoje.
 */
export async function sugestoesDeLembrete(c: Consulta, militarId: string, busca: string, hoje: string): Promise<SugestoesDeLembrete> {
  const q = sem(busca.trim());
  const lotacao = await unidadeAtualDoMilitar(c, militarId, hoje);
  const cadeia = lotacao
    ? (await c.query<{ id: string }>('select a.id from unidade a, unidade t where t.id = $1 and a.caminho @> t.caminho and a.mae_id is not null order by nlevel(a.caminho) desc', [lotacao])).rows.map((r) => r.id)
    : [];
  const proximas = cadeia.slice(0, 2);

  const unidades = (await c.query<{ id: string; sigla: string; nome: string }>(
    'select id, sigla, nome from unidade where desde <= $1::date and (ate is null or ate >= $1::date) and mae_id is not null', [hoje])).rows;
  const ordem = (id: string) => { const i = cadeia.indexOf(id); return i < 0 ? 99 : i; };
  const candidatas = (q ? unidades : unidades.filter((u) => proximas.includes(u.id))).sort((a, b) => ordem(a.id) - ordem(b.id) || porSigla(a.sigla, b.sigla));
  const linhas = candidatas
    .flatMap((u) => (['peculio', 'escalas'] as const).map((assunto) => ({ u, assunto, rotulo: rotuloDoLembrete(assunto, u.sigla), detalhe: detalheDoLembrete(assunto, u.sigla) })))
    .filter((l) => !q || sem(`${l.rotulo} ${l.detalhe} ${l.u.nome}`).includes(q))
    .slice(0, LIMITE_DE_UNIDADES);
  const unidadesSugeridas: SugestoesDeLembrete['unidades'] = [];
  for (const l of linhas) {
    const pessoas = (await quemCuidaDaUnidade(c, l.assunto, l.u.id, hoje)).filter((id) => id !== militarId).length;
    unidadesSugeridas.push({ unidadeId: l.u.id, sigla: l.u.sigla, assunto: l.assunto, rotulo: l.rotulo, detalhe: l.detalhe, pessoas });
  }

  const { rows } = await c.query<{ militar_id: string; nome: string; papel: string; sigla: string }>(
    `select * from (
       select distinct on (m.id) m.id as militar_id, regexp_replace(p.sigla, ' BM$', '') || ' ' || m.nome_guerra as nome, pu.papel, u.sigla, p.ordem, m.nome_guerra
         from papel_usuario pu join usuario x on x.id = pu.usuario_id and x.ativo join militar m on m.id = x.militar_id join posto_grad p on p.id = m.posto_grad_id
         join unidade u on u.id = pu.unidade_id
        where pu.papel in ('gestor', 'escalante') and ${VIGENTE_PU} and m.id <> $1
          and (($3 <> '' and (m.nome_guerra ilike '%' || $3 || '%' or m.nome_completo ilike '%' || $3 || '%')) or ($3 = '' and pu.unidade_id = any($4::uuid[])))
        order by m.id, nlevel(u.caminho) desc
     ) t order by ordem desc, nome_guerra limit ${LIMITE_DE_SUGESTOES}`,
    [militarId, hoje, busca.trim(), proximas],
  );
  return {
    pessoas: rows.map((r) => ({ militarId: r.militar_id, nome: r.nome, detalhe: `${NOME_DO_NIVEL[r.papel]}, ${r.sigla}` })),
    unidades: unidadesSugeridas,
  };
}

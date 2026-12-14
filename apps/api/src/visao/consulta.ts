// A consulta de militares (entrega 6.11): a busca e a ficha de consulta. A busca alcança a corporação inteira e mostra só a Identificação; a
// ficha mostra só os blocos que a borda das camadas libera para quem pede (a chave de um bloco que a pessoa não vê fica ausente). CPF,
// nascimento e endereço nem são lidos do banco aqui: não há como vazarem por esta rota.
import type { FichaDeConsulta, LinhaDaConsulta, PeriodoDaConsulta, ResultadoDaConsulta, UnidadeDaConsulta } from 'contratos';
import { CADASTRO, ehAdministrador, podeNoAssunto, temPapel } from '../acesso.ts';
import { COM_CAMINHO, paraUnidade, porCaminho, type LinhaDaUnidade } from '../arvore.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { noAlcanceNoDia } from '../escala/alcance-de-escalas.ts';
import type { Consulta } from '../banco/banco.ts';
import { blocosDaUnidade } from './visao.ts';

/** A recusa da busca sem texto suficiente e a do limite por minuto (a consulta e o "Ver o voluntariado de"). */
export const MSG_BUSCA = 'Digite pelo menos 3 letras ou escolha uma unidade.';
export const MSG_MUITAS_BUSCAS = 'Muitas buscas em pouco tempo. Espere um minuto e tente de novo.';

/** A busca traz no máximo isto; com mais, avisa (a pessoa refina). */
export const LIMITE_DA_BUSCA = 50;
const MAXIMO_DE_PALAVRAS = 8;

// Maiúsculas sem acento, igual no texto da busca (aqui) e no nome guardado (no banco, com translate + upper): os acentos que o português usa.
const GRUPOS: [string, string][] = [['ÁÀÂÃÄáàâãä', 'A'], ['ÉÈÊËéèêë', 'E'], ['ÍÌÎÏíìîï', 'I'], ['ÓÒÔÕÖóòôõö', 'O'], ['ÚÙÛÜúùûü', 'U'], ['Çç', 'C'], ['Ññ', 'N']];
export const COM_ACENTO = GRUPOS.map(([letras]) => letras).join('');
export const SEM_ACENTO = GRUPOS.map(([letras, base]) => base.repeat(letras.length)).join('');
const semAcento = (t: string) => [...t].map((ch) => { const i = COM_ACENTO.indexOf(ch); return i >= 0 ? SEM_ACENTO[i]! : ch; }).join('').replace(/[a-z]/g, (x) => x.toUpperCase());
/** `%`, `_` e `\` valem como letras na busca: sem isto, "%%%" acharia a corporação inteira. */
const comoLetras = (t: string) => t.replace(/[\\%_]/g, '\\$&');

/** As palavras do texto da busca, prontas para comparar (maiúsculas, sem acento, com `%`, `_` e `\` escapados). */
export function palavrasDaBusca(texto: string): string[] {
  return semAcento(texto.trim()).split(/\s+/).filter(Boolean).slice(0, MAXIMO_DE_PALAVRAS).map(comoLetras);
}

/**
 * A árvore da corporação, para a pessoa escolher a unidade da busca e para os degraus do cabeçalho: as vigentes, na ordem da árvore, cada uma com o nome
 * da unidade e o nome do tipo dela (do cadastro: "Seção", "Grupamento").
 */
export async function unidadesDaConsulta(c: Consulta, hoje: string): Promise<UnidadeDaConsulta[]> {
  const { rows } = await c.query<LinhaDaUnidade & { nome: string; tipo_nome: string }>(
    `select x.*, un.nome, t.nome as tipo_nome from (${COM_CAMINHO} where u.ate is null or u.ate >= $1::date) x
       join unidade un on un.id = x.id join tipo_unidade t on t.codigo = x.tipo`,
    [hoje],
  );
  const nomes = new Map(rows.map((r) => [r.id, { nome: r.nome, tipoNome: r.tipo_nome }]));
  return rows.map(paraUnidade).sort(porCaminho).map((u) => ({ id: u.id, sigla: u.sigla, nivel: u.nivel, maeId: u.maeId, ...nomes.get(u.id)! }));
}

type LinhaBanco = { id: string; posto: string; nome_guerra: string; nome_completo: string | null; matricula: string; lotacao: string | null; quadro: string | null; unidade_id: string | null; da_unidade?: boolean | null; no_alcance?: boolean | null };
const paraLinha = (m: LinhaBanco, rotulos: Map<string, string>): LinhaDaConsulta => ({ id: m.id, postoGrad: m.posto, nomeGuerra: m.nome_guerra, nomeCompleto: m.nome_completo, matricula: m.matricula, lotacao: m.unidade_id ? (rotulos.get(m.unidade_id) ?? m.lotacao) : null, quadro: m.quadro, ...(m.da_unidade == null ? {} : { daUnidade: m.da_unidade }), ...(m.no_alcance == null ? {} : { noAlcance: m.no_alcance }) });

/** O período de hoje, com a sigla da unidade e a do quadro: a lotação e o quadro que a consulta mostra. */
const DO_MILITAR_HOJE = `
  from militar m
  join posto_grad p on p.id = m.posto_grad_id
  left join rastreio r on r.militar_id = m.id and r.desde <= $1::date and (r.ate is null or r.ate >= $1::date)
  left join unidade un on un.id = r.unidade_id
  left join quadro q on q.id = r.quadro_id`;
const COLUNAS = 'm.id, p.sigla as posto, m.nome_guerra, m.nome_completo, m.matricula, un.sigla as lotacao, un.id as unidade_id, q.sigla as quadro';

/**
 * Busca militares da corporação pelo nome de guerra, o nome completo ou a matrícula (todas as palavras do texto precisam aparecer), sem
 * diferenciar maiúsculas nem acentos; a matrícula acha com ou sem o hífen (100001-1 ou 1000011). Com `unidadeId`, só quem está lotado hoje nela ou numa de baixo.
 */
export async function buscarMilitares(c: Consulta, d: { texto: string; unidadeId: string | null; hoje: string; unidadeDeTrabalho?: string | null }): Promise<ResultadoDaConsulta> {
  const { rows } = await c.query<LinhaBanco>(
    // com a unidade de trabalho (6.36), cada linha diz se o militar já é dela (lotado nela ou numa de baixo) ou do alcance dela hoje (6.103): quem já é não precisa ser trazido
    `select ${COLUNAS}, case when $6::uuid is null then null else coalesce(un.caminho <@ (select caminho from unidade where id = $6::uuid), false) end as da_unidade,
            case when $6::uuid is null then null else coalesce(${noAlcanceNoDia('un.id', 6, 1)}, false) end as no_alcance ${DO_MILITAR_HOJE}
      where ($2::uuid is null or un.caminho <@ (select caminho from unidade where id = $2::uuid))
        and not exists (
          select 1 from unnest($3::text[]) as w(t)
           where upper(translate(m.nome_guerra || ' ' || coalesce(m.nome_completo, '') || ' ' || m.matricula || ' ' || replace(m.matricula, '-', ''), $4, $5)) not like '%' || w.t || '%' escape '\\')
      order by m.nome_guerra, m.matricula
      limit ${LIMITE_DA_BUSCA + 1}`,
    [d.hoje, d.unidadeId, palavrasDaBusca(d.texto), COM_ACENTO, SEM_ACENTO, d.unidadeDeTrabalho ?? null],
  );
  // a unidade de cada um pelo rótulo da lotação, as marcas do tipo (uma leitura das unidades por busca)
  const rotulos = await rotuloDaLotacao(c, rows.map((m) => m.unidade_id), d.hoje);
  return { militares: rows.slice(0, LIMITE_DA_BUSCA).map((m) => paraLinha(m, rotulos)), haMais: rows.length > LIMITE_DA_BUSCA };
}

type LinhaDaFicha = LinhaBanco & {
  funcao: string | null; telefone: string | null; email: string | null; email_pessoal: string | null; comportamento: string | null; comportamento_boletim: string | null;
  motorista: boolean; cnh: string[]; voluntario_pjes: boolean;
};

/** A ficha de consulta de um militar, só com os blocos que `usuarioId` vê; null se o militar não existe. */
export async function fichaDeConsulta(c: Consulta, usuarioId: string, militarId: string, hoje: string, unidadeDeTrabalho?: string): Promise<FichaDeConsulta | null> {
  const m = (await c.query<LinhaDaFicha>(
    `select ${COLUNAS}, (select f.nome from funcao_militar f where f.id = m.funcao_militar_id) as funcao, m.telefone, m.email, m.email_pessoal, m.comportamento, m.comportamento_boletim, m.motorista, m.cnh, m.voluntario_pjes
       ${DO_MILITAR_HOJE} where m.id = $2`,
    [hoje, militarId],
  )).rows[0];
  if (!m) return null;
  const blocos = await blocosDaUnidade(c, usuarioId, m.unidade_id, hoje);
  const ficha: FichaDeConsulta = { ...paraLinha(m, await rotuloDaLotacao(c, [m.unidade_id], hoje)), // sem lotação (o militar recém-criado, o administrador da instalação) só o administrador abre a ficha, para dar a primeira
    podeAbrirFichaCompleta: m.unidade_id ? await temPapel(c, usuarioId, m.unidade_id, CADASTRO, hoje) : await ehAdministrador(c, usuarioId, hoje) };

  // o militar externo: quem escala na unidade de trabalho (6.96) vê o botão de trazer ou tirar, desde que o militar não seja da unidade, nem de uma de baixo, nem do alcance dela hoje (6.103)
  if (unidadeDeTrabalho && m.unidade_id && (await podeNoAssunto(c, usuarioId, 'escalas', { unidadeId: unidadeDeTrabalho }, hoje))) {
    const alvo = (
      await c.query<{ sigla: string; ja_escalavel: boolean }>(`select a.sigla, (u.caminho <@ a.caminho or ${noAlcanceNoDia('u.id', 1, 3)}) as ja_escalavel from unidade a join unidade u on u.id = $2 where a.id = $1`, [unidadeDeTrabalho, m.unidade_id, hoje])
    ).rows[0];
    if (alvo && !alvo.ja_escalavel) {
      const vinculo = (await c.query<{ id: string }>('select id from vinculo_externo where militar_id = $1 and unidade_id = $2 and desde <= $3::date and (ate is null or ate >= $3::date)', [militarId, unidadeDeTrabalho, hoje])).rows[0];
      ficha.externo = { unidadeSigla: alvo.sigla, vinculoId: vinculo?.id ?? null };
    }
  }

  if (blocos.has('contato')) ficha.contato = { telefone: m.telefone, email: m.email, emailPessoal: m.email_pessoal };

  if (blocos.has('situacao')) {
    const { rows } = await c.query<{ desde: string; ate: string | null; lotacao: string; unidade_id: string; equipe: string | null; jornada: 'pronto' | 'adm'; quadro: string | null; situacao: string; atual: boolean }>(
      `select to_char(r.desde, 'YYYY-MM-DD') as desde, to_char(r.ate, 'YYYY-MM-DD') as ate, un.sigla as lotacao, un.id as unidade_id, e.nome as equipe, r.jornada, q.sigla as quadro,
              sm.nome as situacao, (r.desde <= $2::date and (r.ate is null or r.ate >= $2::date)) as atual
         from rastreio r
         join unidade un on un.id = r.unidade_id
         join situacao_militar sm on sm.id = r.situacao_id
         left join equipe e on e.id = r.equipe_id
         left join quadro q on q.id = r.quadro_id
        where r.militar_id = $1 order by r.desde desc`,
      [militarId, hoje],
    );
    const atual = rows.find((r) => r.atual);
    if (atual) {
      // cada período com a lotação escrita como no resto da ficha (o rótulo único), também a unidade que já acabou
      const rotulos = await rotuloDaLotacao(c, rows.map((r) => r.unidade_id), hoje);
      const historico: PeriodoDaConsulta[] = rows.map((r) => ({ desde: r.desde, ate: r.ate, lotacao: rotulos.get(r.unidade_id) ?? r.lotacao, equipe: r.equipe, jornada: r.jornada, quadro: r.quadro, situacaoDoMilitar: r.situacao }));
      ficha.situacao = { equipe: atual.equipe, jornada: atual.jornada, situacaoDoMilitar: atual.situacao, funcao: m.funcao, historico };
    }
  }

  if (blocos.has('afastamentos')) {
    // o motivo e o boletim do afastamento são do bloco "Comportamento": sem ele, a chave nem existe
    const comMotivo = blocos.has('comportamento');
    const { rows } = await c.query<{ tipo: string; inicio: string; fim: string; motivo: string | null; boletim: string | null }>(
      `select t.nome as tipo, to_char(a.inicio, 'YYYY-MM-DD') as inicio, to_char(a.fim, 'YYYY-MM-DD') as fim, a.motivo, a.boletim
         from afastamento a join tipo_afastamento t on t.id = a.tipo_afastamento_id
        where a.militar_id = $1 order by a.inicio`,
      [militarId],
    );
    ficha.afastamentos = rows.map((a) => ({ tipo: a.tipo, inicio: a.inicio, fim: a.fim, ...(comMotivo ? { motivo: a.motivo, boletim: a.boletim } : {}) }));
  }

  if (blocos.has('dados_da_escala')) ficha.dadosDaEscala = { motorista: m.motorista, cnh: [...m.cnh].sort(), voluntarioPjes: m.voluntario_pjes };
  if (blocos.has('comportamento')) ficha.comportamento = { comportamento: m.comportamento, boletim: m.comportamento_boletim };
  return ficha;
}

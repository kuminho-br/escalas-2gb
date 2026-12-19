// O histórico dos documentos em PDF gerados pelo servidor (6.161): guardar cada documento e listá-lo. Desde a 6.229 o PDF é a foto do que quem confecciona via, inclusive a prévia: a lista é a da
// escala e do mês, de quem abre aquela escala (a regra de `visibilidade.ts`), ou a do dia, de toda conta que abre o Efetivo do dia (a prévia que o PDF leva não pede conferência), e cada PDF leva
// "desatualizado" quando a escala mudou depois da hora em que ele foi gerado. A lista da unidade com os 20 mais novos (`historicoDaUnidade`) segue só para a busca da tela inicial (6.102.8), com
// os documentos que a conta abre. O documento em prévia guarda as escalas em prévia que ele leva (com o mês e se é a dos oficiais).
import { somarMeses, type DocumentoDaBusca, type DocumentoNoHistorico, type EstadoDoMes } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { somarDias } from '../datas.ts';
import { visibilidadeDoMes } from '../escala/visibilidade.ts';

export type DocumentoParaGuardar = {
  documento: 'escala_publicada' | 'escala_executada' | 'efetivo_dia';
  unidadeId: string;
  escalaId: string | null;
  /** o dia 1 do mês (a escala do mês) ou o dia de serviço (o efetivo do dia), 'aaaa-mm-dd' */
  referencia: string;
  previa: boolean;
  titulo: string;
  pdf: Uint8Array;
  /** o usuário que gerou */
  geradoPor: string;
  /** a hora do documento (6.161.4): a mesma que o rodapé do PDF mostra; a rota passa o relógio dela */
  geradoEm: Date;
  /** as escalas em prévia que o documento leva; vazio no documento publicado */
  previas: PreviaDoDocumento[];
};

/** Uma escala em prévia que o documento leva, no mês da alocação. */
export type PreviaDoDocumento = { escalaId: string; mes: string; oficiais: boolean };

/** Quantos documentos o histórico mostra. */
const NO_HISTORICO = 20;
/** Quantos documentos o histórico lê de cada vez, até juntar os que aparecem (6.161.4). */
const LOTE = 100;

export async function guardarDocumento(c: Consulta, d: DocumentoParaGuardar): Promise<{ id: string; geradoEm: string }> {
  const { rows } = await c.query<{ id: string; gerado_em: Date }>(
    `insert into documento_gerado (documento, unidade_id, escala_id, referencia, previa, titulo, pdf, gerado_por, previas, gerado_em)
     values ($1, $2, $3, $4::date, $5, $6, $7, $8, $9::jsonb, $10::timestamptz) returning id, gerado_em`,
    [d.documento, d.unidadeId, d.escalaId, d.referencia, d.previa, d.titulo, Buffer.from(d.pdf), d.geradoPor, JSON.stringify(d.previas), d.geradoEm.toISOString()],
  );
  return { id: rows[0]!.id, geradoEm: new Date(rows[0]!.gerado_em).toISOString() };
}

type Linha = {
  id: string; documento: 'escala_publicada' | 'escala_executada' | 'efetivo_dia'; unidade_id: string; escala_id: string | null; referencia: string; previa: boolean; titulo: string; gerado_em: Date;
  posto: string | null; nome_guerra: string | null; nome_da_conta: string | null; previas: PreviaDoDocumento[];
};

const SELECIONAR = `select d.id, d.documento, d.unidade_id, d.escala_id, to_char(d.referencia, 'YYYY-MM-DD') as referencia, d.previa, d.titulo, d.gerado_em, d.previas,
                           p.sigla as posto, m.nome_guerra, u.nome as nome_da_conta
                      from documento_gerado d
                      left join usuario u on u.id = d.gerado_por
                      left join militar m on m.id = u.militar_id
                      left join posto_grad p on p.id = m.posto_grad_id`;

/** Uma escala num mês e numa unidade: o que `podeVerEscala` decide. */
type Par = { escalaId: string; mes: string; unidadeId: string };
const chaveDoPar = (p: Par) => `${p.escalaId.toLowerCase()}|${p.mes}|${p.unidadeId.toLowerCase()}`;

/** As escalas que a conta precisa abrir para abrir o documento: a dele (a escala do mês); nenhuma no do dia, que é a foto de quem o gerou e abre para toda conta (RN-118); null se nunca abre. */
function paresDoDocumento(l: Linha): Par[] | null {
  if (l.documento === 'efetivo_dia') return [];
  return l.escala_id ? [{ escalaId: l.escala_id, mes: l.referencia.slice(0, 7), unidadeId: l.unidade_id }] : null;
}

/**
 * A conferência de quem abre o quê, para uma conta (6.229). A conta abre o documento da escala se abre aquela escala, no mês e na unidade dele (a regra de `podeVerEscala`); o do dia abre para toda
 * conta, com a prévia que ele leva, inclusive a dos oficiais: o PDF é a foto do que quem o gerou via (RN-118, decisão de 16/12/2026).
 * Para não fazer consultas por documento: os estados de todos os pares ainda não decididos vêm numa consulta só, uma `visibilidadeDoMes` serve a todas as escalas do mês, e a regra só roda para a escala
 * em rascunho ou em prévia (a publicada, a retificada e a remessada abrem para toda conta). A resposta de cada par fica guardada para as chamadas seguintes (os lotes da busca).
 */
function conferencia(c: Consulta, usuarioId: string): (linhas: Linha[]) => Promise<Set<string>> {
  const decididos = new Map<string, boolean>();
  const porMes = new Map<string, ReturnType<typeof visibilidadeDoMes>>();
  return async (linhas) => {
    const novos = new Map<string, Par>();
    for (const l of linhas) for (const p of paresDoDocumento(l) ?? []) if (!decididos.has(chaveDoPar(p))) novos.set(chaveDoPar(p), p);
    if (novos.size) {
      const pares = [...novos.values()];
      const { rows } = await c.query<{ i: string; oficiais: boolean | null; estado: EstadoDoMes['estado'] | null }>(
        `select x.i, (e.distribuicao <> 'pre_escala') as oficiais, k.estado
           from unnest($1::uuid[], $2::text[], $3::uuid[]) with ordinality as x(escala_id, mes, unidade_id, i)
           left join escala e on e.id = x.escala_id
           left join escala_estado k on k.escala_id = x.escala_id and k.unidade_id = x.unidade_id and k.mes = (x.mes || '-01')::date`,
        [pares.map((p) => p.escalaId), pares.map((p) => p.mes), pares.map((p) => p.unidadeId)],
      );
      for (const r of rows) {
        const p = pares[Number(r.i) - 1]!;
        // a escala que não existe não abre; a sem linha de estado é rascunho
        if (r.oficiais === null) {
          decididos.set(chaveDoPar(p), false);
          continue;
        }
        if (!porMes.has(p.mes)) porMes.set(p.mes, visibilidadeDoMes(c, usuarioId, p.mes));
        decididos.set(chaveDoPar(p), await porMes.get(p.mes)!({ id: p.escalaId, unidadeId: p.unidadeId, dosOficiais: r.oficiais, estado: r.estado ?? 'rascunho' }));
      }
    }
    return new Set(linhas.filter((l) => paresDoDocumento(l)?.every((p) => decididos.get(chaveDoPar(p)) === true)).map((l) => l.id));
  };
}

const paraABusca = (l: Linha): DocumentoDaBusca => ({
  id: l.id,
  tipo: l.documento === 'escala_publicada' ? 'escala_do_mes' : l.documento === 'escala_executada' ? 'escala_executada' : 'efetivo_do_dia',
  titulo: l.titulo,
  referencia: l.referencia,
  previa: l.previa,
  geradoEm: new Date(l.gerado_em).toISOString(),
  por: l.nome_guerra ? `${l.posto ?? ''} ${l.nome_guerra}`.trim() : (l.nome_da_conta ?? ''),
});

/**
 * Os documentos mais novos da unidade que a conta abre, do mais novo para o mais velho. Lê em lotes de 100 até juntar os 20 que aparecem ou acabarem os documentos (6.161.4): os de escalas que a
 * conta não abre ficam de fora, e muitos deles, mais novos, não escondem o documento que ela abre.
 */
export async function historicoDaUnidade(c: Consulta, usuarioId: string, unidadeId: string): Promise<DocumentoDaBusca[]> {
  const abrem = conferencia(c, usuarioId);
  const vistos: DocumentoDaBusca[] = [];
  for (let lidos = 0; vistos.length < NO_HISTORICO; lidos += LOTE) {
    const { rows } = await c.query<Linha>(`${SELECIONAR} where d.unidade_id = $1 and d.pdf is not null order by d.gerado_em desc, d.id desc limit $2 offset $3`, [unidadeId, LOTE, lidos]);
    const abertos = await abrem(rows);
    for (const l of rows) {
      if (vistos.length === NO_HISTORICO) break;
      if (abertos.has(l.id)) vistos.push(paraABusca(l));
    }
    if (rows.length < LOTE) break;
  }
  return vistos;
}

/**
 * Um documento para abrir: o PDF e o que o nome do arquivo precisa; null se não existe ou se a conta não abre aquela escala. O PDF é a foto do que quem o gerou via (a prévia inclusive, 6.229): o do mês
 * abre para quem abre a escala, no mês e na unidade dele, e o do dia, para toda conta.
 */
export async function documentoParaAbrir(c: Consulta, usuarioId: string, id: string): Promise<{ documento: DocumentoDaBusca; unidadeId: string; escalaId: string | null; pdf: Uint8Array<ArrayBuffer> } | null> {
  const l = (await c.query<Linha & { pdf: Uint8Array | null }>(`${SELECIONAR.replace('select d.id,', 'select d.pdf, d.id,')} where d.id = $1`, [id])).rows[0];
  if (!l?.pdf) return null;
  if (!(await conferencia(c, usuarioId)([l])).has(l.id)) return null;
  return { documento: paraABusca(l), unidadeId: l.unidade_id, escalaId: l.escala_id, pdf: new Uint8Array(l.pdf) };
}

/** O que a lista olha para dizer se a escala mudou: a escala e o mês na unidade do mês, ou o dia de serviço na unidade (só nela: o Efetivo do dia lê as alocações da unidade). */
/** `arvore` (6.257): o PDF de várias unidades junta as de baixo da unidade do registro: qualquer mudança em qualquer unidade da subárvore conta (às vezes marca sem precisar, mas nunca deixa um PDF velho passar como novo). */
export type Alvo = { tipo: 'escala'; escalaId: string; unidadeId: string; mes: string } | { tipo: 'dia'; unidadeId: string; dia: string; arvore?: boolean };

/**
 * A hora da última mudança que toca o alvo depois de `desde`, ou null. UMA consulta, para todos os PDFs da lista (nunca uma por PDF): lê a `auditoria` pelo índice `(unidade_id, em)`, nas unidades
 * do alvo e nas de cima (o acúmulo e a permuta guardam a unidade da dona da escala), com `em` depois do PDF mais antigo da lista. O que conta, no mês (ou no dia, em qualquer escala):
 * - a alocação (a escala e a unidade do mês) e o estado do mês (a passagem de prévia a publicada ou retificada; a passagem para "remessada" e o desfazer da remessa não contam, 6.273: nenhuma muda a escala);
 * - o acúmulo, pela alocação dele;
 * - a permuta autorizada (antes ou depois da mudança) com um item numa alocação do alvo;
 * - o afastamento que toca o mês ou o dia, de quem está escalado nela no mês (ou na unidade, no dia);
 * - no dia, a meta do dia da unidade (as guarnições ativadas), só daquele dia: a linha `meta_dia` e os itens dela.
 * O Efetivo do dia lê de D-1 a D+1 (quem decide o dia é `diaDoServico`, 6.202): o recorte do dia é esse, e o estado vale nos meses dele; um falso positivo na borda é aceito. O `antes` e o `depois`
 * da auditoria trazem a linha inteira em jsonb: as datas são texto 'aaaa-mm-dd', e a comparação de texto vale como a de datas.
 */
export function consultaDaUltimaMudanca(alvo: Alvo, desde: Date): { sql: string; parametros: unknown[] } {
  const de = alvo.tipo === 'escala' ? `${alvo.mes}-01` : somarDias(alvo.dia, -1);
  const ate = alvo.tipo === 'escala' ? `${somarMeses(alvo.mes, 1)}-01` : somarDias(alvo.dia, 2);
  // os meses do recorte (o do mês; no dia, os de D-1, D e D+1: na virada do mês são dois)
  const meses = alvo.tipo === 'escala' ? [de] : [...new Set([de, alvo.dia, somarDias(alvo.dia, 1)].map((x) => `${x.slice(0, 7)}-01`))];
  const diaDaMeta = alvo.tipo === 'dia' ? alvo.dia : null;
  const escala = alvo.tipo === 'escala' ? alvo.escalaId : null;
  const DE = '$3::text';
  const ATE = '$4::text';
  const ESCALA = '$6::uuid';
  // 6.257: o PDF de várias unidades olha a subárvore da unidade do registro (ela e as de baixo); o de uma unidade só, ela
  const naArvore = alvo.tipo === 'dia' && alvo.arvore === true;
  const naUnidade = (coluna: string) => (naArvore ? `${coluna} = any(array(select id from arv))` : `${coluna} = $2::uuid`);
  const ambos = (f: (x: string) => string) => `(${f('a.antes')} or ${f('a.depois')})`;
  const linha = 'coalesce(a.depois, a.antes)';
  const daEscala = (coluna: string) => `(${ESCALA} is null or ${coluna} = ${ESCALA})`;
  const alocacaoDoAlvo = (militar: string) =>
    `exists (select 1 from alocacao al where ${militar} and ${naUnidade('al.unidade_id')} and al.data >= ${DE}::date and al.data < ${ATE}::date and ${daEscala('al.escala_id')})`;
  // duas subconsultas, para o planejador usar um índice em cada uma (um OR com subconsulta não usa nenhum): as tabelas da unidade, pelo índice (unidade_id, em), e o afastamento, que não tem
  // unidade da escala, pelo prefixo `tabela` do índice (tabela, registro_id). Uma data nula não conta: `greatest` ignora o que não achou
  const sql = `with rel as (
       select u.id from unidade u join unidade p on p.id = $2::uuid where u.caminho @> p.caminho or p.caminho @> u.caminho
     )${naArvore ? `, arv as (
       select u.id from unidade u join unidade p on p.id = $2::uuid where u.caminho <@ p.caminho
     )` : ''}
     select greatest(
       (select max(a.em) from auditoria a
         where a.unidade_id = any(array(select id from rel)) and a.em > $1::timestamptz and (
           (a.tabela = 'alocacao' and ${ambos((x) => `(${naUnidade(`(${x}->>'unidade_id')::uuid`)} and ${x}->>'data' >= ${DE} and ${x}->>'data' < ${ATE} and (${ESCALA} is null or (${x}->>'escala_id')::uuid = ${ESCALA}))`)})
           or (a.tabela = 'escala_estado' and coalesce(a.antes->>'estado', '') <> 'remessada' and coalesce(a.depois->>'estado', '') <> 'remessada'
               and ${ambos((x) => `(${naUnidade(`(${x}->>'unidade_id')::uuid`)} and ${x}->>'mes' = any($5::text[]) and (${ESCALA} is null or (${x}->>'escala_id')::uuid = ${ESCALA}))`)})
           or (a.tabela = 'alocacao_acumulo' and ${alocacaoDoAlvo(`al.id = (${linha}->>'alocacao_id')::uuid`)})
           or (a.tabela = 'permuta' and (a.antes->>'situacao' = 'autorizada' or a.depois->>'situacao' = 'autorizada')
               and exists (select 1 from permuta_item i where i.permuta_id = (${linha}->>'id')::uuid and ${alocacaoDoAlvo('al.id = i.alocacao_id')}))
           or ($7::text is not null and a.tabela = 'meta_dia' and ${ambos((x) => `(${naUnidade(`(${x}->>'unidade_id')::uuid`)} and ${x}->>'data' = $7::text)`)})
           or ($7::text is not null and a.tabela = 'meta_dia_item' and exists (select 1 from meta_dia m where m.id = (${linha}->>'meta_dia_id')::uuid and ${naUnidade('m.unidade_id')} and m.data = $7::date))
         )),
       (select max(a.em) from auditoria a
         where a.tabela = 'afastamento' and a.em > $1::timestamptz
           and ${ambos((x) => `(${x}->>'inicio' < ${ATE} and ${x}->>'fim' >= ${DE})`)}
           and ${alocacaoDoAlvo(`al.militar_id = (${linha}->>'militar_id')::uuid`)})
     ) as em`;
  return { sql, parametros: [desde.toISOString(), alvo.unidadeId, de, ate, meses, escala, diaDaMeta] };
}

async function ultimaMudanca(c: Consulta, alvo: Alvo, desde: Date): Promise<Date | null> {
  const { sql, parametros } = consultaDaUltimaMudanca(alvo, desde);
  const { rows } = await c.query<{ em: Date | null }>(sql, parametros);
  return rows[0]?.em ? new Date(rows[0].em) : null;
}

/**
 * A lista de PDFs do alvo, do mais novo ao mais velho, sem limite, cada um com "desatualizado": 2 consultas, quantos PDFs houver. A conta já foi conferida pela rota.
 */
async function listar(c: Consulta, alvo: Alvo, onde: string, parametros: unknown[]): Promise<DocumentoNoHistorico[]> {
  const rows = (await c.query<Linha>(`${SELECIONAR} where ${onde} and d.pdf is not null order by d.gerado_em desc, d.id desc`, parametros)).rows;
  if (!rows.length) return [];
  // 6.257: o PDF de várias unidades olha a subárvore (uma segunda consulta, só quando a lista tem algum; nunca uma por PDF); os de uma unidade, a regra de sempre
  const deVarias = (l: Linha) => alvo.tipo === 'dia' && ehDeVariasUnidades(l);
  const mudou = new Map<boolean, Date | null>();
  for (const varias of [false, true]) {
    const dele = rows.filter((l) => deVarias(l) === varias);
    if (!dele.length) continue;
    const maisAntigo = dele.reduce((m, l) => (new Date(l.gerado_em) < m ? new Date(l.gerado_em) : m), new Date(dele[0]!.gerado_em));
    mudou.set(varias, await ultimaMudanca(c, varias && alvo.tipo === 'dia' ? { ...alvo, arvore: true } : alvo, maisAntigo));
  }
  return rows.map((l) => {
    const m = mudou.get(deVarias(l)) ?? null;
    return { ...paraABusca(l), desatualizado: m !== null && m > new Date(l.gerado_em) };
  });
}

/** O PDF do efetivo do dia que juntou várias unidades (6.255): o título termina em "(N unidades)" ("(1 unidade)"). A lista o reconhece por aqui, sem coluna nova. */
export const ehDeVariasUnidades = (l: { titulo: string }) => / \(\d+ unidades?\)$/.test(l.titulo);

/** Os PDFs da escala no mês, na unidade do mês, do mais novo ao mais velho, com "desatualizado" (6.229). A conta já foi conferida por `podeVerEscala`. */
export function documentosDaEscala(c: Consulta, { escalaId, unidadeId, mes }: { escalaId: string; unidadeId: string; mes: string }): Promise<DocumentoNoHistorico[]> {
  return listar(c, { tipo: 'escala', escalaId, unidadeId, mes }, "d.documento in ('escala_publicada', 'escala_executada') and d.escala_id = $1 and d.unidade_id = $2 and d.referencia = $3::date", [escalaId, unidadeId, `${mes}-01`]);
}

/** Os PDFs do efetivo do dia da unidade, do mais novo ao mais velho, com "desatualizado" (6.229): abrem para toda conta, com a prévia que levam. */
export function documentosDoDia(c: Consulta, { unidadeId, dia }: { unidadeId: string; dia: string }): Promise<DocumentoNoHistorico[]> {
  return listar(c, { tipo: 'dia', unidadeId, dia }, "d.documento = 'efetivo_dia' and d.unidade_id = $1 and d.referencia = $2::date", [unidadeId, dia]);
}

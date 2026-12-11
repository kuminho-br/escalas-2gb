// O histórico dos documentos em PDF gerados pelo servidor (6.161): guardar cada documento e listar os da unidade que a conta pode ver. O documento em prévia guarda as escalas em prévia que ele
// leva (com o mês e se é a dos oficiais), e só quem vê cada uma delas, pela regra de `visibilidade.ts`, o vê no histórico e o abre.
import type { DocumentoNoHistorico } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { visibilidadeDoMes } from '../escala/visibilidade.ts';

export type DocumentoParaGuardar = {
  documento: 'escala_publicada' | 'efetivo_dia';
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
  id: string; documento: 'escala_publicada' | 'efetivo_dia'; unidade_id: string; escala_id: string | null; referencia: string; previa: boolean; titulo: string; gerado_em: Date;
  posto: string | null; nome_guerra: string | null; nome_da_conta: string | null; previas: PreviaDoDocumento[];
};

const SELECIONAR = `select d.id, d.documento, d.unidade_id, d.escala_id, to_char(d.referencia, 'YYYY-MM-DD') as referencia, d.previa, d.titulo, d.gerado_em, d.previas,
                           p.sigla as posto, m.nome_guerra, u.nome as nome_da_conta
                      from documento_gerado d
                      left join usuario u on u.id = d.gerado_por
                      left join militar m on m.id = u.militar_id
                      left join posto_grad p on p.id = m.posto_grad_id`;

/**
 * A conta vê o documento? O que não é prévia, toda conta; a prévia, quem vê cada escala em prévia que ele leva, no mês dela e na unidade do documento. O documento em prévia sem a lista
 * (não deveria existir) fica só para quem lê a unidade pelo nível de acesso.
 */
async function podeVer(c: Consulta, usuarioId: string, l: Linha, regras: Map<string, ReturnType<typeof visibilidadeDoMes>>): Promise<boolean> {
  if (!l.previa) return true;
  const regra = (mes: string) => {
    if (!regras.has(mes)) regras.set(mes, visibilidadeDoMes(c, usuarioId, mes));
    return regras.get(mes)!;
  };
  const previas = l.previas ?? [];
  if (!previas.length) return regra(l.referencia.slice(0, 7))({ id: l.id, unidadeId: l.unidade_id, dosOficiais: true, estado: 'rascunho' });
  for (const p of previas) if (!(await regra(p.mes)({ id: p.escalaId, unidadeId: l.unidade_id, dosOficiais: p.oficiais, estado: 'previa' }))) return false;
  return true;
}

const noHistorico = (l: Linha): DocumentoNoHistorico => ({
  id: l.id,
  tipo: l.documento === 'escala_publicada' ? 'escala_do_mes' : 'efetivo_do_dia',
  titulo: l.titulo,
  referencia: l.referencia,
  previa: l.previa,
  geradoEm: new Date(l.gerado_em).toISOString(),
  por: l.nome_guerra ? `${l.posto ?? ''} ${l.nome_guerra}`.trim() : (l.nome_da_conta ?? ''),
});

/**
 * Os documentos mais novos da unidade que a conta pode ver, do mais novo para o mais velho. Lê em lotes de 100 até juntar os 20 que aparecem ou acabarem os documentos (6.161.4): as prévias que
 * a conta não vê ficam de fora, e muitas delas, mais novas, não escondem o documento que ela vê.
 */
export async function historicoDaUnidade(c: Consulta, usuarioId: string, unidadeId: string): Promise<DocumentoNoHistorico[]> {
  const regras = new Map<string, ReturnType<typeof visibilidadeDoMes>>();
  const vistos: DocumentoNoHistorico[] = [];
  for (let lidos = 0; vistos.length < NO_HISTORICO; lidos += LOTE) {
    const { rows } = await c.query<Linha>(`${SELECIONAR} where d.unidade_id = $1 and d.pdf is not null order by d.gerado_em desc, d.id desc limit $2 offset $3`, [unidadeId, LOTE, lidos]);
    for (const l of rows) {
      if (vistos.length === NO_HISTORICO) break;
      if (await podeVer(c, usuarioId, l, regras)) vistos.push(noHistorico(l));
    }
    if (rows.length < LOTE) break;
  }
  return vistos;
}

/** Um documento para abrir: o PDF e o que o nome do arquivo precisa; null se não existe ou se a conta não o vê. */
export async function documentoParaAbrir(c: Consulta, usuarioId: string, id: string): Promise<{ documento: DocumentoNoHistorico; unidadeId: string; escalaId: string | null; pdf: Uint8Array<ArrayBuffer> } | null> {
  const l = (await c.query<Linha & { pdf: Uint8Array | null }>(`${SELECIONAR.replace('select d.id,', 'select d.pdf, d.id,')} where d.id = $1`, [id])).rows[0];
  if (!l?.pdf || !(await podeVer(c, usuarioId, l, new Map()))) return null;
  return { documento: noHistorico(l), unidadeId: l.unidade_id, escalaId: l.escala_id, pdf: new Uint8Array(l.pdf) };
}

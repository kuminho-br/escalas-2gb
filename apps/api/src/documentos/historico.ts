// O histórico dos documentos em PDF gerados pelo servidor (6.161): guardar cada documento e listar os da unidade que a conta pode ver. A prévia só aparece para quem veria a prévia: na escala
// do mês, pela regra da escala (`visibilidade.ts`); no efetivo do dia, para quem lê a unidade pelo nível de acesso ou está lotado nela ou abaixo (o documento não diz de quais escalas é a prévia).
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
};

/** Quantos documentos o histórico mostra. */
const NO_HISTORICO = 20;
/** Um id que não é de escala nenhuma: a prévia do efetivo do dia não vem de uma escala só, e quem está escalado numa delas não ganha por isso o documento inteiro. */
const NENHUMA_ESCALA = '00000000-0000-0000-0000-000000000000';

export async function guardarDocumento(c: Consulta, d: DocumentoParaGuardar): Promise<{ id: string; geradoEm: string }> {
  const { rows } = await c.query<{ id: string; gerado_em: Date }>(
    `insert into documento_gerado (documento, unidade_id, escala_id, referencia, previa, titulo, pdf, gerado_por)
     values ($1, $2, $3, $4::date, $5, $6, $7, $8) returning id, gerado_em`,
    [d.documento, d.unidadeId, d.escalaId, d.referencia, d.previa, d.titulo, Buffer.from(d.pdf), d.geradoPor],
  );
  return { id: rows[0]!.id, geradoEm: new Date(rows[0]!.gerado_em).toISOString() };
}

type Linha = {
  id: string; documento: 'escala_publicada' | 'efetivo_dia'; unidade_id: string; escala_id: string | null; referencia: string; previa: boolean; titulo: string; gerado_em: Date;
  oficiais: boolean; posto: string | null; nome_guerra: string | null; nome_da_conta: string | null;
};

const SELECIONAR = `select d.id, d.documento, d.unidade_id, d.escala_id, to_char(d.referencia, 'YYYY-MM-DD') as referencia, d.previa, d.titulo, d.gerado_em,
                           coalesce(e.distribuicao <> 'pre_escala', false) as oficiais, p.sigla as posto, m.nome_guerra, u.nome as nome_da_conta
                      from documento_gerado d
                      left join escala e on e.id = d.escala_id
                      left join usuario u on u.id = d.gerado_por
                      left join militar m on m.id = u.militar_id
                      left join posto_grad p on p.id = m.posto_grad_id`;

/** A conta vê o documento? O que não é prévia, toda conta; a prévia, quem veria a prévia daquele mês na unidade. */
async function podeVer(c: Consulta, usuarioId: string, l: Linha, regras: Map<string, ReturnType<typeof visibilidadeDoMes>>): Promise<boolean> {
  if (!l.previa) return true;
  const mes = l.referencia.slice(0, 7);
  if (!regras.has(mes)) regras.set(mes, visibilidadeDoMes(c, usuarioId, mes));
  const regra = regras.get(mes)!;
  return regra({ id: l.escala_id ?? NENHUMA_ESCALA, unidadeId: l.unidade_id, dosOficiais: l.oficiais, estado: 'previa' });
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

/** Os documentos mais novos da unidade que a conta pode ver, do mais novo para o mais velho. */
export async function historicoDaUnidade(c: Consulta, usuarioId: string, unidadeId: string): Promise<DocumentoNoHistorico[]> {
  // lê um pouco além dos que aparecem: as prévias que a conta não vê ficam de fora
  const { rows } = await c.query<Linha>(`${SELECIONAR} where d.unidade_id = $1 and d.pdf is not null order by d.gerado_em desc limit $2`, [unidadeId, NO_HISTORICO * 5]);
  const regras = new Map<string, ReturnType<typeof visibilidadeDoMes>>();
  const vistos: DocumentoNoHistorico[] = [];
  for (const l of rows) {
    if (vistos.length === NO_HISTORICO) break;
    if (await podeVer(c, usuarioId, l, regras)) vistos.push(noHistorico(l));
  }
  return vistos;
}

/** Um documento para abrir: o PDF e o que o nome do arquivo precisa; null se não existe ou se a conta não o vê. */
export async function documentoParaAbrir(c: Consulta, usuarioId: string, id: string): Promise<{ documento: DocumentoNoHistorico; unidadeId: string; escalaId: string | null; pdf: Uint8Array<ArrayBuffer> } | null> {
  const l = (await c.query<Linha & { pdf: Uint8Array | null }>(`${SELECIONAR.replace('select d.id,', 'select d.pdf, d.id,')} where d.id = $1`, [id])).rows[0];
  if (!l?.pdf || !(await podeVer(c, usuarioId, l, new Map()))) return null;
  return { documento: noHistorico(l), unidadeId: l.unidade_id, escalaId: l.escala_id, pdf: new Uint8Array(l.pdf) };
}

// Quem é quem na enquete (6.122): quem vota, quem pode ser votado e quem acompanha. São consultas sobre o rastreio de hoje (Recife), sem tabela: votam os militares do QBMG lotados na unidade da
// enquete ou abaixo (e, com a opção `oficiais_votam` da enquete, também os QOC e QOA, 6.123); pode ser votado só o QBMG, da jornada da categoria; acompanham os QOC e QOA da árvore (com a opção ligada,
// depois de votar, ou com a enquete encerrada). Só entra quem está numa situação em que pode ser escalado (`situacao_militar.escalavel`, 6.123): reserva, agregado e adido não votam, não são votados e
// não acompanham; quem já votou e saiu continua contado em "votaram" (`participacao`, em apuracao.ts). A enquete de teste só tem militares de teste, e a real, só os outros.
import type { CategoriaDaEnquete, PessoaDaEnquete, SituacaoDaConta } from 'contratos';
import { compararAntiguidade, ehOficialPeloQuadro, QUADRO_DE_PRACA, type Militar } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { ordemDaArvore } from '../arvore.ts';
import { QUADRO_DE_PRACA_EM_SQL, QUADROS_DE_OFICIAL_EM_SQL } from '../escala/quadros-da-escala.ts';

export type LinhaDaEnquete = { id: string; titulo: string; unidadeId: string; abreEm: Date; fechaEm: Date; deTeste: boolean; oficiaisVotam: boolean };
export type Papel = 'votante' | 'oficial';
export type Lotado = { militarId: string; unidadeId: string };

/** Quanto tempo a enquete encerrada ainda aparece (decisão leve 7). */
const DIAS_DEPOIS_DE_ENCERRADA = 30;

const doDia = (r: string, p: number) => `${r}.desde <= $${p}::date and (${r}.ate is null or ${r}.ate >= $${p}::date)`;
/**
 * O rastreio `r` do dia (`$hoje`), de um quadro dos `quadros`, numa situação em que o militar pode ser escalado (a reserva, o agregado e o adido ficam de fora: 6.123, como em `0030_oficiais_participantes.sql`),
 * numa unidade da árvore da unidade `$arvore`.
 */
const lotadoNaArvore = (arvore: number, hoje: number, quadros: string) =>
  `rastreio r join quadro q on q.id = r.quadro_id and q.sigla in (${quadros}) join situacao_militar sm on sm.id = r.situacao_id and sm.escalavel join unidade lu on lu.id = r.unidade_id join unidade eu on eu.id = $${arvore} and eu.caminho @> lu.caminho and ${doDia('r', hoje)}`;
const QBMG = QUADRO_DE_PRACA_EM_SQL;
const OFICIAIS = QUADROS_DE_OFICIAL_EM_SQL;

type Bruta = { id: string; titulo: string; unidade_id: string; abre_em: Date; fecha_em: Date; de_teste: boolean; oficiais_votam: boolean };
const daBruta = (x: Bruta): LinhaDaEnquete => ({ id: x.id, titulo: x.titulo, unidadeId: x.unidade_id, abreEm: new Date(x.abre_em), fechaEm: new Date(x.fecha_em), deTeste: x.de_teste, oficiaisVotam: x.oficiais_votam });
const COLUNAS = 'e.id, e.titulo, e.unidade_id, e.abre_em, e.fecha_em, e.de_teste, e.oficiais_votam';

/** Todas as enquetes, da abertura mais recente para trás, com a sigla da unidade (o cadastro). */
export async function todasAsEnquetes(c: Consulta, id: string | null = null): Promise<(LinhaDaEnquete & { unidadeSigla: string })[]> {
  const { rows } = await c.query<Bruta & { sigla: string }>(
    `select ${COLUNAS}, u.sigla from enquete e join unidade u on u.id = e.unidade_id where $1::uuid is null or e.id = $1 order by e.abre_em desc, e.criada_em desc`,
    [id],
  );
  return rows.map((x) => ({ ...daBruta(x), unidadeSigla: x.sigla }));
}

export async function enquetePorId(c: Consulta, id: string): Promise<LinhaDaEnquete | null> {
  const x = (await c.query<Bruta>(`select ${COLUNAS} from enquete e where e.id = $1`, [id])).rows[0];
  return x ? daBruta(x) : null;
}

/**
 * A enquete da pessoa: a da árvore em que ela está lotada hoje, já aberta e encerrada há no máximo 30 dias; com várias, uma aberta vale mais que uma encerrada, e entre iguais a de abertura mais
 * recente. O papel sai do quadro do rastreio de hoje (QBMG vota; QOC e QOA acompanham); outro quadro, ou nenhum, não vê. Com a opção `oficiais_votam` da enquete (6.123), o oficial é "votante" enquanto não
 * votou e a enquete não encerrou (a carta do voto pendente); depois do voto, ou encerrada, é "oficial" (a carta do acompanhamento).
 */
export async function enqueteDaPessoa(c: Consulta, usuarioId: string, agora: Date, hoje: string): Promise<{ enquete: LinhaDaEnquete; papel: Papel } | null> {
  const x = (
    await c.query<Bruta & { quadro: string; votou: boolean }>(
      `select ${COLUNAS}, q.sigla as quadro, exists (select 1 from enquete_voto v where v.enquete_id = e.id and v.votante_id = m.id) as votou
         from usuario u join militar m on m.id = u.militar_id join rastreio r on r.militar_id = m.id and ${doDia('r', 2)}
         join quadro q on q.id = r.quadro_id and q.sigla in (${QBMG}, ${OFICIAIS})
         join situacao_militar sm on sm.id = r.situacao_id and sm.escalavel
         join unidade lu on lu.id = r.unidade_id join unidade eu on eu.caminho @> lu.caminho
         join enquete e on e.unidade_id = eu.id and e.de_teste = m.de_teste
        where u.id = $1 and e.abre_em <= $3::timestamptz and e.fecha_em > $3::timestamptz - interval '${DIAS_DEPOIS_DE_ENCERRADA} days'
        order by (e.fecha_em > $3::timestamptz) desc, e.abre_em desc, e.criada_em desc
        limit 1`,
      [usuarioId, hoje, agora.toISOString()],
    )
  ).rows[0];
  if (!x) return null;
  const enquete = daBruta(x);
  const oficialQueVota = ehOficialPeloQuadro(x.quadro) && enquete.oficiaisVotam && !x.votou && agora < enquete.fechaEm;
  return { enquete, papel: x.quadro === QUADRO_DE_PRACA || oficialQueVota ? 'votante' : 'oficial' };
}

async function lotadosDaArvore(c: Consulta, enquete: LinhaDaEnquete, hoje: string, jornada: string | null, quadros: string): Promise<Lotado[]> {
  const { rows } = await c.query<{ militar_id: string; unidade_id: string }>(
    `select r.militar_id, r.unidade_id from ${lotadoNaArvore(1, 2, quadros)} join militar m on m.id = r.militar_id and m.de_teste = $3
      where $4::text is null or r.jornada = $4`,
    [enquete.unidadeId, hoje, enquete.deTeste, jornada],
  );
  return rows.map((x) => ({ militarId: x.militar_id, unidadeId: x.unidade_id }));
}

/** Quem vota: o QBMG lotado hoje na árvore da enquete e, quando a enquete deixa (6.123), os QOC e QOA também. */
export const votantes = (c: Consulta, enquete: LinhaDaEnquete, hoje: string) => lotadosDaArvore(c, enquete, hoje, null, enquete.oficiaisVotam ? `${QBMG}, ${OFICIAIS}` : QBMG);

/** Quem pode ser votado na categoria: os votantes da jornada dela (a pessoa é tirada da própria lista por quem pergunta). */
export const candidatos = (c: Consulta, enquete: LinhaDaEnquete, categoria: Pick<CategoriaDaEnquete, 'jornada'>, hoje: string) => lotadosDaArvore(c, enquete, hoje, categoria.jornada, QBMG);

/** A conta é de um oficial (QOC ou QOA) lotado hoje na árvore da enquete, do mesmo lado (teste ou real)? */
export async function ehOficialDa(c: Consulta, enquete: LinhaDaEnquete, usuarioId: string, hoje: string): Promise<boolean> {
  const { rows } = await c.query(
    `select 1 from ${lotadoNaArvore(1, 2, OFICIAIS)} join militar m on m.id = r.militar_id and m.de_teste = $3 join usuario u on u.militar_id = m.id where u.id = $4`,
    [enquete.unidadeId, hoje, enquete.deTeste, usuarioId],
  );
  return rows.length > 0;
}

export async function categoriasDa(c: Consulta, enqueteId: string): Promise<CategoriaDaEnquete[]> {
  return (await c.query<CategoriaDaEnquete>('select id, nome, ordem, jornada, arte from enquete_categoria where enquete_id = $1 order by ordem', [enqueteId])).rows;
}

/** O militar da conta e o sexo da ficha. */
export async function militarDaConta(c: Consulta, usuarioId: string): Promise<{ id: string; sexo: 'M' | 'F' | null } | null> {
  return (await c.query<{ id: string; sexo: 'M' | 'F' | null }>('select m.id, m.sexo from usuario u join militar m on m.id = u.militar_id where u.id = $1', [usuarioId])).rows[0] ?? null;
}

/** Cada militar como a enquete o mostra: o posto sem " BM", o nome de guerra e o rótulo da lotação de hoje (sem lotação hoje, o da mais recente). */
export async function pessoas(c: Consulta, militarIds: string[], hoje: string): Promise<Map<string, PessoaDaEnquete>> {
  const ids = [...new Set(militarIds)];
  if (!ids.length) return new Map();
  const { rows } = await c.query<{ id: string; posto: string; nome_guerra: string; unidade_id: string | null }>(
    `select m.id, regexp_replace(p.sigla, ' BM$', '') as posto, m.nome_guerra,
            (select r.unidade_id from rastreio r where r.militar_id = m.id order by (${doDia('r', 2)}) desc, r.desde desc limit 1) as unidade_id
       from militar m join posto_grad p on p.id = m.posto_grad_id
      where m.id = any($1::uuid[])`,
    [ids, hoje],
  );
  const rotulos = await rotuloDaLotacao(c, rows.map((x) => x.unidade_id), hoje);
  return new Map(rows.map((x) => [x.id, { id: x.id, posto: x.posto, nomeGuerra: x.nome_guerra, lotacao: (x.unidade_id && rotulos.get(x.unidade_id)) || '' }]));
}

/** A ordem de antiguidade de cada militar (6.137, item 151): a ordem do posto (a maior é a patente mais alta) e o número de antiguidade (nulo: sem número). */
export type Antiguidade = { posto: string; postoOrdem: number; antig: number | null };
export async function antiguidadeDe(c: Consulta, militarIds: string[]): Promise<Map<string, Antiguidade>> {
  const ids = [...new Set(militarIds)];
  if (!ids.length) return new Map();
  const { rows } = await c.query<{ id: string; posto: string; ordem: number; antiguidade: number | null }>(
    'select m.id, p.sigla as posto, p.ordem, m.antiguidade from militar m join posto_grad p on p.id = m.posto_grad_id where m.id = any($1::uuid[])',
    [ids],
  );
  return new Map(rows.map((x) => [x.id, { posto: x.posto, postoOrdem: x.ordem, antig: x.antiguidade }]));
}

/**
 * Os candidatos em ordem de antiguidade, a regra do sistema (`compararAntiguidade`, a mesma de `porAntiguidade` na escala, RN-02 e RN-81): a patente mais alta primeiro; na mesma patente, o número de
 * antiguidade, e quem não tem número vai por último; por fim, o nome de guerra (e a lotação, se o nome se repetir). A matrícula não entra: as duas pontas levam a mesma, para o desempate ser o nome.
 */
export const porAntiguidade = (ordem: Map<string, Antiguidade>) => (a: PessoaDaEnquete, b: PessoaDaEnquete): number => {
  const dele = (p: PessoaDaEnquete) => ({ mat: '', m: ordem.has(p.id) ? ({ mat: '', ...ordem.get(p.id)! } as unknown as Militar) : null });
  return compararAntiguidade(dele(a), dele(b)) || a.nomeGuerra.localeCompare(b.nomeGuerra, 'pt') || a.lotacao.localeCompare(b.lotacao, 'pt');
};

/** A situação da conta de cada militar, no critério do painel das instruções: sem conta (ou desativada), com a senha provisória ainda não trocada, ou ativa. */
export async function situacaoDaConta(c: Consulta, militarIds: string[]): Promise<Map<string, SituacaoDaConta>> {
  const { rows } = await c.query<{ id: string; sem: boolean; provisoria: boolean }>(
    `select m.id, (u.id is null or not u.ativo) as sem, u.senha_provisoria_ate is not null as provisoria from militar m left join usuario u on u.militar_id = m.id where m.id = any($1::uuid[])`,
    [militarIds],
  );
  return new Map(rows.map((x) => [x.id, x.sem ? 'sem-conta' : x.provisoria ? 'nao-ativada' : 'ativa']));
}

const SECOES = 'Seções administrativas';
export type Grupo = { nome: string; trilha: string[] };

/**
 * O grupo da participação de cada unidade (decisão leve 4): o rótulo da lotação (6.92) dela, menos as seções administrativas, que se juntam num grupo só. `trilha`: as siglas da raiz até a
 * unidade, para a ordem da árvore (a do grupo das seções é a da primeira delas).
 */
export async function gruposDas(c: Consulta, unidadeIds: string[], hoje: string): Promise<Map<string, Grupo>> {
  const ids = [...new Set(unidadeIds)];
  const { rows } = await c.query<{ id: string; tipo: string; trilha: string[] }>(
    `select u.id, u.tipo, array(select a.sigla::text from unidade a where a.caminho @> u.caminho order by nlevel(a.caminho)) as trilha from unidade u where u.id = any($1::uuid[])`,
    [ids],
  );
  const rotulos = await rotuloDaLotacao(c, ids, hoje);
  const secoes = rows.filter((x) => x.tipo === 'secao_administrativa').map((x) => x.trilha).sort(ordemDaArvore)[0];
  return new Map(rows.map((x) => [x.id, x.tipo === 'secao_administrativa' ? { nome: SECOES, trilha: secoes! } : { nome: rotulos.get(x.id) ?? x.trilha.at(-1)!, trilha: x.trilha }]));
}

/** O militar votou ou foi votado numa enquete de verdade: o voto não se apaga, e então ele também não (a de teste sai na limpeza). */
export async function temVotoDeVerdade(c: Consulta, militarId: string): Promise<boolean> {
  const { rows } = await c.query('select 1 from enquete_voto v join enquete e on e.id = v.enquete_id and not e.de_teste where v.votante_id::text = $1 or v.votado_id::text = $1 limit 1', [militarId]);
  return rows.length > 0;
}

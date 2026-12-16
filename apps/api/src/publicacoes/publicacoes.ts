// As publicações (6.102.5): quem vê (os lotados hoje na unidade e nas de baixo, o autor e, pelo endereço, quem pode alterar), onde se publica, e a leitura de uma e de várias.
import type { AnexoDaPublicacao, ListaDePublicacoes, OrigemNoMural, PublicacaoAberta, ResumoDaPublicacao } from 'contratos';
import { alcanceDeCadastro, CADASTRO } from '../acesso.ts';
import { COM_CAMINHO, paraUnidade, porCaminho, type LinhaDaUnidade } from '../arvore.ts';
import type { Consulta } from '../banco/banco.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { origensSql, ORIGENS_PADRAO } from '../mural/posicao.ts';
import { iso } from '../missoes/missoes.ts';

/** A conta ($1) é a autora ou tem nível de acesso na unidade da publicação (u) ou numa de cima, hoje ($2; $3 são os papéis): altera e retira. */
const PODE_ALTERAR = `(p.autor_id = $1 or exists (
  select 1 from papel_usuario pu join unidade pa on pa.id = pu.unidade_id
   where pu.usuario_id = $1 and pu.desde <= $2::date and (pu.ate is null or pu.ate >= $2::date) and pu.papel = any($3) and pa.caminho @> u.caminho))`;
/** As classes da unidade da publicação (u) para a conta ($1, hoje $2): 'minha', 'acima' e 'abaixo' (a posição na árvore, 6.228). */
const ORIGENS = origensSql('u');
/** A conta abre pelo endereço: pode alterar, é a autora, ou a publicação cai em alguma das três classes (as caixas não valem aqui). */
const VE = `(${PODE_ALTERAR} or p.autor_id = $1 or cardinality(${ORIGENS}) > 0)`;
/** A lista (a tela inicial e "Todas as publicações"): as da própria pessoa e as das classes marcadas ($5); quem só pode alterar chega pelo endereço. */
const NA_LISTA = `(p.autor_id = $1 or ${ORIGENS} && $5::text[])`;
const MEU_MILITAR = '(select militar_id from usuario where id = $1)';

type Linha = {
  id: string; endereco: string; titulo: string; resumo: string; texto: string; unidade_id: string; sigla: string; posto: string; nome_guerra: string; publicada_em: string; atualizada_em: string | null;
  retirada: boolean; capa_id: string | null; anexo_nome: string | null; anexo_link: string | null; anexo_arquivo_id: string | null; apagado: boolean; mime: string | null; tamanho: number | null;
  nova: boolean; pode_alterar: boolean; abertas: number;
};

const SELECIONAR = (comTexto: boolean) => `select p.id, p.endereco, p.titulo, p.resumo, ${comTexto ? 'p.texto' : "'' as texto"}, p.unidade_id, u.sigla, pg.sigla as posto, m.nome_guerra,
       ${iso('p.publicada_em')} as publicada_em, ${iso('p.atualizada_em')} as atualizada_em, p.retirada_em is not null as retirada, p.capa_id,
       p.anexo_nome, p.anexo_link, p.anexo_arquivo_id, p.anexo_arquivo_apagado as apagado, a.tipo as mime, a.tamanho,
       (${MEU_MILITAR} is not null and not exists (select 1 from publicacao_leitura l where l.publicacao_id = p.id and l.militar_id = ${MEU_MILITAR})) as nova,
       ${PODE_ALTERAR} as pode_alterar, (select count(*)::int from publicacao_leitura l where l.publicacao_id = p.id) as abertas
  from publicacao p
  join unidade u on u.id = p.unidade_id
  join usuario au on au.id = p.autor_id join militar m on m.id = au.militar_id join posto_grad pg on pg.id = m.posto_grad_id
  left join arquivo a on a.id = p.anexo_arquivo_id`;

const resumoDe = (x: Linha): ResumoDaPublicacao => ({
  id: x.id, endereco: x.endereco, titulo: x.titulo, resumo: x.resumo, autor: { posto: x.posto, nomeGuerra: x.nome_guerra }, publicadaEm: x.publicada_em, temCapa: x.capa_id !== null,
  anexo: x.anexo_link ? 'link' : x.anexo_arquivo_id ? 'documento' : null, nova: x.nova,
});

const anexoDe = (x: Linha): AnexoDaPublicacao | null =>
  x.anexo_link ? { tipo: 'link', nome: x.anexo_nome!, link: x.anexo_link }
    : x.anexo_arquivo_id ? { tipo: 'arquivo', nome: x.anexo_nome!, mime: x.mime!, tamanho: x.tamanho! }
      : x.apagado ? { tipo: 'apagado', nome: x.anexo_nome! } : null;

/** As publicações da lista da conta, sem as retiradas, da mais nova para a mais velha. */
export async function publicacoesVisiveis(c: Consulta, usuarioId: string, hoje: string, limite: number, origens: OrigemNoMural[] = ORIGENS_PADRAO): Promise<ResumoDaPublicacao[]> {
  const { rows } = await c.query<Linha>(`${SELECIONAR(false)} where p.retirada_em is null and ${NA_LISTA} order by p.publicada_em desc, p.id limit $4`, [usuarioId, hoje, CADASTRO, limite, origens]);
  return rows.map(resumoDe);
}

/** A publicação do endereço, do ponto de vista da conta; null para quem não a vê. A retirada só diz que foi retirada. */
export async function publicacaoDoEndereco(c: Consulta, usuarioId: string, hoje: string, endereco: string): Promise<PublicacaoAberta | null> {
  const x = (await c.query<Linha>(`${SELECIONAR(true)} where p.endereco = $4 and ${VE}`, [usuarioId, hoje, CADASTRO, endereco])).rows[0];
  if (!x) return null;
  if (x.retirada) return { retirada: true };
  const { anexo: _, ...resumo } = resumoDe(x);
  return { retirada: false, ...resumo, texto: x.texto, unidadeId: x.unidade_id, unidadeSigla: x.sigla, atualizadaEm: x.atualizada_em, anexo: anexoDe(x), podeAlterar: x.pode_alterar, abertaPor: x.pode_alterar ? x.abertas : null };
}

/** A conta vê a publicação (retirada ou não)? */
export async function podeVerPublicacao(c: Consulta, usuarioId: string, publicacaoId: string, hoje: string): Promise<boolean> {
  return (await c.query(`select 1 from publicacao p join unidade u on u.id = p.unidade_id where p.id = $4 and ${VE}`, [usuarioId, hoje, CADASTRO, publicacaoId])).rows.length > 0;
}

/** A publicação no ar (não retirada) e se a conta a pode alterar; null se não existe ou foi retirada. */
export async function noAr(c: Consulta, usuarioId: string, hoje: string, id: string): Promise<{ unidadeId: string; podeAlterar: boolean } | null> {
  const x = (await c.query<{ unidade_id: string; pode: boolean }>(`select p.unidade_id, ${PODE_ALTERAR} as pode from publicacao p join unidade u on u.id = p.unidade_id where p.id = $4 and p.retirada_em is null`, [usuarioId, hoje, CADASTRO, id])).rows[0];
  return x ? { unidadeId: x.unidade_id, podeAlterar: x.pode } : null;
}

/** As unidades em que a conta publica (escolha 1): as do alcance que inclui as de baixo, com as de baixo, em vigor, na ordem da árvore, com o rótulo. */
export async function ondePublicar(c: Consulta, usuarioId: string, hoje: string): Promise<ListaDePublicacoes['ondePublicar']> {
  const raizes = (await alcanceDeCadastro(c, usuarioId, hoje)).filter((a) => a.incluiAbaixo).map((a) => a.unidadeId);
  if (!raizes.length) return [];
  const { rows } = await c.query<LinhaDaUnidade>(`${COM_CAMINHO} where (u.ate is null or u.ate >= $2::date) and exists (select 1 from unidade n where n.id = any($1::uuid[]) and n.caminho @> u.caminho)`, [raizes, hoje]);
  const rotulos = await rotuloDaLotacao(c, rows.map((r) => r.id), hoje);
  return rows.map(paraUnidade).sort(porCaminho).map((u) => ({ id: u.id, rotulo: rotulos.get(u.id) ?? u.sigla }));
}

/** A conta publica nesta unidade? */
export async function podePublicarNa(c: Consulta, usuarioId: string, unidadeId: string, hoje: string): Promise<boolean> {
  const raizes = (await alcanceDeCadastro(c, usuarioId, hoje)).filter((a) => a.incluiAbaixo).map((a) => a.unidadeId);
  if (!raizes.length) return false;
  return (await c.query('select 1 from unidade t, unidade n where t.id = $1 and n.id = any($2::uuid[]) and n.caminho @> t.caminho', [unidadeId, raizes])).rows.length > 0;
}

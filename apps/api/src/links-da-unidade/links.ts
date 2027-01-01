// Os links da unidade (6.128): quem os vê (a lotação de hoje e as unidades de cima dela, como os avisos), quem os altera (o alcance de cadastro: a hierarquia e a competência) e a ordem da faixa.
import type { LinkDaUnidade, UnidadeParaLink } from 'contratos';
import { alcanceDeCadastro } from '../acesso.ts';
import { ordemDaArvore } from '../arvore.ts';
import type { Consulta } from '../banco/banco.ts';
import { origensSql } from '../mural/posicao.ts';
import { paraLink, type Linha } from '../rotas/links-uteis.ts';

export type LinhaDaUnidade = Linha & { unidade_id: string; sigla: string; versao: string | null };

/** O alcance de cadastro da conta nas duas listas paralelas que o SQL recebe: as unidades e, para cada uma, se vale também para as de baixo. */
export async function alcanceEmListas(c: Consulta, usuarioId: string, hoje: string): Promise<{ unidades: string[]; abaixo: boolean[] }> {
  const alcance = await alcanceDeCadastro(c, usuarioId, hoje);
  return { unidades: alcance.map((a) => a.unidadeId), abaixo: alcance.map((a) => a.incluiAbaixo) };
}

/** O trecho de SQL "a unidade `u` está no alcance": está numa das unidades dadas, ou abaixo de uma delas que inclui as de baixo. `unidades` e `abaixo` são os parâmetros ($n) das duas listas. */
const NO_ALCANCE = (u: string, unidades: string, abaixo: string) =>
  `exists (select 1 from unnest(${unidades}::uuid[], ${abaixo}::boolean[]) as a(unidade, abaixo) join unidade n on n.id = a.unidade where case when a.abaixo then n.caminho @> ${u}.caminho else n.id = ${u}.id end)`;

/** A conta pode cadastrar, editar e retirar links nesta unidade? Sim se ela está no alcance de cadastro (o autor sozinho não basta: o cadastro é da unidade, não da pessoa). */
export async function podeAlterarEm(c: Consulta, usuarioId: string, hoje: string, unidadeId: string): Promise<boolean> {
  const { unidades, abaixo } = await alcanceEmListas(c, usuarioId, hoje);
  if (!unidades.length) return false;
  const { rows } = await c.query<{ ok: boolean }>(`select ${NO_ALCANCE('u', '$2', '$3')} as ok from unidade u where u.id = $1`, [unidadeId, unidades, abaixo]);
  return rows[0]?.ok ?? false;
}

/** As colunas de um link com a unidade dele; `versao`: um resumo curto do PNG (nulo nos outros ícones), que muda quando a imagem é trocada. */
export const COLUNAS_DO_LINK = 'l.id, l.nome, l.endereco, l.icone, l.galeria, l.iniciais, l.cor, l.unidade_id, u.sigla, left(md5(l.imagem), 12) as versao';

const paraLinkDaUnidade = (l: LinhaDaUnidade, podeAlterar: boolean): LinkDaUnidade => ({ ...paraLink(l), unidadeId: l.unidade_id, unidadeSigla: l.sigla, podeAlterar, ...(l.versao ? { versaoDaImagem: l.versao } : {}) });

/** O link da unidade (u) chega à conta ($1, hoje $2): a unidade está na posição dela ou acima dela (6.228). Os links não têm as caixas do mural: o "abaixo" não entra na faixa. */
const CHEGA_A_CONTA = `${origensSql('u')} && array['acima', 'minha']`;

/**
 * Os links que a conta vê: os da posição dela (a lotação de hoje e as unidades dos níveis de acesso) e os das de cima (o link do 2º GB chega a quem está na 1ª SB), sem opção de esconder (6.228). Os da unidade mais alta primeiro
 * (da raiz para baixo) e, dentro de cada unidade, na ordem dela. Sem lotação nem nível de acesso, nenhum. `podeAlterar`: a conta tem alcance de cadastro sobre a unidade do link.
 */
export async function linksVisiveis(c: Consulta, usuarioId: string, hoje: string): Promise<LinkDaUnidade[]> {
  const { unidades, abaixo } = await alcanceEmListas(c, usuarioId, hoje);
  const { rows } = await c.query<LinhaDaUnidade & { pode_alterar: boolean }>(
    `select ${COLUNAS_DO_LINK}, ${NO_ALCANCE('u', '$3', '$4')} as pode_alterar
       from link_da_unidade l join unidade u on u.id = l.unidade_id
      where ${CHEGA_A_CONTA}
      order by nlevel(u.caminho), l.ordem, l.criado_em, l.id`,
    [usuarioId, hoje, unidades, abaixo],
  );
  return rows.map((l) => paraLinkDaUnidade(l, l.pode_alterar));
}

/** Um link pelo id, esteja a conta vendo-o ou não (para editar e retirar vale o alcance, e não a lotação); null se não existe. */
export async function umLink(c: Consulta, id: string): Promise<LinhaDaUnidade | null> {
  const { rows } = await c.query<LinhaDaUnidade>(`select ${COLUNAS_DO_LINK} from link_da_unidade l join unidade u on u.id = l.unidade_id where l.id = $1`, [id]);
  return rows[0] ?? null;
}

export { paraLinkDaUnidade };

/** A imagem do ícone de um link que a conta vê (pela lotação de hoje), com o resumo dela para o navegador conferir se mudou; null se não existe, não é de imagem ou a conta não o vê. */
export async function imagemVisivel(c: Consulta, usuarioId: string, hoje: string, id: string): Promise<{ imagem: Uint8Array; resumo: string } | null> {
  const { rows } = await c.query<{ imagem: Uint8Array; resumo: string }>(
    `select l.imagem, md5(l.imagem) as resumo from link_da_unidade l join unidade u on u.id = l.unidade_id
      where l.id = $3 and l.icone = 'imagem' and ${CHEGA_A_CONTA}`,
    [usuarioId, hoje, id],
  );
  return rows[0] ?? null;
}

/** As unidades em que a conta pode cadastrar link da unidade (o alcance de cadastro, com as de baixo quando ele as inclui), em vigor hoje, da raiz para baixo. Sem alcance, vazia. */
export async function unidadesDoAlcance(c: Consulta, usuarioId: string, hoje: string): Promise<UnidadeParaLink[]> {
  const { unidades, abaixo } = await alcanceEmListas(c, usuarioId, hoje);
  if (!unidades.length) return [];
  // a ordem é a da árvore da tela (a de cima antes das de baixo, as irmãs pela sigla contando os números), e não a do caminho do banco, feito de ids (9.4.6)
  const { rows } = await c.query<{ id: string; sigla: string; nome: string; mae_id: string | null; trilha: string[] }>(
    `select u.id, u.sigla, u.nome, u.mae_id, array(select a.sigla::text from unidade a where u.caminho <@ a.caminho order by nlevel(a.caminho)) as trilha
       from unidade u where (u.ate is null or u.ate >= $1::date) and ${NO_ALCANCE('u', '$2', '$3')}`,
    [hoje, unidades, abaixo],
  );
  rows.sort((x, y) => ordemDaArvore(x.trilha, y.trilha));
  return rows.map((u) => ({ unidadeId: u.id, sigla: u.sigla, nome: u.nome, maeId: u.mae_id }));
}

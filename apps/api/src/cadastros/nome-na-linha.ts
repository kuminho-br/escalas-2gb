// 6.306: o nome único na linha da árvore (spec da herança, 5.3). A regra está no banco (migração 0130: a função `nome_na_linha` e a regra `nome_unico_na_linha`, em toda gravação);
// as rotas e a importação usam a mesma função ANTES de gravar, para responder com o campo (as telas) ou apontar a linha da planilha. A comparação é `lower(btrim(nome))`, não o `normalizar`.
import type { Context } from 'hono';
import type { Consulta } from '../banco/banco.ts';

export type CadastroComNomeNaLinha = 'servico' | 'escala' | 'modelo_guarnicao' | 'funcao' | 'equipe';
/** O item da mesma linha que já tem o nome: o nome dele e o da unidade dona. */
export type NomeNaLinha = { nome: string; unidade: string };

/** O primeiro item do cadastro, na linha da unidade (ela, as de cima e as de baixo), com esse nome. `exceto` é o próprio item, quando se renomeia ou sobe de dona. */
export async function nomeNaLinha(c: Consulta, tabela: CadastroComNomeNaLinha, unidadeId: string, nome: string, exceto?: string): Promise<NomeNaLinha | null> {
  const { rows } = await c.query<{ item_nome: string; unidade_nome: string }>('select item_nome, unidade_nome from nome_na_linha($1, $2::uuid, $3, $4::uuid)', [tabela, unidadeId, nome, exceto ?? null]);
  const achado = rows[0];
  return achado ? { nome: achado.item_nome, unidade: achado.unidade_nome } : null;
}

/**
 * Ao renomear: o mesmo nome que o item já tem não é conferido de novo (a regra do banco também deixa passar o que não muda o nome nem a dona; um item antigo repetido só é recusado quando
 * alguém grava o nome dele). Mudou o nome, ainda que só a caixa, confere a linha, sem o próprio item.
 */
export async function nomeNaLinhaAoRenomear(c: Consulta, tabela: CadastroComNomeNaLinha, id: string, unidadeId: string, nome: string): Promise<NomeNaLinha | null> {
  const atual = (await c.query<{ nome: string }>(`select nome from ${tabela} where id = $1`, [id])).rows[0]?.nome;
  return atual === nome ? null : nomeNaLinha(c, tabela, unidadeId, nome, id);
}

/**
 * Vários nomes de uma vez (a importação: uma consulta só, e não uma por linha), pela mesma função do banco. A resposta tem os nomes que já existem na linha, pelo nome pedido tal como veio.
 */
export async function nomesNaLinha(c: Consulta, tabela: CadastroComNomeNaLinha, unidadeId: string, nomes: string[]): Promise<Map<string, NomeNaLinha>> {
  const achados = new Map<string, NomeNaLinha>();
  if (!nomes.length) return achados;
  const { rows } = await c.query<{ pedido: string; item_nome: string; unidade_nome: string }>(
    'select n as pedido, f.item_nome, f.unidade_nome from unnest($3::text[]) as n cross join lateral nome_na_linha($1, $2::uuid, n, null) as f',
    [tabela, unidadeId, [...new Set(nomes)]],
  );
  for (const r of rows) achados.set(r.pedido, { nome: r.item_nome, unidade: r.unidade_nome });
  return achados;
}

/** O texto da recusa, o mesmo da regra do banco. */
export const textoDoNomeNaLinha = (a: NomeNaLinha) => `Já existe "${a.nome}" em ${a.unidade}, na mesma linha da árvore. Escolha outro nome.`;

/** 409 com o campo `nome`, como as telas esperam. */
export function recusaDoNomeNaLinha(c: Context, a: NomeNaLinha): Response {
  const texto = textoDoNomeNaLinha(a);
  return c.json({ erro: texto, campos: { nome: texto } }, 409);
}

// A âncora do ciclo do Pronto (6.111): "a equipe da posição P trabalha no dia D". Vale a da própria unidade; senão, a da unidade mais próxima acima, se o ciclo for o mesmo (o mesmo tamanho e nenhuma
// equipe desligada entre ela e a unidade). Sob a trava de equipes de uma unidade de cima (6.98), a âncora de quem está embaixo fica guardada, sem valer, desde que a de cima sirva.
import type { Consulta } from '../banco/banco.ts';
import { mesParaData } from 'contratos';
import { tamanhoDoCiclo } from './ciclo-do-pronto.ts';

export type AncoraQueVale = { posicao: number; data: string; deUnidade: string } | { cicloDiferente: true } | null;

type Linha = { unidade_id: string; posicao: number; data: string; guardada: boolean };

/** A mais nova âncora de cada unidade do caminho (a própria e as de cima), da mais próxima para a mais distante; `guardada`: há trava de equipes acima da dona. */
async function ancorasDoCaminho(c: Consulta, unidadeId: string): Promise<Linha[]> {
  return (
    await c.query<Linha>(
      `select * from (
         select distinct on (a.unidade_id) a.unidade_id, a.posicao, to_char(a.data, 'YYYY-MM-DD') as data, nlevel(x.caminho) as nivel,
                exists (select 1 from trava t join unidade d on d.id = t.unidade_id
                         where t.assunto = 'equipes' and t.item_id is null and t.retirada_em is null and d.caminho @> x.caminho and d.id <> x.id) as guardada
           from ancora_do_ciclo a join unidade x on x.id = a.unidade_id join unidade u on u.id = $1
          where x.caminho @> u.caminho
          order by a.unidade_id, a.definida_em desc, a.id desc
       ) y order by y.nivel desc`,
      [unidadeId],
    )
  ).rows;
}

/** A âncora de `a` serve à unidade no mês? O ciclo em que ela foi marcada tem o tamanho do da unidade no mês e, vinda de cima, nenhuma equipe foi desligada abaixo da dona até a unidade. */
async function serve(c: Consulta, a: Linha, unidadeId: string, mes: string, tamanho: number): Promise<boolean> {
  if (a.posicao > tamanho || (await tamanhoDoCiclo(c, a.unidade_id, a.data.slice(0, 7))) !== tamanho) return false;
  if (a.unidade_id === unidadeId) return true;
  const desligada = await c.query(
    `select 1 from equipe_desligada d join unidade du on du.id = d.unidade_id join unidade u on u.id = $1 join unidade dona on dona.id = $2
      where du.caminho @> u.caminho and dona.caminho @> du.caminho and du.id <> dona.id and d.desde <= $3::date and (d.ate is null or d.ate > $3::date) limit 1`,
    [unidadeId, a.unidade_id, mesParaData(mes)],
  );
  return desligada.rows.length === 0;
}

const aQueVale = (a: Linha) => ({ posicao: a.posicao, data: a.data, deUnidade: a.unidade_id });

/** A âncora que vale para a unidade no mês 'aaaa-mm'; `cicloDiferente` quando há âncora, mas nenhuma serve; `null` quando não há nenhuma (a pré-escala segue pelo mês anterior). */
export async function ancoraQueVale(c: Consulta, unidadeId: string, mes: string): Promise<AncoraQueVale> {
  const linhas = await ancorasDoCaminho(c, unidadeId);
  if (!linhas.length) return null;
  const tamanho = await tamanhoDoCiclo(c, unidadeId, mes);
  const propria = linhas.find((a) => a.unidade_id === unidadeId);
  const propriaServe = !!propria && (await serve(c, propria, unidadeId, mes, tamanho));
  if (propriaServe && !propria!.guardada) return aQueVale(propria!);
  const deCima = linhas.find((a) => a.unidade_id !== unidadeId && !a.guardada);
  if (deCima && (await serve(c, deCima, unidadeId, mes, tamanho))) return aQueVale(deCima);
  // a travada continua valendo quando a de cima não serve a esta unidade (ou não existe)
  if (propriaServe) return aQueVale(propria!);
  return propria || deCima ? { cicloDiferente: true } : null;
}

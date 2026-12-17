// A busca de quem não está no mês da Grade (6.95, item 123.2; 6.250: sem montar o mês de todos): a alocação de militar em serviço e guarnição é informação pública. Acha, pelo nome de guerra ou pela matrícula, quem teve alguma ligação
// com a unidade (lotação nela ou vínculo, em qualquer data, ou lotação no alcance de hoje) e não aparece na Grade do mês; a linha vem só para ler.
import type { LinhaDaGrade } from 'contratos';
import type { Consulta } from '../banco/banco.ts';
import { noAlcanceNoDia } from '../escala/alcance-de-escalas.ts';
import { SO_QBMG_OU_SEM_QUADRO } from '../escala/quadros-da-escala.ts';
import { COM_ACENTO, palavrasDaBusca, SEM_ACENTO } from '../visao/consulta.ts';
import { montarGradeDoMes } from './grade.ts';

const MINIMO_DE_LETRAS = 3;
const MINIMO_DE_DIGITOS = 4;
const LIMITE = 20;
/** Quantos de fora da Grade, na ordem do nome, entram na conta antes de cortar em `LIMITE` pela antiguidade (a conta de sempre: só muda a de quem tem a linha lida, que agora são só os `LIMITE`). */
const CONFERIDOS = 200;

export async function buscarNaGrade(c: Consulta, unidadeId: string, mes: string, texto: string, hoje: string): Promise<LinhaDaGrade[]> {
  const limpo = texto.trim().slice(0, 60);
  const nome = (limpo.match(/\p{L}/gu) ?? []).length >= MINIMO_DE_LETRAS ? palavrasDaBusca(limpo).join(' ') : '';
  const digitos = limpo.replace(/\D/g, '');
  const matricula = digitos.length >= MINIMO_DE_DIGITOS ? digitos : '';
  if (!nome && !matricula) return [];
  const { rows } = await c.query<{ id: string }>(
    `select m.id from militar m
       left join lateral (select r.quadro_id from rastreio r where r.militar_id = m.id
                           order by (r.desde <= $2::date and (r.ate is null or r.ate >= $2::date)) desc, r.desde desc limit 1) l on true
      where (($3::text <> '' and upper(translate(m.nome_guerra, $5, $6)) like '%' || $3::text || '%' escape '\\')
             or ($4::text <> '' and regexp_replace(m.matricula, '[^0-9]', '', 'g') like '%' || $4::text || '%'))
        and ${SO_QBMG_OU_SEM_QUADRO}
        and (exists (select 1 from rastreio r where r.militar_id = m.id and (r.unidade_id = $1 or ${noAlcanceNoDia('r.unidade_id', 1, 2)}))
             or exists (select 1 from vinculo_externo ve where ve.militar_id = m.id and ve.unidade_id = $1))
      order by m.nome_guerra, m.matricula`,
    [unidadeId, hoje, nome, matricula, COM_ACENTO, SEM_ACENTO],
  );
  if (!rows.length) return [];
  // a linha vem do mesmo caminho da Grade, que tira os que já estão nela (sabe só pelos ids) e só então corta (6.103: com um nome comum, nenhum de fora se perde na conta). 6.250: só os `LIMITE` que
  // ficam têm as alocações, os afastamentos e as horas lidos; a Grade do mês de todos não é mais montada para isso
  const grade = await montarGradeDoMes(c, unidadeId, mes, { extras: rows.map((r) => r.id), maximoDeExtras: CONFERIDOS, soAsLinhasDaBusca: LIMITE });
  return grade.grupos.find((g) => g.chave === 'busca')?.linhas ?? [];
}

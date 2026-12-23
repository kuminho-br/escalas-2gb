// O aviso do adjunto de dia (6.163, RN-139, decisão 4): escalar à mão, no mesmo dia e em qualquer serviço menos o expediente, uma praça mais antiga que o adjunto não trava, mas avisa.
import { avisoMaisAntigoQueOAdjunto } from 'contratos';
import { compararAntiguidade, type Militar } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { servicosDosPapeisSql } from '../cadastros/servico-do-papel.ts';
import { adjuntoNoDia, funcaoDoAdjunto } from './funcao-do-adjunto.ts';

type Dados = { id: string; matricula: string; nome_guerra: string; posto: string; posto_ordem: number; antiguidade: number | null; oficial: boolean };

/**
 * A frase do aviso, ou nulo. O adjunto é o da unidade em que o militar está lotado no dia quando ela é a de quem lança (`unidadeId`) ou está abaixo dela (6.202: a Grade de cima lança quem é das seções);
 * nos outros casos (o militar de outra seção ou de uma unidade de cima, ou sem lotação no dia), o da unidade de quem lança. Nulo também: sem adjunto escalado nessa unidade no dia, quando o militar é o próprio adjunto, quando é oficial (QOC ou QOA) no dia, quando o serviço que acabou de entrar é o expediente
 * ou quando ele não é mais antigo. A antiguidade é a da pré-escala (`compararAntiguidade`); o nome da função vem do cadastro das Configurações da escala.
 */
export async function avisoDoAdjunto(c: Consulta, unidadeId: string, data: string, militarId: string, turnoId: string): Promise<string | null> {
  // 6.163.1: poucas idas ao banco (no máximo 5): o turno com o serviço e a lotação do militar; a configuração do adjunto (a cadeia e a config); o adjunto com o nome da função; os dois militares
  const servico = (
    await c.query<{ administrativo: boolean; lotacao: string | null }>(
      // 6.300: o expediente é o Serviço Administrativo da unidade de quem lança, e não o nome
      `select (s.id = ${servicosDosPapeisSql('administrativo', '$4')}) as administrativo,
              (select case when u.caminho <@ alvo.caminho then u.id end
                 from rastreio r join unidade u on u.id = r.unidade_id join unidade alvo on alvo.id = $4
                where r.militar_id = $2 and r.desde <= $3::date and (r.ate is null or r.ate >= $3::date) order by r.desde desc limit 1) as lotacao
         from turno t join servico s on s.id = t.servico_id where t.id = $1`,
      [turnoId, militarId, data, unidadeId],
    )
  ).rows[0];
  if (!servico || servico.administrativo) return null;
  const doAviso = servico.lotacao ?? unidadeId;
  const funcaoId = (await funcaoDoAdjunto(c, doAviso)).funcaoAdjuntoId;
  if (!funcaoId) return null;
  const adjunto = await adjuntoNoDia(c, doAviso, data, funcaoId);
  if (!adjunto || adjunto.militarId === militarId) return null;
  const { rows } = await c.query<Dados>(
    `select m.id, m.matricula, m.nome_guerra, p.sigla as posto, p.ordem as posto_ordem, m.antiguidade,
            exists (select 1 from rastreio r join quadro q on q.id = r.quadro_id where r.militar_id = m.id and q.oficial and r.desde <= $2::date and (r.ate is null or r.ate >= $2::date)) as oficial
       from militar m join posto_grad p on p.id = m.posto_grad_id where m.id = any($1::uuid[])`,
    [[militarId, adjunto.militarId], data],
  );
  const dele = rows.find((r) => r.id === militarId);
  const doAdjunto = rows.find((r) => r.id === adjunto.militarId);
  if (!dele || !doAdjunto || dele.oficial) return null;
  const comoMilitar = (r: Dados) => ({ mat: r.matricula, m: { mat: r.matricula, posto: r.posto, postoOrdem: r.posto_ordem, antig: r.antiguidade } as Militar });
  if (compararAntiguidade(comoMilitar(dele), comoMilitar(doAdjunto)) >= 0) return null;
  return avisoMaisAntigoQueOAdjunto(`${dele.posto} ${dele.nome_guerra}`, adjunto.funcao, adjunto.nome);
}

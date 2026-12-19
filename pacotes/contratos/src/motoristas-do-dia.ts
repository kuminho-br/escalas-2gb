// A lista "Motoristas do dia" (6.266, item 235): no fim do Efetivo do dia, na página e no PDF, os militares do quadro de motoristas que estão no efetivo do dia, para saber de relance quem pode dirigir e onde está.
// Sai do efetivo que a tela e o PDF já montam: nenhuma consulta por militar. A função é pura, e a API e o site a usam do mesmo jeito.
import { textoFaixa } from './servicos.ts';
import type { TurnoNaCorporacao } from './visualizacao.ts';

export const TITULO_MOTORISTAS = 'Motoristas do dia';
/** A coluna CNH de quem está no quadro sem nenhuma categoria cadastrada. */
export const SEM_CNH = '—';

/** Uma linha da lista: um serviço de um motorista no dia. `desde` é o início do turno em minutos depois das 08h do dia de serviço (6.202); a página e o PDF não o escrevem. */
export type LinhaDoMotorista = { horario: string; desde: number; militar: string; matricula: string; cnh: string; guarnicao: string; funcao: string; sb: string };

const ALFABETICA = (a: string, b: string) => a.localeCompare(b, 'pt-BR');

/**
 * Os motoristas do efetivo de uma ou mais unidades, já na ordem: pelo início do serviço (o turno que começa antes das 08h vem antes) e, no empate, pela antiguidade (a ordem do posto, a antiguidade e o nome,
 * como no cartão). Uma linha por serviço: quem tem dois serviços no dia aparece duas vezes. A linha de uma vaga e a de quem não é do quadro de motoristas não entram, e quem saiu por permuta
 * também não: entra quem está na linha agora. A CNH vem pelas categorias que a carteira habilita (a hierarquia do CTB), em ordem de A a E.
 */
export function motoristasDoDia(efetivos: { unidadeSigla: string; turnos: TurnoNaCorporacao[] }[]): LinhaDoMotorista[] {
  const achadas: { linha: LinhaDoMotorista; ordemDoPosto: number; antiguidade: number | null; nomeGuerra: string }[] = [];
  for (const e of efetivos) {
    for (const t of e.turnos) {
      for (const g of t.guarnicoes) {
        for (const l of g.linhas) {
          if (l.vaga || !l.motorista) continue;
          achadas.push({
            linha: {
              horario: textoFaixa(t.inicio, t.fim), desde: t.desde, militar: `${l.posto} ${l.nomeGuerra}`, matricula: l.matricula,
              cnh: l.motorista.cnh.length ? [...l.motorista.cnh].sort().join(', ') : SEM_CNH, guarnicao: g.nome, funcao: l.funcao, sb: e.unidadeSigla,
            },
            ordemDoPosto: l.motorista.ordemDoPosto, antiguidade: l.motorista.antiguidade, nomeGuerra: l.nomeGuerra,
          });
        }
      }
    }
  }
  return achadas
    .sort((a, b) => a.linha.desde - b.linha.desde || b.ordemDoPosto - a.ordemDoPosto || (a.antiguidade ?? 1e9) - (b.antiguidade ?? 1e9) || ALFABETICA(a.nomeGuerra, b.nomeGuerra))
    .map((x) => x.linha);
}

// A lista "Motoristas do dia" (6.266, item 235): no fim do Efetivo do dia, na página e no PDF, os militares do quadro de motoristas que estão no efetivo do dia, para saber de relance quem pode dirigir e onde está.
// Sai do efetivo que a tela e o PDF já montam: nenhuma consulta por militar. A função é pura, e a API e o site a usam do mesmo jeito.
import { textoFaixa } from './servicos.ts';
import type { TurnoNaCorporacao } from './visualizacao.ts';

export const TITULO_MOTORISTAS = 'Motoristas do dia';
/** A coluna CNH de quem está no quadro sem nenhuma categoria cadastrada. */
export const SEM_CNH = '—';

/** Uma linha da lista: um serviço de um motorista no dia. `desde` é o início do turno em minutos depois das 08h do dia de serviço (6.202); a página e o PDF não o escrevem. */
export type LinhaDoMotorista = { horario: string; desde: number; militar: string; matricula: string; cnh: string; guarnicao: string; funcao: string; sb: string };

/** As categorias que não são a A, da menor para a maior: a carteira de uma habilita as de baixo (a hierarquia do CTB, fixa no código), então basta a maior. */
const ORDEM_SEM_A = ['B', 'C', 'D', 'E'];

/**
 * A CNH resumida da lista (6.278): a A, se a carteira tiver (ela é isolada e não habilita nenhuma outra), e a maior das outras, juntas e sem vírgula. Só existem nove resumos: AB, AC, AD, AE, A, B, C, D e E.
 * A entrada são as categorias que a carteira habilita (`cnhParaEscala`), em qualquer ordem e mesmo repetidas; sem nenhuma, o traço.
 */
export function resumoDaCnh(categorias: readonly string[]): string {
  const maior = [...ORDEM_SEM_A].reverse().find((c) => categorias.includes(c)) ?? '';
  const resumo = `${categorias.includes('A') ? 'A' : ''}${maior}`;
  return resumo || SEM_CNH;
}

const ALFABETICA = (a: string, b: string) => a.localeCompare(b, 'pt-BR');

/**
 * Os motoristas do efetivo de uma ou mais unidades, já na ordem: pelo início do serviço (o turno que começa antes das 08h vem antes) e, no empate, pela antiguidade (a ordem do posto, a antiguidade e o nome,
 * como no cartão). Uma linha por serviço: quem tem dois serviços no dia aparece duas vezes. A linha de uma vaga e a de quem não é do quadro de motoristas não entram, e quem saiu por permuta
 * também não: entra quem está na linha agora. A CNH vem resumida: a A e a maior das outras (6.278).
 */
export function motoristasDoDia(efetivos: { unidadeSigla: string; turnos: TurnoNaCorporacao[] }[], faixaDoTurno: (inicio: string, fim: string) => string = textoFaixa): LinhaDoMotorista[] {
  const achadas: { linha: LinhaDoMotorista; ordemDoPosto: number; antiguidade: number | null; nomeGuerra: string }[] = [];
  for (const e of efetivos) {
    for (const t of e.turnos) {
      for (const g of t.guarnicoes) {
        for (const l of g.linhas) {
          if (l.vaga || !l.motorista) continue;
          achadas.push({
            linha: {
              horario: faixaDoTurno(t.inicio, t.fim), desde: t.desde, militar: `${l.posto} ${l.nomeGuerra}`, matricula: l.matricula,
              cnh: resumoDaCnh(l.motorista.cnh), guarnicao: g.nome, funcao: l.funcao, sb: e.unidadeSigla,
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

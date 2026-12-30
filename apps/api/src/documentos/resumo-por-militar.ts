// O resumo por militar do PDF da escala do mês (6.173): uma linha por militar com ao menos um serviço nesta escala no mês, por antiguidade, com os serviços dele (o dia e o turno).
// Função pura: os dias são os da leitura da escala do mês (no PDF, com a alocação de antes das permutas autorizadas, 6.321: a permuta não conta para quem entrou) e a antiguidade vem do cadastro (`antiguidadeDe`).
import type { DiaDaEscala, FaixaDoDia, OcupanteDaVaga } from 'contratos';
import { compararAntiguidade, type Militar } from 'dominio';
import { ORDEM_DO_TURNO } from '../permutas/texto-do-documento.ts';

/** O serviço é o dia e o turno ("1º", "2º", "3º": a letra da faixa pelo `ORDEM_DO_TURNO`, como o título do turno na tabela). */
export type ServicoDoResumo = { dia: number; turno: string };
export type LinhaDoResumo = { posto: string; nome: string; matricula: string; servicos: ServicoDoResumo[] };

/** A ordem do posto e o número de antiguidade de cada militar, pelo id (o que `antiguidadeDe` devolve). Quem não está no mapa vai depois de todos. */
export type OrdemDeAntiguidade = Map<string, { postoOrdem: number; antig: number | null }>;

/** Quem ocupa alguma vaga da faixa (as funções de cada guarnição) e quem está sem posto. */
const ocupantesDaFaixa = (f: FaixaDoDia): OcupanteDaVaga[] => [...f.guarnicoes.flatMap((g) => g.funcoes.flatMap((fn) => fn.ocupantes)), ...f.semPosto];

/** Os militares dos dias, sem repetir: de quem se lê a antiguidade para ordenar o resumo. */
export const militaresDosDias = (dias: DiaDaEscala[]): string[] => [...new Set(dias.flatMap((d) => d.faixas.flatMap(ocupantesDaFaixa)).map((o) => o.militarId))];

/** O militar não repete: um acúmulo põe a mesma alocação em duas funções do mesmo turno, e o serviço é um só. Por isso o que se conta é a alocação, e não a linha da tabela. */
export function resumoPorMilitar(dias: DiaDaEscala[], antiguidade: OrdemDeAntiguidade): LinhaDoResumo[] {
  const porMilitar = new Map<string, { quem: OcupanteDaVaga; alocacoes: Map<string, ServicoDoResumo> }>();
  for (const d of dias) {
    const dia = Number(d.data.slice(8, 10));
    for (const f of d.faixas) {
      const letra = f.turnos[0]?.letra ?? '';
      const turno = ORDEM_DO_TURNO[letra] ?? letra;
      for (const o of ocupantesDaFaixa(f)) {
        const dele = porMilitar.get(o.militarId) ?? { quem: o, alocacoes: new Map() };
        dele.alocacoes.set(o.alocacaoId, { dia, turno });
        porMilitar.set(o.militarId, dele);
      }
    }
  }
  const paraOMotor = (id: string, matricula: string) => ({ mat: matricula, m: antiguidade.has(id) ? ({ mat: matricula, ...antiguidade.get(id)! } as Militar) : null });
  return [...porMilitar.entries()]
    .sort(([a, x], [b, y]) => compararAntiguidade(paraOMotor(a, x.quem.matricula), paraOMotor(b, y.quem.matricula)))
    .map(([, { quem, alocacoes }]) => ({
      posto: quem.posto,
      nome: quem.nomeGuerra,
      matricula: quem.matricula,
      servicos: [...alocacoes.values()].sort((x, y) => x.dia - y.dia || x.turno.localeCompare(y.turno, 'pt')),
    }));
}

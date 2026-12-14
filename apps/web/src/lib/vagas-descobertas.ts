// As vagas descobertas de uma equipe na janela "Funções padrão" (6.192): uma conta sobre o que está escolhido na tela, ainda sem salvar.
import { MAXIMO_DE_ACUMULOS, type PadroesDoMes } from 'contratos';
import { cnhHabilitadas } from 'dominio';

type Militar = PadroesDoMes['equipes'][number]['militares'][number];
type Guarnicoes = PadroesDoMes['guarnicoes'];

/** O que está escolhido para um militar: a guarnição e a função principais (vazias são "sem padrão"), os acúmulos e a reserva (6.193; só vale nos dias de afastamento, e não entra nesta conta). */
export type LinhaDoPadrao = { g: string; f: string; acumulos: { g: string; f: string }[]; r?: string };
/** Uma função do mínimo sem gente: quantos faltam e quem da equipe pode cobrir. */
export type VagaDescoberta = { guarnicaoId: string; funcaoId: string; funcao: string; guarnicao: string; rotulo: string; faltam: number; podem: string[] };

/** Serve à função que pede CNH: quem está no quadro de motoristas e tem a categoria (a hierarquia do CTB, fixa no código). */
export const temACnh = (m: Militar, pede: string | null) => !pede || (m.motorista && cnhHabilitadas(m.cnh).includes(pede));

/**
 * Para cada função de cada guarnição do Pronto, o mínimo menos quantos da equipe estão nela, como principal ou acumulada. Não conta quem a pré-escala não poria lá: o afastado o mês inteiro, quem não tem a
 * CNH da vaga e o acúmulo de quem está sem principal. `podem` são os da equipe que cumprem a CNH, ainda não estão na vaga e não têm o máximo de acúmulos, na ordem de antiguidade em que chegam. A guarnição só entra no rótulo quando a
 * função tem o mesmo nome em mais de uma.
 */
export function vagasDescobertas(equipe: Militar[], guarnicoes: Guarnicoes, linhas: Map<string, LinhaDoPadrao>): VagaDescoberta[] {
  const disponiveis = equipe.filter((m) => !m.afastadoOMesInteiro);
  const nomes = guarnicoes.flatMap((g) => g.funcoes.map((f) => f.funcao));
  const repetido = (nome: string) => nomes.filter((n) => n === nome).length > 1;
  return guarnicoes.flatMap((g) =>
    g.funcoes.flatMap((f) => {
      const naVaga = (m: Militar) => {
        const l = linhas.get(m.militarId);
        if (!l?.g || !l.f) return false;
        return (l.g === g.guarnicaoId && l.f === f.funcaoId) || l.acumulos.some((a) => a.g === g.guarnicaoId && a.f === f.funcaoId);
      };
      const ocupam = disponiveis.filter((m) => naVaga(m) && temACnh(m, f.cnhExigida)).length;
      const faltam = f.minimo - ocupam;
      if (faltam <= 0) return [];
      return [{
        guarnicaoId: g.guarnicaoId, funcaoId: f.funcaoId, funcao: f.funcao, guarnicao: g.nome,
        rotulo: repetido(f.funcao) ? `${f.funcao} (${g.nome})` : f.funcao,
        faltam,
        podem: disponiveis.filter((m) => !naVaga(m) && temACnh(m, f.cnhExigida) && (linhas.get(m.militarId)?.acumulos.filter((a) => a.g && a.f).length ?? 0) < MAXIMO_DE_ACUMULOS).map((m) => `${m.posto} ${m.nomeGuerra}`),
      }];
    }),
  );
}

// As linhas do tempo de uma guarnição no dia: para cada função, uma linha por vaga ocupada ou aberta, com a vaga na própria linha.
// Quem emenda turnos na mesma função (mesma chave: o mesmo militar no mesmo serviço) vira um trecho só. Regra só do sistema novo
// (adendo "Efetivo por dia" do design de 20/11/2026).
import { unirIntervalos, type Falta, type FuncaoExigida, type Intervalo, type Ocupacao } from './ativacao.ts';

/** `chave` junta o mesmo militar no mesmo serviço; `indice` aponta para a ocupação de quem chama. */
export type OcupacaoNaLinha = Intervalo & { funcaoId: string; funcao: string; chave: string; indice: number };
/**
 * `indices` são as ocupações juntadas no trecho. `opcional` (6.134, item 154) é a vaga que vai do mínimo ao máximo da função: só desenho e alvo de soltar, nunca falta; `aberta` é a linha fina da
 * função sem limite ("solte aqui para pôr mais um"), que não tem número de vagas.
 */
export type TrechoDaLinha = (Intervalo & { tipo: 'ocupado'; indices: number[] }) | (Intervalo & { tipo: 'vaga' }) | (Intervalo & { tipo: 'opcional'; aberta?: true });
export type LinhasDaFuncao = { funcaoId: string; funcao: string; minimo: number; linhas: TrechoDaLinha[][] };

/** A função com o teto: `maximo` nulo é a função sem limite (6.134). */
export type FuncaoComTeto = FuncaoExigida & { maximo: number | null };
/** `quantas` vagas opcionais livres no trecho; nulo = a função sem limite (uma linha fina, sem número). */
export type Opcional = Intervalo & { funcaoId: string; funcao: string; quantas: number | null };

/**
 * As vagas opcionais da guarnição (6.134, item 154): em cada trecho do horário, o que sobra entre o mínimo (ou a gente que já está, se for mais) e o máximo da função. Não mexe na ativação: é só o que o
 * Efetivo por dia desenha como "Vaga opcional". A função sem limite tem, em cada trecho do horário, uma linha fina (`quantas` nulo). A ocupação fora do horário não conta, como na ativação.
 */
export function avaliarOpcionais(horarios: Intervalo[], composicao: FuncaoComTeto[], ocupacoes: Ocupacao[]): Opcional[] {
  const uniao = unirIntervalos(horarios);
  const opcionais: Opcional[] = [];
  for (const f of composicao) {
    if (f.maximo !== null && f.maximo <= f.minimo) continue;
    const dela = ocupacoes.filter((o) => o.funcaoId === f.funcaoId && o.fim > o.inicio);
    for (const trecho of uniao) {
      if (f.maximo === null) {
        opcionais.push({ funcaoId: f.funcaoId, funcao: f.funcao, inicio: trecho.inicio, fim: trecho.fim, quantas: null });
        continue;
      }
      const cortes = new Set<number>([trecho.inicio, trecho.fim]);
      for (const o of dela) for (const p of [o.inicio, o.fim]) if (p > trecho.inicio && p < trecho.fim) cortes.add(p);
      const pontos = [...cortes].sort((a, b) => a - b);
      let aberta: Opcional | null = null;
      for (let k = 0; k + 1 < pontos.length; k++) {
        const de = pontos[k]!;
        const ate = pontos[k + 1]!;
        const presentes = dela.filter((o) => o.inicio <= de && o.fim >= ate).length;
        const quantas = Math.max(0, f.maximo - Math.max(presentes, f.minimo));
        if (aberta && aberta.quantas === quantas && aberta.fim === de) {
          aberta.fim = ate;
          continue;
        }
        aberta = null;
        if (quantas > 0) {
          aberta = { funcaoId: f.funcaoId, funcao: f.funcao, inicio: de, fim: ate, quantas };
          opcionais.push(aberta);
        }
      }
    }
  }
  return opcionais;
}

/** Ocupações da mesma chave que se encostam (o fim de uma é o início da outra) viram um trecho só. */
function juntar(ocupacoes: OcupacaoNaLinha[]): TrechoDaLinha[] {
  const porChave = new Map<string, OcupacaoNaLinha[]>();
  for (const o of ocupacoes) porChave.set(o.chave, [...(porChave.get(o.chave) ?? []), o]);
  const trechos: TrechoDaLinha[] = [];
  for (const lista of porChave.values()) {
    let atual: (Intervalo & { tipo: 'ocupado'; indices: number[] }) | null = null;
    for (const o of [...lista].sort((a, b) => a.inicio - b.inicio)) {
      if (atual && atual.fim === o.inicio) {
        atual.fim = o.fim;
        atual.indices.push(o.indice);
      } else {
        atual = { inicio: o.inicio, fim: o.fim, tipo: 'ocupado', indices: [o.indice] };
        trechos.push(atual);
      }
    }
  }
  return trechos;
}

const POSICAO_DO_TIPO = { ocupado: 0, vaga: 1, opcional: 2 } as const;

/** Por início (no mesmo início, ocupado antes de vaga e de opcional, e o mais longo antes), cada trecho vai para uma linha livre, preferindo a que termina nele. */
function distribuir(trechos: TrechoDaLinha[]): TrechoDaLinha[][] {
  const ordenados = [...trechos].sort((a, b) => a.inicio - b.inicio || (POSICAO_DO_TIPO[a.tipo] - POSICAO_DO_TIPO[b.tipo]) || b.fim - b.inicio - (a.fim - a.inicio));
  const linhas: TrechoDaLinha[][] = [];
  const fimDa = (l: TrechoDaLinha[]) => l[l.length - 1]!.fim;
  for (const t of ordenados) {
    const encostada = linhas.find((l) => fimDa(l) === t.inicio);
    const livre = encostada ?? linhas.find((l) => fimDa(l) <= t.inicio);
    if (livre) livre.push(t);
    else linhas.push([t]);
  }
  // vaga em faixa única: as vagas que se encostam na mesma linha viram uma só (o que está ocupado no meio as separa)
  return linhas.map((linha) =>
    linha.reduce<TrechoDaLinha[]>((juntas, t) => {
      const ultimo = juntas[juntas.length - 1];
      if (ultimo && ultimo.tipo !== 'ocupado' && ultimo.tipo === t.tipo && ultimo.fim === t.inicio) juntas[juntas.length - 1] = { ...ultimo, fim: t.fim };
      else juntas.push(t);
      return juntas;
    }, []),
  );
}

export function linhasDaGuarnicao(composicao: FuncaoExigida[], ocupacoes: OcupacaoNaLinha[], faltas: Falta[], opcionais: Opcional[] = []): LinhasDaFuncao[] {
  const daComposicao = new Set(composicao.map((f) => f.funcaoId));
  const foraDoModelo = new Map<string, string>();
  for (const o of ocupacoes) if (!daComposicao.has(o.funcaoId)) foraDoModelo.set(o.funcaoId, o.funcao);
  const funcoes: FuncaoExigida[] = [
    ...composicao,
    ...[...foraDoModelo].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')).map(([funcaoId, funcao]) => ({ funcaoId, funcao, minimo: 0 })),
  ];
  const resultado: LinhasDaFuncao[] = [];
  for (const f of funcoes) {
    const ocupados = juntar(ocupacoes.filter((o) => o.funcaoId === f.funcaoId));
    const vagas: TrechoDaLinha[] = faltas
      .filter((x) => x.funcaoId === f.funcaoId)
      .flatMap((x) => Array.from({ length: x.faltam }, () => ({ inicio: x.inicio, fim: x.fim, tipo: 'vaga' as const })));
    // as vagas opcionais (6.134) entram no buraco da linha de quem ocupa quando cabem (13/12); a linha fina da função sem limite tem a linha dela, por último
    const abertas: TrechoDaLinha[] = opcionais
      .filter((x) => x.funcaoId === f.funcaoId)
      .flatMap((x) => (x.quantas === null ? [{ inicio: x.inicio, fim: x.fim, tipo: 'opcional' as const, aberta: true as const }] : Array.from({ length: x.quantas }, () => ({ inicio: x.inicio, fim: x.fim, tipo: 'opcional' as const }))));
    const finas = abertas.filter((t) => t.tipo === 'opcional' && t.aberta);
    const todos = [...ocupados, ...vagas, ...abertas.filter((t) => !finas.includes(t))];
    if (!todos.length && !finas.length) continue;
    resultado.push({ funcaoId: f.funcaoId, funcao: f.funcao, minimo: f.minimo, linhas: [...(todos.length ? distribuir(todos) : []), ...(finas.length ? distribuir(finas) : [])] });
  }
  return resultado;
}

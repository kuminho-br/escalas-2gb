// As contas dos blocos das unidades de baixo no Efetivo do dia (6.255): da lista da árvore (cada unidade com a mãe e as guarnições do dia) para os blocos aninhados, a linha das que não têm nada no dia
// e a marca "entra no PDF" (marcar um bloco marca tudo o que está dentro dele; todas começam ligadas). Sem tela: o que se decide aqui é testado sem desenhar nada.
import { MAX_UNIDADES_NO_PDF, type ArvoreDoEfetivo } from 'contratos';

export type NoDaArvore = {
  id: string;
  sigla: string;
  /** as guarnições que a unidade tem no dia de serviço (o que a conta pode ver) */
  guarnicoes: number;
  /** quantas camadas abaixo da unidade da tela: a primeira camada é 1 */
  nivel: number;
  filhos: NoDaArvore[];
};

export type BlocosDaArvore = {
  /** os blocos de cima (as unidades logo abaixo da pedida), na ordem da árvore; cada um tem os de dentro */
  raizes: NoDaArvore[];
  /** as unidades que não têm nada no dia, nem elas nem as de dentro: vão numa linha no fim, sem bloco, na ordem da árvore */
  semGuarnicao: string[];
};

/** Quem tem o que mostrar: a unidade com guarnição no dia ou alguma de dentro com. */
const temAlgo = (n: NoDaArvore): boolean => n.guarnicoes > 0 || n.filhos.some(temAlgo);

export function blocosDaArvore(arvore: Pick<ArvoreDoEfetivo, 'unidades'>, unidadeId: string): BlocosDaArvore {
  const nos = new Map(arvore.unidades.map((u) => [u.id, { id: u.id, sigla: u.sigla, guarnicoes: u.guarnicoes, nivel: 0, filhos: [] as NoDaArvore[] }]));
  const raizes: NoDaArvore[] = [];
  for (const u of arvore.unidades) {
    const no = nos.get(u.id)!;
    const mae = u.maeId ? nos.get(u.maeId) : undefined;
    // a de uma mãe que não está na árvore (extinta no dia) sobe para a primeira camada: não some da tela nem do PDF
    if (mae) mae.filhos.push(no);
    else raizes.push(no);
  }
  const descer = (n: NoDaArvore, nivel: number) => {
    n.nivel = nivel;
    for (const f of n.filhos) descer(f, nivel + 1);
  };
  for (const r of raizes) descer(r, 1);
  // cada um sem nada no dia (e sem nada dentro dele) vai para a linha do fim; o resto vira bloco, e os de dentro sem nada saem do bloco da mãe
  const semGuarnicao: string[] = [];
  const podar = (n: NoDaArvore): NoDaArvore | null => {
    if (!temAlgo(n)) {
      // ela e as de dentro dela (nenhuma tem nada no dia), na ordem da árvore
      const todas = (x: NoDaArvore): string[] => [x.sigla, ...x.filhos.flatMap(todas)];
      semGuarnicao.push(...todas(n));
      return null;
    }
    n.filhos = n.filhos.map(podar).filter((f): f is NoDaArvore => f !== null);
    return n;
  };
  // a busca em profundidade da árvore já é a ordem dela: a linha do fim sai nessa ordem
  const vivas = raizes.map(podar).filter((r): r is NoDaArvore => r !== null);
  return { raizes: vivas, semGuarnicao };
}

/** Os que entram no PDF como página: as unidades do bloco (ele e os de dentro) que têm guarnição no dia, na ordem da tela. */
export function paginasDoBloco(n: NoDaArvore): NoDaArvore[] {
  return [...(n.guarnicoes > 0 ? [n] : []), ...n.filhos.flatMap(paginasDoBloco)];
}

export type EstadoDaMarca = 'marcado' | 'nao' | 'parcial';
/** A marca do bloco: ligada se tudo o que está dentro dele está ligado, desligada se nada, e a meio (indeterminada) se só parte. `desmarcadas`: as páginas que a pessoa tirou. */
export function estadoDaMarca(n: NoDaArvore, desmarcadas: Set<string>): EstadoDaMarca {
  const paginas = paginasDoBloco(n);
  const tiradas = paginas.filter((p) => desmarcadas.has(p.id)).length;
  return tiradas === 0 ? 'marcado' : tiradas === paginas.length ? 'nao' : 'parcial';
}

/** Tocar na marca do bloco: se tudo está ligado, desliga tudo o que está dentro; senão (desligado ou a meio), liga tudo. */
export function alternarMarca(n: NoDaArvore, desmarcadas: Set<string>): Set<string> {
  const novo = new Set(desmarcadas);
  const paginas = paginasDoBloco(n);
  if (estadoDaMarca(n, desmarcadas) === 'marcado') for (const p of paginas) novo.add(p.id);
  else for (const p of paginas) novo.delete(p.id);
  return novo;
}

/** As unidades que entram no PDF, na ordem da tela (a árvore em profundidade): as páginas de todos os blocos que seguem ligadas. */
export const unidadesDoPdf = (raizes: NoDaArvore[], desmarcadas: Set<string>): string[] => raizes.flatMap(paginasDoBloco).filter((p) => !desmarcadas.has(p.id)).map((p) => p.id);

/** O PDF passa do limite? (a frase do limite, então, no lugar do botão ligado) */
export const passouDoLimite = (quantas: number): boolean => quantas > MAX_UNIDADES_NO_PDF;

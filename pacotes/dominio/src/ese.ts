// A exportação da escala para o ESE (6.264.2): as regras puras. O que vai ao ESE (uma linha por militar de cada bloco), o que fica de fora e por quê, e a diferença contra a última exportação.
// Sem banco e sem tela: a API lê as alocações, resolve os textos do catálogo do ESE e chama estas funções.

/** Uma linha do ESE: o bloco (OME, ponto-base, grupo, lançamento, turno e dia) e o militar (matrícula, categoria e função). Todos os textos são os do ESE, copiados no momento. */
export type LinhaDoEse = { dia: string; ome: string; pontoBase: string; grupo: string; lancamento: string; turno: string; categoria: string; funcao: string; matricula: string };

export type MotivoDeFora = 'ome' | 'ponto_base' | 'categoria' | 'turno' | 'sem_guarnicao' | 'guarnicao' | 'funcao' | 'so_no_editar' | 'acumulo';

/** Uma alocação com os textos do ESE já resolvidos (`null` quando o cadastro não tem equivalência). `funcao` é nula também quando a marcação é de outro lançamento (a marcação antiga). */
export type AlocacaoParaOEse = {
  alocacaoId: string;
  dia: string;
  /** como está no cadastro do militar: `123456-7` */
  matricula: string;
  ome: string | null;
  pontoBase: string | null;
  categoria: string | null;
  turno: string | null;
  /** a alocação tem guarnição? Sem ela não há grupo nem lançamento */
  temGuarnicao: boolean;
  grupo: string | null;
  lancamento: string | null;
  funcao: string | null;
  /** a função do ESE só existe na tela Editar: a linha não vai (só se lança pela Inclusão) */
  soNoEditar: boolean;
};

const semHifen = (matricula: string) => matricula.replace(/-/g, '');

/** O primeiro motivo que falta, na ordem da conferência; `null` se a alocação vai. */
function motivoDeFora(a: AlocacaoParaOEse): MotivoDeFora | null {
  if (a.ome === null) return 'ome';
  if (a.pontoBase === null) return 'ponto_base';
  if (a.categoria === null) return 'categoria';
  if (a.turno === null) return 'turno';
  if (!a.temGuarnicao) return 'sem_guarnicao';
  if (a.grupo === null || a.lancamento === null) return 'guarnicao';
  if (a.funcao === null) return 'funcao';
  if (a.soNoEditar) return 'so_no_editar';
  return null;
}

const ordem = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * A ordem das linhas (dia, turno, grupo, lançamento, função e matrícula), comparando os textos pelo código dos caracteres: a mesma em qualquer banco e em qualquer navegador. Os blocos do script nascem dela, e o número
 * do bloco é o que o escalante usa para retomar: reler as linhas gravadas tem de dar os mesmos blocos, na mesma ordem.
 */
export function ordenarLinhas<T extends LinhaDoEse>(linhas: T[]): T[] {
  return [...linhas].sort((x, y) => ordem(x.dia, y.dia) || ordem(x.turno, y.turno) || ordem(x.grupo, y.grupo) || ordem(x.lancamento, y.lancamento) || ordem(x.funcao, y.funcao) || ordem(x.matricula, y.matricula));
}

/** A chave de uma linha: todos os campos juntos (a mesma linha tem sempre a mesma chave). Volta à linha por `linhaDaChave`. */
export const chaveDaLinha = (l: LinhaDoEse): string => JSON.stringify([l.dia, l.ome, l.pontoBase, l.grupo, l.lancamento, l.turno, l.categoria, l.funcao, l.matricula]);

export function linhaDaChave(chave: string): LinhaDoEse {
  const [dia, ome, pontoBase, grupo, lancamento, turno, categoria, funcao, matricula] = JSON.parse(chave) as string[];
  return { dia: dia!, ome: ome!, pontoBase: pontoBase!, grupo: grupo!, lancamento: lancamento!, turno: turno!, categoria: categoria!, funcao: funcao!, matricula: matricula! };
}

/**
 * As linhas da exportação e o que ficou de fora. A matrícula perde o hífen. As linhas saem ordenadas por dia, turno, grupo, lançamento, função e matrícula; a mesma linha duas vezes (dois serviços da
 * mesma categoria) vale uma só.
 */
export function montarLinhas(alocacoes: AlocacaoParaOEse[]): { linhas: (LinhaDoEse & { alocacaoId: string })[]; deFora: { alocacaoId: string; motivo: MotivoDeFora }[] } {
  const linhas = new Map<string, LinhaDoEse & { alocacaoId: string }>();
  const deFora: { alocacaoId: string; motivo: MotivoDeFora }[] = [];
  for (const a of alocacoes) {
    const motivo = motivoDeFora(a);
    if (motivo) {
      deFora.push({ alocacaoId: a.alocacaoId, motivo });
      continue;
    }
    const l: LinhaDoEse = { dia: a.dia, ome: a.ome!, pontoBase: a.pontoBase!, grupo: a.grupo!, lancamento: a.lancamento!, turno: a.turno!, categoria: a.categoria!, funcao: a.funcao!, matricula: semHifen(a.matricula) };
    const chave = chaveDaLinha(l);
    if (!linhas.has(chave)) linhas.set(chave, { ...l, alocacaoId: a.alocacaoId });
  }
  return { linhas: ordenarLinhas([...linhas.values()]), deFora };
}

/**
 * O que uma exportação mandou: a completa mandou tudo a incluir; a diferença, o que mudou (e a lista do que o escalante devia tirar à mão). `dia` é o recorte (6.292): o dia só em que ela mexeu, ou `null`
 * quando cobriu o mês inteiro.
 */
export type ExportacaoParaOEsperado = { tipo: 'completa' | 'diferenca'; dia: string | null; incluir: LinhaDoEse[]; tirar: LinhaDoEse[] };

/**
 * O que deveria estar no ESE depois da cadeia de exportações (da mais antiga para a mais nova), dia a dia (6.292). A completa recomeça do zero o que cobriu: o mês inteiro (`dia` nulo) ou só aquele dia, e
 * os outros dias ficam como estavam; depois, a completa e a diferença somam as suas linhas a incluir e tiram as suas a tirar (supõe que o escalante tirou à mão o que ela mandou tirar).
 */
export function esperadoNoEse(cadeia: ExportacaoParaOEsperado[]): Set<string> {
  let esperado = new Set<string>();
  for (const e of cadeia) {
    if (e.tipo === 'completa') esperado = e.dia === null ? new Set() : restringirForaDoDia(esperado, e.dia);
    for (const l of e.tirar) esperado.delete(chaveDaLinha(l));
    for (const l of e.incluir) esperado.add(chaveDaLinha(l));
  }
  return esperado;
}

/** O esperado sem as chaves do dia (o que a completa de um dia recomeça). */
const restringirForaDoDia = (esperado: Set<string>, dia: string): Set<string> => new Set([...esperado].filter((k) => linhaDaChave(k).dia !== dia));

/** O esperado só com as chaves do dia: a diferença de um dia compara só ele. */
export const restringirAoDia = (esperado: Set<string>, dia: string): Set<string> => new Set([...esperado].filter((k) => linhaDaChave(k).dia === dia));

/** As linhas do recorte: com `null`, todas; com um dia, só as dele. */
export const doDia = <T extends LinhaDoEse>(linhas: T[], dia: string | null): T[] => (dia === null ? linhas : linhas.filter((l) => l.dia === dia));

/** O que precisa mudar no ESE para ele ficar igual à escala: a incluir (a escala tem e o ESE não) e a tirar (o ESE deveria ter e a escala não tem). */
export function diferenca(esperado: Set<string>, atuais: LinhaDoEse[]): { incluir: LinhaDoEse[]; tirar: LinhaDoEse[] } {
  const chavesAtuais = new Set(atuais.map(chaveDaLinha));
  return {
    incluir: atuais.filter((l) => !esperado.has(chaveDaLinha(l))),
    tirar: [...esperado].filter((k) => !chavesAtuais.has(k)).map(linhaDaChave),
  };
}

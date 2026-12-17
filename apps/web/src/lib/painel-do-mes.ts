// As contas do Painel do mês (6.139): do mês que a API devolve para as colunas do gráfico, a média (ou o ritmo), a frase do alto e as escolhas guardadas no aparelho.
import { ESTADOS_DO_PAINEL, type EstadoDoPainel, type PainelDoMes } from 'contratos';
import { PALETA_DE_COTA, PALETA_DE_GUARNICAO, SEM_FUNCAO } from './painel-do-mes-cores';

export type Modo = 'servicos' | 'guarnicoes' | 'cotas' | 'funcoes';
export type Medida = 'horas' | 'cotas';
export const MODOS: [Modo, string][] = [['servicos', 'Serviços'], ['guarnicoes', 'Guarnições'], ['cotas', 'Cotas'], ['funcoes', 'Funções']];
export const NOME_DO_ESTADO: Record<EstadoDoPainel, string> = { rascunho: 'Rascunho', previa: 'Prévia', publicada: 'Publicada', retificada: 'Retificada' };

export type ItemDoPainel = {
  /** o nome em minúsculas: é o que a escolha guardada no aparelho usa (o id pode mudar de um mês para outro) */
  chave: string;
  id: string | null;
  nome: string;
  cor: string;
  listrado?: boolean;
  /** vem depois do traço na legenda */
  separado: boolean;
  /** ligado até a pessoa desligar */
  padrao: boolean;
  dica?: string;
  cota?: { quantidade: number; horasPorCota: number; metas: Map<string, number> };
};

export type Fatia = { item: ItemDoPainel; ligada: boolean; valor: number; horas: number; militares: number; vagas: number };
export type Coluna = {
  data: string;
  dia: number;
  /** 0 = domingo */
  semana: number;
  fimDeSemana: boolean;
  feriado: string | null;
  /** o que a coluna mede: as horas (ou as cotas) dos itens ligados */
  valor: number;
  horas: number;
  /** os militares distintos dos itens ligados; no modo Cotas, as vagas preenchidas */
  militares: number;
  /** a meta do dia das cotas ligadas, na medida da coluna (0 = sem meta) */
  meta: number;
  fatias: Fatia[];
};

const chaveDe = (nome: string) => nome.trim().toLowerCase();

/**
 * As funções do modo Funções (6.252) na guarnição escolhida (`guarnicaoId`; nulo é "Todas"): só as que existem nela; "Sem função" vale em qualquer uma.
 */
const funcoesDaGuarnicao = (p: PainelDoMes, guarnicaoId: string | null) => p.funcoes.filter((f) => f.id === null || !guarnicaoId || f.guarnicaoIds.includes(guarnicaoId));

/** A guarnição escolhida no seletor do modo Funções, achada pelo nome guardado no aparelho; sem ela neste mês (ou em "Todas"), é "Todas" (nulo). */
export const guarnicaoDoSeletor = (p: PainelDoMes, guardada: string | null): string | null => (guardada ? (p.guarnicoes.find((g) => chaveDe(g.nome) === guardada)?.id ?? null) : null);

export function itensDoModo(p: PainelDoMes, modo: Modo, guarnicaoId: string | null = null): ItemDoPainel[] {
  if (modo === 'funcoes') {
    return funcoesDaGuarnicao(p, guarnicaoId).map((f) =>
      f.id === null
        ? { chave: 'sem função', id: null, nome: 'Sem função', cor: SEM_FUNCAO, listrado: true, separado: false, padrao: true, dica: 'Sem função (ou sem guarnição e sem função)' }
        : { chave: chaveDe(f.nome), id: f.id, nome: f.nome, cor: PALETA_DE_GUARNICAO[f.ordem % PALETA_DE_GUARNICAO.length]!, separado: false, padrao: true },
    );
  }
  if (modo === 'servicos') {
    return p.servicos.map((s) => {
      const fora = s.expediente || s.semEscala;
      return { chave: chaveDe(s.nome), id: s.id, nome: s.nome, cor: s.cor, separado: fora, padrao: !fora, ...(s.semEscala ? { dica: 'Não usa escala nem guarnição' } : {}) };
    });
  }
  if (modo === 'guarnicoes') {
    return [
      ...p.guarnicoes.map((g) => ({ chave: chaveDe(g.nome), id: g.id, nome: g.nome, cor: PALETA_DE_GUARNICAO[g.ordem % PALETA_DE_GUARNICAO.length]!, separado: false, padrao: true })),
      { chave: 'sem função', id: null, nome: 'Sem função', cor: SEM_FUNCAO, listrado: true, separado: false, padrao: true, dica: 'No turno, sem vaga' },
    ];
  }
  return p.cotas.map((c, i) => ({
    chave: chaveDe(c.nome), id: c.id, nome: c.nome, cor: PALETA_DE_COTA[i % PALETA_DE_COTA.length]!, separado: false, padrao: true, dica: `${c.quantidade} cotas no mês`,
    cota: { quantidade: c.quantidade, horasPorCota: c.horasPorCota, metas: new Map(c.metas.map((m) => [m.data, m.minimo])) },
  }));
}

/** As colunas do mês no modo, com todas as fatias (a desligada continua, para sumir deslizando) e o total só das ligadas. */
export function colunasDoModo(p: PainelDoMes, modo: Modo, ligados: Set<string>, medida: Medida, guarnicaoId: string | null = null): Coluna[] {
  const itens = itensDoModo(p, modo, guarnicaoId);
  const emCotas = modo === 'cotas' && medida === 'cotas';
  const feriados = new Map(p.feriados.map((f) => [f.data, f.descricao]));
  return p.dias.map((d) => {
    const semana = new Date(`${d.data}T00:00:00Z`).getUTCDay();
    const quem = new Set<number>();
    const fatias = itens.map((item): Fatia => {
      const ligada = ligados.has(item.chave);
      if (modo === 'cotas') {
        const x = d.porCota.find((y) => y.id === item.id);
        const vagas = x?.vagas ?? 0;
        return { item, ligada, horas: x?.horas ?? 0, vagas, militares: vagas, valor: emCotas ? vagas : (x?.horas ?? 0) };
      }
      if (modo === 'funcoes') {
        // a função soma as guarnições (ou conta só a escolhida); os militares são os distintos entre as partes
        const partes = d.porFuncao.filter((y) => y.funcaoId === item.id && (!guarnicaoId || y.guarnicaoId === guarnicaoId));
        const dela = new Set(partes.flatMap((y) => y.quem));
        if (ligada) for (const n of dela) quem.add(n);
        const horas = partes.reduce((s, y) => s + y.horas, 0);
        return { item, ligada, horas, vagas: 0, militares: dela.size, valor: horas };
      }
      const x = (modo === 'servicos' ? d.porServico : d.porGuarnicao).find((y) => y.id === item.id);
      if (ligada) for (const n of x?.quem ?? []) quem.add(n);
      return { item, ligada, horas: x?.horas ?? 0, vagas: 0, militares: x?.militares ?? 0, valor: x?.horas ?? 0 };
    });
    const ligadas = fatias.filter((f) => f.ligada);
    const soma = (de: (f: Fatia) => number) => ligadas.reduce((s, f) => s + de(f), 0);
    const meta = modo === 'cotas' ? soma((f) => (f.item.cota?.metas.get(d.data) ?? 0) * (emCotas ? 1 : f.item.cota!.horasPorCota)) : 0;
    return {
      data: d.data, dia: Number(d.data.slice(8, 10)), semana, fimDeSemana: semana === 0 || semana === 6, feriado: feriados.get(d.data) ?? null,
      valor: soma((f) => f.valor), horas: soma((f) => f.horas), militares: modo === 'cotas' ? soma((f) => f.vagas) : quem.size, meta, fatias,
    };
  });
}

export const totalDoMes = (colunas: Coluna[]): number => colunas.reduce((s, c) => s + c.valor, 0);
export const mediaDoMes = (colunas: Coluna[]): number => (colunas.length ? totalDoMes(colunas) / colunas.length : 0);

/** O total do mês de cada item, ligado ou não (o número ao lado do nome na legenda). */
export function totaisPorItem(colunas: Coluna[]): Map<string, { valor: number; horas: number; vagas: number }> {
  const m = new Map<string, { valor: number; horas: number; vagas: number }>();
  for (const c of colunas) {
    for (const f of c.fatias) {
      const t = m.get(f.item.chave) ?? { valor: 0, horas: 0, vagas: 0 };
      t.valor += f.valor;
      t.horas += f.horas;
      t.vagas += f.vagas;
      m.set(f.item.chave, t);
    }
  }
  return m;
}

/** A quantidade do mês das cotas ligadas, na medida da coluna. */
const quantidadeDasCotas = (itens: ItemDoPainel[], ligados: Set<string>, medida: Medida) =>
  itens.filter((i) => ligados.has(i.chave) && i.cota).reduce((s, i) => s + i.cota!.quantidade * (medida === 'cotas' ? 1 : i.cota!.horasPorCota), 0);

/** A linha de referência: a média do mês ou, no modo Cotas, o ritmo (a quantidade do mês dividida pelos dias). */
export function referenciaDoMes(p: PainelDoMes, modo: Modo, ligados: Set<string>, medida: Medida, colunas: Coluna[]): number {
  // o modo Funções (6.252) mostra só o que está escalado: sem linha de referência
  if (modo === 'funcoes') return 0;
  if (modo !== 'cotas') return mediaDoMes(colunas);
  return colunas.length ? quantidadeDasCotas(itensDoModo(p, modo), ligados, medida) / colunas.length : 0;
}

/** O teto do gráfico e o passo do eixo. */
export function escalaDoGrafico(maximo: number, referencia: number, emCotas: boolean): { teto: number; passo: number } {
  const alvo = Math.max(maximo, referencia);
  const passo = emCotas ? (alvo > 40 ? 10 : alvo > 16 ? 4 : alvo > 8 ? 2 : 1) : alvo > 1200 ? 400 : alvo > 600 ? 200 : alvo > 300 ? 100 : 50;
  return { passo, teto: Math.max(passo, Math.ceil((alvo * 1.08) / passo) * passo) };
}

export const porCento = (a: number, b: number): number => (b ? Math.min(100, (100 * a) / b) : 0);

// ---------------- os textos
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const SEMANA_LONGA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const nomeDoMes = (mes: string) => MESES[Number(mes.slice(5, 7)) - 1]!;
/** "sáb 12" */
export const diaCurto = (c: Coluna) => `${SEMANA[c.semana]} ${c.dia}`;
/** "sábado 12" */
export const diaLongo = (c: Coluna) => `${SEMANA_LONGA[c.semana]} ${c.dia}`;
export const diaDaSemana = (c: Coluna) => SEMANA_LONGA[c.semana]!;

export const numero = (n: number) => Math.round(n).toLocaleString('pt-BR');
export const comDecimal = (n: number) => (Math.round(n * 10) / 10).toLocaleString('pt-BR');
export const emHoras = (n: number) => `${numero(n)} h`;
/** O valor na medida da coluna: "144 h" ou "4 cotas". */
export const comUnidade = (n: number, emCotas: boolean) => (!emCotas ? emHoras(n) : `${comDecimal(n)}${Math.round(n * 10) === 10 ? ' cota' : ' cotas'}`);
export const militaresPorExtenso = (n: number) => `${numero(n)}${n === 1 ? ' militar' : ' militares'}`;
export const cotasPorExtenso = (n: number) => `${numero(n)}${n === 1 ? ' cota' : ' cotas'}`;

export type Pedaco = string | { forte: string } | { dia: number; rotulo: string };

/** O dia mais cheio e o mais vazio (o primeiro de cada, se empatar). */
export function picoEVale(colunas: Coluna[]): { pico: Coluna; vale: Coluna } | null {
  if (!colunas.length) return null;
  let pico = colunas[0]!;
  let vale = colunas[0]!;
  for (const c of colunas) {
    if (c.valor > pico.valor) pico = c;
    if (c.valor < vale.valor) vale = c;
  }
  return { pico, vale };
}

/** A frase do alto, que muda com o modo; `vazia` quando não há o que contar. */
export function fraseDoMes({ p, modo, ligados, medida, colunas, guarnicaoId = null }: { p: PainelDoMes; modo: Modo; ligados: Set<string>; medida: Medida; colunas: Coluna[]; guarnicaoId?: string | null }): { vazia: boolean; pedacos: Pedaco[] } {
  const mes = nomeDoMes(p.mes);
  const todos = itensDoModo(p, modo, guarnicaoId);
  const itens = todos.filter((i) => ligados.has(i.chave));
  // o mês sem nada não tem item para ligar: é mês vazio
  if (todos.length && !itens.length) return { vazia: true, pedacos: ['Nenhum item ligado. Ligue um na legenda para ver o mês.'] };
  const total = totalDoMes(colunas);
  if (!total) return { vazia: true, pedacos: [`Nada lançado em ${mes} no que está ligado.`] };
  const emCotas = modo === 'cotas' && medida === 'cotas';
  const { pico, vale } = picoEVale(colunas)!;
  const doDia = (c: Coluna): Pedaco[] => [{ dia: c.dia, rotulo: diaCurto(c) }, ` (${comUnidade(c.valor, emCotas)})`];
  const extremos: Pedaco[] = [' O dia mais cheio é ', ...doDia(pico), '; o mais vazio, ', ...doDia(vale), '.'];
  const media = mediaDoMes(colunas);
  if (modo === 'servicos') {
    return { vazia: false, pedacos: [`${maiuscula(mes)} tem `, { forte: emHoras(total) }, ' lançadas, ', { forte: emHoras(media) }, ' por dia em média.', ...extremos] };
  }
  const totais = totaisPorItem(colunas);
  if (modo === 'funcoes') {
    // só o que está escalado, sem comparar com nada (nem o mínimo da composição, nem a média, nem um dia com o outro)
    const nomeada = guarnicaoId ? p.guarnicoes.find((g) => g.id === guarnicaoId)?.nome : null;
    const maior = itens.filter((i) => i.id !== null).reduce<ItemDoPainel | null>((m, i) => (!m || totais.get(i.chave)!.horas > totais.get(m.chave)!.horas ? i : m), null);
    const semFuncao = itens.find((i) => i.id === null);
    return {
      vazia: false,
      pedacos: [
        `${maiuscula(mes)} tem `, { forte: emHoras(total) }, nomeada ? ` escaladas na ${nomeada}, nas funções ligadas.` : ' escaladas nas funções ligadas.',
        ...(maior && totais.get(maior.chave)!.horas > 0 ? [' A que mais teve foi ', { forte: maior.nome }, ` (${emHoras(totais.get(maior.chave)!.horas)}).`] : []),
        ...(semFuncao && totais.get(semFuncao.chave)!.horas > 0 ? [' Ficaram ', { forte: emHoras(totais.get(semFuncao.chave)!.horas) }, ' sem função.'] : []),
      ],
    };
  }
  if (modo === 'guarnicoes') {
    const guarnicoes = itens.filter((i) => i.id !== null);
    const maior = guarnicoes.reduce<ItemDoPainel | null>((m, i) => (!m || totais.get(i.chave)!.horas > totais.get(m.chave)!.horas ? i : m), null);
    const semFuncao = itens.find((i) => i.id === null);
    return {
      vazia: false,
      pedacos: [
        `${maiuscula(mes)} tem `, { forte: emHoras(total) }, ' nas guarnições ligadas, ', { forte: emHoras(media) }, ' por dia em média.',
        ...(maior ? [' A que mais recebeu foi ', { forte: maior.nome }, ` (${emHoras(totais.get(maior.chave)!.horas)}).`] : []),
        ...(semFuncao ? [' Ficaram ', { forte: emHoras(totais.get(semFuncao.chave)!.horas) }, ' sem função.'] : []),
        ...extremos,
      ],
    };
  }
  const quantidade = quantidadeDasCotas(itens, ligados, medida);
  const partes = itens.map((i) => `${i.nome} ${numero(totais.get(i.chave)!.valor)} de ${numero(i.cota!.quantidade * (emCotas ? 1 : i.cota!.horasPorCota))}`);
  const percentual = quantidade ? Math.round((100 * total) / quantidade) : 0;
  return {
    vazia: false,
    pedacos: [
      `${maiuscula(mes)} usou `, { forte: emCotas ? numero(total) : emHoras(total) }, ' das ', { forte: emCotas ? `${numero(quantidade)} cotas` : `${emHoras(quantidade)} de cotas` },
      ` ligadas (${percentual}%): ${partes.join(', ')}.`, ' O dia que mais usou foi ', ...doDia(pico), '; o que menos, ', ...doDia(vale), '.',
    ],
  };
}

// ---------------- as escolhas guardadas no aparelho, por pessoa
export type PreferenciasDoPainel = {
  modo: Modo;
  /** a medida do modo Cotas */
  medida: Medida;
  /** só o que a pessoa ligou ou desligou, pela chave do item, em cada modo */
  ligados: Record<Modo, Record<string, boolean>>;
  estados: Record<EstadoDoPainel, boolean>;
  /** a guarnição do seletor do modo Funções (6.252), pelo nome em minúsculas; nulo é "Todas" */
  guarnicaoDasFuncoes: string | null;
};

const padrao = (): PreferenciasDoPainel => ({
  modo: 'servicos', medida: 'horas', ligados: { servicos: {}, guarnicoes: {}, cotas: {}, funcoes: {} }, estados: { rascunho: true, previa: true, publicada: true, retificada: true }, guarnicaoDasFuncoes: null,
});
const chaveDoAparelho = (usuarioId: string) => `painel-do-mes:${usuarioId}`;

const soBooleanos = (v: unknown): Record<string, boolean> =>
  v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter((e): e is [string, boolean] => typeof e[1] === 'boolean')) : {};

export function lerPreferencias(usuarioId: string): PreferenciasDoPainel {
  const p = padrao();
  try {
    const g = JSON.parse(localStorage.getItem(chaveDoAparelho(usuarioId)) ?? 'null') as Partial<PreferenciasDoPainel> | null;
    if (!g) return p;
    if (MODOS.some(([m]) => m === g.modo)) p.modo = g.modo!;
    if (g.medida === 'cotas') p.medida = 'cotas';
    for (const [m] of MODOS) p.ligados[m] = soBooleanos(g.ligados?.[m]);
    const estados = soBooleanos(g.estados);
    for (const e of ESTADOS_DO_PAINEL) p.estados[e] = estados[e] ?? true;
    // as escolhas de antes do modo Funções não têm a guarnição: "Todas"
    if (typeof g.guarnicaoDasFuncoes === 'string' && g.guarnicaoDasFuncoes) p.guarnicaoDasFuncoes = g.guarnicaoDasFuncoes;
  } catch {
    // sem armazenamento (janela privada) ou com um valor estranho: o padrão
  }
  return p;
}

export function guardarPreferencias(usuarioId: string, p: PreferenciasDoPainel): void {
  try {
    localStorage.setItem(chaveDoAparelho(usuarioId), JSON.stringify(p));
  } catch {
    // sem armazenamento: a escolha vale só enquanto a tela está aberta
  }
}

/** As chaves dos itens ligados no modo (o que a pessoa escolheu ou, sem escolha, o padrão do item). */
export const chavesLigadas = (itens: ItemDoPainel[], escolhas: Record<string, boolean>): Set<string> => new Set(itens.filter((i) => escolhas[i.chave] ?? i.padrao).map((i) => i.chave));

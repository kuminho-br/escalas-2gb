// Voluntariado lançado à mão por faixa de horário: a disponibilidade do mês como um mapa "aaaa-mm-dd" → faixas do dia (em minutos,
// [início, fim)). Os blocos são os do dia (vêm da API, tirados dos serviços que pedem voluntariado); aqui só se marca, desmarca e conta.
import type { DiaDoVoluntariado, FaixaDeDisponibilidade, MarcacaoDoVoluntariado, MilitarDoVoluntariado, SecaoDoVoluntariado, ServicoNoVoluntariado, VoluntariadoDoMilitar } from 'contratos';
import { diaDaSemana, diasDoMes, unirFaixas, type Faixa } from 'dominio';

export type Marcas = Map<string, Faixa[]>;
export type Estado = 'cheio' | 'parcial' | 'vazio';

const DIA = 1440;
export const horaDe = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const minutosDe = (hora: string): number => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));

/** As faixas do dia, unidas. */
const doDia = (c: Marcas, dia: string): Faixa[] => unirFaixas(c.get(dia) ?? []);

/** Quanto do bloco está marcado no dia: "cheio" se todo, "parcial" se um pedaço, "vazio" se nada. */
export function estadoDoBloco(c: Marcas, dia: string, bloco: Faixa): Estado {
  const faixas = doDia(c, dia);
  const coberto = (min: number) => faixas.some((f) => f.inicio <= min && min < f.fim);
  let dentro = 0;
  for (let m = bloco.inicio; m < bloco.fim; m++) if (coberto(m)) dentro++;
  if (dentro === 0) return 'vazio';
  return dentro === bloco.fim - bloco.inicio ? 'cheio' : 'parcial';
}

/** As faixas sem o trecho do bloco (o que passa das pontas do bloco fica). */
const semOBloco = (faixas: Faixa[], { inicio, fim }: Faixa): Faixa[] =>
  faixas.flatMap((f) => {
    if (f.fim <= inicio || f.inicio >= fim) return [f];
    const pedacos: Faixa[] = [];
    if (f.inicio < inicio) pedacos.push({ inicio: f.inicio, fim: inicio });
    if (f.fim > fim) pedacos.push({ inicio: fim, fim: f.fim });
    return pedacos;
  });

/** Cheio tira o bloco; vazio ou parcial marca o bloco inteiro. */
export function alternarBloco(c: Marcas, dia: string, bloco: Faixa): Marcas {
  const novo: Marcas = new Map(c);
  const resto = semOBloco(novo.get(dia) ?? [], bloco);
  if (estadoDoBloco(c, dia, bloco) !== 'cheio') resto.push({ inicio: bloco.inicio, fim: bloco.fim });
  novo.set(dia, unirFaixas(resto));
  return novo;
}

/** Tira o bloco, esteja ele cheio ou parcial (arrastar para desmarcar não pode marcar o que estava pela metade). */
export function tirarBloco(c: Marcas, dia: string, bloco: Faixa): Marcas {
  const novo: Marcas = new Map(c);
  novo.set(dia, unirFaixas(semOBloco(novo.get(dia) ?? [], bloco)));
  return novo;
}

/** Os sábados e domingos do mês. */
export const fimDeSemana = (mes: string): string[] => diasDoMes(mes).filter((d) => diaDaSemana(d) === 0 || diaDaSemana(d) === 6);

/** O dia N do mês anterior vira o dia N do mês; dia que não existe no mês (31 de outubro em novembro) é descartado. */
export function copiarDoMes(anterior: FaixaDeDisponibilidade[], mes: string): Marcas {
  const existentes = new Set(diasDoMes(mes));
  const novo: Marcas = new Map();
  for (const f of anterior) {
    const dia = `${mes}-${f.data.slice(8)}`;
    if (existentes.has(dia)) novo.set(dia, unirFaixas([...(novo.get(dia) ?? []), { inicio: minutosDe(f.inicio), fim: minutosDe(f.fim) }]));
  }
  return novo;
}

/** As faixas de cada dia, unidas e em horas "HH:MM" (fim 24h vai como "24:00"). */
export function faixasParaEnviar(c: Marcas): FaixaDeDisponibilidade[] {
  return [...c.keys()].sort().flatMap((data) => doDia(c, data).map((f) => ({ data, inicio: horaDe(f.inicio), fim: horaDe(f.fim) === '00:00' ? '24:00' : horaDe(f.fim) })));
}

/** Horas e dias do mês marcados: "12 horas em 2 dias.", "7 horas e 30 minutos em 1 dia.", "Nenhum horário marcado.". */
export function textoDoRodape(c: Marcas): string {
  let minutos = 0;
  let dias = 0;
  for (const d of c.keys()) {
    const faixas = doDia(c, d);
    if (faixas.length === 0) continue;
    dias++;
    minutos += faixas.reduce((t, f) => t + (f.fim - f.inicio), 0);
  }
  if (minutos === 0) return 'Nenhum horário marcado.';
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  const partes = [horas > 0 ? `${horas} ${horas === 1 ? 'hora' : 'horas'}` : '', resto > 0 ? `${resto} ${resto === 1 ? 'minuto' : 'minutos'}` : ''].filter(Boolean);
  return `${partes.join(' e ')} em ${dias} ${dias === 1 ? 'dia' : 'dias'}.`;
}

/** Os dias do mês em que a disponibilidade não está marcada no dia (para o atalho de folgas). */
export const diasComHorario = (c: Marcas): string[] => [...c.keys()].filter((d) => doDia(c, d).length > 0).sort();

/** O conjunto de marcas vindo do servidor. */
export function marcasDoServidor(faixas: FaixaDeDisponibilidade[]): Marcas {
  const novo: Marcas = new Map();
  for (const f of faixas) novo.set(f.data, unirFaixas([...(novo.get(f.data) ?? []), { inicio: minutosDe(f.inicio), fim: minutosDe(f.fim) }]));
  return novo;
}

/** Os cortes do dia: os começos e os fins dos blocos (os blocos cobrem o dia inteiro, então uma faixa que começa e termina num corte é feita de blocos inteiros). */
export const cortesDosBlocos = (blocos: Faixa[]): number[] => [...new Set(blocos.flatMap((b) => [b.inicio, b.fim]))].sort((a, b) => a - b);

const alinhada = (f: Faixa, cortes: number[]) => cortes.includes(f.inicio) && cortes.includes(f.fim);

/** As faixas do dia que não são feitas de blocos inteiros (começam ou terminam fora de um corte): os "outros horários" do dia, unidas e em ordem. */
export const faixasForaDosBlocos = (c: Marcas, dia: string, cortes: number[]): Faixa[] => doDia(c, dia).filter((f) => !alinhada(f, cortes));

/** Marca o bloco (sem inverter: quem já tem o bloco inteiro fica como está). */
export function marcarBloco(c: Marcas, dia: string, bloco: Faixa): Marcas {
  const novo: Marcas = new Map(c);
  novo.set(dia, unirFaixas([...(novo.get(dia) ?? []), { inicio: bloco.inicio, fim: bloco.fim }]));
  return novo;
}

/** As duas camadas do mês juntas: o que o militar marcou em blocos inteiros e os outros horários; o que encosta ou cobre vira uma faixa só. */
export function juntar(marcas: Marcas, extras: Marcas): Marcas {
  const novo: Marcas = new Map();
  for (const d of new Set([...marcas.keys(), ...extras.keys()])) novo.set(d, unirFaixas([...(marcas.get(d) ?? []), ...(extras.get(d) ?? [])]));
  return novo;
}

/**
 * Separa o mês marcado em duas camadas: os blocos inteiros (o que a faixa cobre de blocos do dia) e os outros horários (o que sobra fora deles). O calendário edita cada
 * camada por um caminho (os blocos, pelos cliques; os outros horários, pelo painel do dia), e `juntar` devolve o mês inteiro, sem uma camada desfazer a outra.
 */
export function dividirMarcas(c: Marcas, blocos: Faixa[]): { marcas: Marcas; extras: Marcas } {
  const marcas: Marcas = new Map();
  const extras: Marcas = new Map();
  for (const dia of c.keys()) {
    const faixas = doDia(c, dia);
    const inteiros = blocos.filter((b) => faixas.some((f) => f.inicio <= b.inicio && b.fim <= f.fim));
    if (inteiros.length) marcas.set(dia, unirFaixas(inteiros));
    const resto = unirFaixas(inteiros.reduce((r, b) => semOBloco(r, b), faixas));
    if (resto.length) extras.set(dia, resto);
  }
  return { marcas, extras };
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
/** Um horário digitado: o erro de cada campo (null = valeu) e as faixas em minutos quando os dois estão certos. `fim` aceita "24:00", e "00:00" também vale como 24:00 (das 20:00 às 00:00). */
export function validarHorario(inicio: string, fim: string): { erroInicio: string | null; erroFim: string | null; faixa: Faixa | null } {
  const formato = 'Use a hora no formato HH:MM.';
  // o campo vazio diz o que falta; a hora mal escrita diz como escrever
  const erroInicio = inicio.trim() === '' ? 'Falta a hora do início.' : HORA.test(inicio) ? null : formato;
  const erroFim = fim.trim() === '' ? 'Falta a hora do fim.' : HORA.test(fim) || fim === '24:00' ? null : formato;
  if (erroInicio || erroFim) return { erroInicio, erroFim, faixa: null };
  // "00:00" no fim é a meia-noite que fecha o dia; início e fim iguais (também 00:00 e 00:00) não são um horário
  if (inicio === fim) return { erroInicio: null, erroFim: 'O fim precisa ser depois do início.', faixa: null };
  const faixa = { inicio: minutosDe(inicio), fim: fim === '00:00' ? 1440 : minutosDe(fim) };
  if (faixa.fim <= faixa.inicio) return { erroInicio: null, erroFim: 'O fim precisa ser depois do início.', faixa: null };
  return { erroInicio: null, erroFim: null, faixa };
}

/** Como o serviço pega o bloco (6.186.1): livre, marcado, ocupado por um serviço, ou marcado e travado (a marca fica porque um serviço que considera o voluntariado a usa). */
export type SituacaoDoBloco = 'livre' | 'marcado' | 'ocupado' | 'travado';

const fimEmMinutos = (hora: string) => (hora === '24:00' ? DIA : minutosDe(hora));
const toca = (a: Faixa, b: Faixa) => a.inicio < b.fim && b.inicio < a.fim;

/** Os serviços do dia que tocam o bloco, mesmo em parte. */
export const servicosDoBloco = (servicos: ServicoNoVoluntariado[], dia: string, bloco: Faixa): ServicoNoVoluntariado[] =>
  servicos.filter((s) => s.data === dia && toca({ inicio: minutosDe(s.inicio), fim: fimEmMinutos(s.fim) }, bloco));

/** O texto do serviço em rascunho (6.276): a dica, o nome do bloco e o recado do toque o levam, seguido do rótulo do serviço. */
export const TEXTO_DO_RASCUNHO = 'Em rascunho: ainda pode mudar.';

/**
 * Os serviços em rascunho (6.276) que tocam o bloco no dia, só para a tela os desenhar: eles não entram em `situacaoDoBloco` nem em nenhuma conta de marcar. Quando um serviço que vale toca o mesmo
 * bloco, a lista vem vazia: vale o desenho do que vale (cinza ou cadeado), sem o fio por cima.
 */
export const rascunhosDoBloco = (rascunhos: ServicoNoVoluntariado[], servicos: ServicoNoVoluntariado[], dia: string, bloco: Faixa): ServicoNoVoluntariado[] =>
  servicosDoBloco(servicos, dia, bloco).length > 0 ? [] : servicosDoBloco(rascunhos, dia, bloco);

/**
 * A situação do bloco no dia: com serviço que o toque, travado se há marca no bloco e um dos serviços considera o voluntariado; senão ocupado; sem serviço, marcado (mesmo que em parte) ou livre. `servico` é o que explica:
 * o que considera, no travado; o primeiro que toca, no ocupado.
 */
export function situacaoDoBloco(dia: string, bloco: Faixa, marcas: Marcas, servicos: ServicoNoVoluntariado[]): { situacao: SituacaoDoBloco; servico?: ServicoNoVoluntariado } {
  const marcado = estadoDoBloco(marcas, dia, bloco) !== 'vazio';
  const dele = servicosDoBloco(servicos, dia, bloco);
  if (dele.length === 0) return { situacao: marcado ? 'marcado' : 'livre' };
  const voluntario = dele.find((s) => s.consideraVoluntariado);
  return marcado && voluntario ? { situacao: 'travado', servico: voluntario } : { situacao: 'ocupado', servico: dele[0] };
}

const assinaturaDoDia = (c: Marcas, dia: string) => JSON.stringify(faixasParaEnviar(new Map([[dia, c.get(dia) ?? []]])));

/** Só os dias cujas faixas mudaram, com as faixas novas do dia inteiro (vazio apaga o dia): o corpo do `PATCH`. */
export function diasMudados(antes: Marcas, depois: Marcas): DiaDoVoluntariado[] {
  return [...new Set([...antes.keys(), ...depois.keys()])]
    .sort()
    .filter((d) => assinaturaDoDia(antes, d) !== assinaturaDoDia(depois, d))
    .map((data) => ({ data, faixas: faixasParaEnviar(new Map([[data, depois.get(data) ?? []]])).map(({ inicio, fim }) => ({ inicio, fim })) }));
}

/** A parte das faixas que cai nos blocos em que há serviço no dia: o "Limpar" e o "Copiar" não a tiram (a marca travada fica; o resto do bloco com serviço não tem marca). */
export function faixasSoNosServicos(faixas: Faixa[], blocos: Faixa[], dia: string, servicos: ServicoNoVoluntariado[]): Faixa[] {
  const comServico = blocos.filter((b) => servicosDoBloco(servicos, dia, b).length > 0);
  return unirFaixas(faixas.flatMap((f) => comServico.filter((b) => toca(f, b)).map((b) => ({ inicio: Math.max(f.inicio, b.inicio), fim: Math.min(f.fim, b.fim) }))));
}

/** O último dia do mês seguinte ao de `hoje` ("aaaa-mm-dd"): até onde se edita. */
export function fimDoMesSeguinte(hoje: string): string {
  const [a, m] = hoje.split('-').map(Number) as [number, number];
  const fim = new Date(Date.UTC(a, m + 1, 0));
  return fim.toISOString().slice(0, 10);
}

/**
 * O servidor trouxe o mês de novo e há mudança por salvar (a gravação foi recusada porque o militar acabou de ser escalado, o dia passou, outra pessoa gravou): o dia que a pessoa não mudou, ou que já
 * não se edita, fica como o servidor tem; o dia mudado fica com o que ela fez fora dos blocos com serviço, e nos blocos com serviço vale o do servidor (não dá para mexer neles, e o que ficasse ali
 * seria recusado para sempre). `base` é o mês de onde a pessoa partiu.
 */
export function mesclarComOServidor(local: Marcas, base: Marcas, servidor: Marcas, blocos: Faixa[], servicos: ServicoNoVoluntariado[], editavel: (dia: string) => boolean): Marcas {
  const novo: Marcas = new Map(servidor);
  for (const { data } of diasMudados(base, local)) {
    if (!editavel(data)) continue;
    let fora: Marcas = new Map([[data, doDia(local, data)]]);
    for (const b of blocos) if (servicosDoBloco(servicos, data, b).length > 0) fora = tirarBloco(fora, data, b);
    const faixas = unirFaixas([...faixasSoNosServicos(doDia(servidor, data), blocos, data, servicos), ...doDia(fora, data)]);
    if (faixas.length) novo.set(data, faixas);
    else novo.delete(data);
  }
  return novo;
}

/** O mês sem o que ficou por baixo de um bloco cinza (6.191): a marca antiga que um serviço que não considera o voluntariado cobre não aparece, então não entra na conta das horas. */
export function semOsBlocosCinzas(c: Marcas, blocos: Faixa[], servicos: ServicoNoVoluntariado[]): Marcas {
  let novo = c;
  for (const dia of c.keys()) for (const b of blocos) if (situacaoDoBloco(dia, b, c, servicos).situacao === 'ocupado') novo = tirarBloco(novo, dia, b);
  return novo;
}


/** O que a dica de um pedaço do escalante diz: "marcado por Cb FONSECA em 18/12" ou, sem saber quem foi (linhas antigas e importadas), "marcado pelo escalante". */
export function textoDaMarcaDoEscalante(m: Pick<MarcacaoDoVoluntariado, 'quem' | 'em'>): string {
  if (!m.quem) return 'marcado pelo escalante';
  return m.em ? `marcado por ${m.quem} em ${m.em.slice(8, 10)}/${m.em.slice(5, 7)}` : `marcado por ${m.quem}`;
}

/** Um pedaço pintado dentro do bloco: de quem é (cheio ou listrado) e, no do escalante, o que a dica diz. */
export type Pintura = Faixa & { por: 'militar' | 'escalante'; texto: string | null };

const entre = (a: Faixa[], b: Faixa[]): Faixa[] => a.flatMap((x) => b.map((y) => ({ inicio: Math.max(x.inicio, y.inicio), fim: Math.min(x.fim, y.fim) })).filter((p) => p.fim > p.inicio));
const menos = (a: Faixa[], b: Faixa[]): Faixa[] =>
  b.reduce((sobra, y) => sobra.flatMap((x) => [{ inicio: x.inicio, fim: Math.min(x.fim, y.inicio) }, { inicio: Math.max(x.inicio, y.fim), fim: x.fim }].filter((p) => p.fim > p.inicio)), a);

/**
 * Os pedaços do bloco que se pintam (6.262): só o que está marcado dentro dele, cada pedaço com o desenho de quem marcou. O que o servidor diz vem de `marcacoes`; o que está marcado na tela e o servidor
 * ainda não tem (a marca nova) é de quem está com a tela aberta (`proprio`: do militar, cheio; senão do escalante, listrado); o que o servidor tem sem marcação conhecida fica como do militar.
 */
export function pinturaDoBloco(marcadas: Marcas, servidor: Marcas, marcacoes: MarcacaoDoVoluntariado[], dia: string, bloco: Faixa, proprio: boolean): Pintura[] {
  const naTela = entre(doDia(marcadas, dia), [bloco]);
  const conhecidas = marcacoes.filter((m) => m.data === dia).map((m) => ({ m, f: { inicio: minutosDe(m.inicio), fim: fimEmMinutos(m.fim) } }));
  const doServidor = conhecidas.flatMap(({ m, f }) =>
    entre(naTela, [f]).map((p): Pintura => ({ ...p, por: m.por, texto: m.por === 'escalante' ? textoDaMarcaDoEscalante(m) : null })),
  );
  const resto = menos(naTela, conhecidas.map(({ f }) => f));
  const semMarcacao = entre(resto, doDia(servidor, dia)).map((p): Pintura => ({ ...p, por: 'militar', texto: null }));
  const novas = menos(resto, doDia(servidor, dia)).map((p): Pintura => ({ ...p, por: proprio ? 'militar' : 'escalante', texto: null }));
  return [...doServidor, ...semMarcacao, ...novas].sort((a, b) => a.inicio - b.inicio);
}

// Permutas (6.85): dois militares trocam dois serviços do mesmo mês; o gestor da unidade autoriza no sistema. Autorizar troca o `militar_id` das duas alocações no lugar: a alocação, com a vaga,
// continua a mesma. A conferência das regras de alocação roda DEPOIS da troca, na mesma transação, e uma recusa desfaz tudo; conferir antes de gravar é a mesma função num savepoint que volta atrás.
import { MOTIVO_DA_RECUSA_DO_COLEGA, mesPorExtenso, nomeDoMes, somarMeses, type ConferenciaDaPermuta, type ConferenciaDoDesfazer, type ItemDaPermuta, type MinhaPermuta, type NovaPermuta, type ListaDeTroca, type OpcoesDaPermuta, type OpcoesDoPedido, type OutroMesDaPermuta, type Permuta, type ServicoQuePodeTrocar, type SituacaoDaPermuta } from 'contratos';
import { duracaoMinutos, motivoDaCnh, type ValorParametro } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { hojeRecife, somarDias } from '../datas.ts';
import { parametrosEmVigor } from '../cadastros/configuracoes.ts';
import { versaoNoMes } from '../cadastros/guarnicoes-regras.ts';
import { versoesEmVigor } from '../cadastros/guarnicoes.ts';
import { Recusa, cabeMaisUm } from '../escala/alocacoes.ts';
import { juntadaDe } from './documento-sei.ts';
import { comMemoria, conferenciaDeFora, JA_ESCALADO, lerLeiturasDoMes, NAO_LOTADO, SEM_VOLUNTARIADO, type RegraRelevavel } from '../escala/elegibilidade.ts';

export const MSG_ESCALA_MUDOU_DESDE_O_REGISTRO = 'A escala mudou desde o registro. Registre a permuta de novo.';
export const MSG_NAO_DA_PARA_DESFAZER = 'Alguém mexeu num dos dois serviços depois da permuta. Não dá para desfazer.';
export const MSG_JA_NUMA_PERMUTA = 'Este serviço já está numa permuta.';
const msgAcumulos = (verbo: 'permutar' | 'desfazer') => `Tire os acúmulos na escala antes de ${verbo}.`;
const MSG_ACUMULOS = msgAcumulos('permutar');
const MSG_MESMA_SECAO = 'As duas alocações precisam ser da mesma seção.';
const MSG_SO_AUTORIZADA = 'Só se desfaz uma permuta autorizada.';
const MSG_JA_DECIDIDA = 'Esta permuta já foi decidida.';
const MSG_SERVICO_PASSADO = 'Este serviço já passou. Peça ao gestor, que registra pela Grade.';
const MSG_SERVICO_NAO_EXISTE = 'Um dos serviços não existe mais. Atualize a tela.';
const MSG_EXPEDIENTE = 'Expediente não entra em permuta.';
// decisão de 08/12 (6.140.1): a permuta mudaria o saldo de cada oficial
export const MSG_OFICIAIS = 'Os serviços da escala dos oficiais não entram em permuta.';
const dosOficiais = (x: { distribuicao: string }) => x.distribuicao === 'rodada_de_cotas';
const MOTIVO_NUMA_PERMUTA = 'Já está numa permuta.';
const MOTIVO_ACUMULO = 'Tem acúmulo.';
const COMECO_MESES_DESLIGADA = 'A troca entre meses está desligada nesta unidade';
/** A recusa da troca entre meses diz o mês cuja chave foi lida (9.4.1): "…nesta unidade em fevereiro de 2027." */
export const msgMesesDesligada = (mes: string) => `${COMECO_MESES_DESLIGADA} em ${mesPorExtenso(mes)}.`;
/** A frase é a da recusa dos meses (qualquer mês)? A rota do outro mês a devolve como erro do pedido (400). */
export const ehMesesDesligada = (frase: string) => frase.startsWith(COMECO_MESES_DESLIGADA);
export const MSG_MESMO_MES = 'Escolha um dia de outro mês: os deste mês estão na Grade.';
const MSG_ESCALA_FECHADA = 'A escala deste serviço ainda não foi aberta.';
// 6.324: com a chave ligada, o pedido do militar passa e o gestor lê estas frases na permuta
const AVISO_ESCALA_FECHADA = 'A escala de um dos serviços ainda não foi aberta.';
const dataPorExtenso = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`;
const avisoDoServicoPassado = (data: string) => `O serviço de ${dataPorExtenso(data)} já passou.`;
/** A mesma frase uma vez só: os dois serviços já passados no mesmo dia dão o mesmo aviso (6.325). */
const semRepetir = (frases: string[]) => [...new Set(frases)];
// o SQL do aviso recalculado no aceite e na autorização: mantém os avisos do pedido do militar que a permuta já guarda (as duas frases acima) e acrescenta os de agora, sem ler a linha antes
const REGEX_AVISO_DO_SERVICO_PASSADO = '^O serviço de \\d{2}/\\d{2}/\\d{4} já passou\\.$';
const avisoRecalculado = (agora: number, fechada: number, passado: number) =>
  `nullif(concat_ws(E'\\n', (select string_agg(l, E'\\n') from unnest(string_to_array(aviso, E'\\n')) as l where l = $${fechada} or l ~ $${passado}), nullif($${agora}, '')), '')`;
const MSG_ESCALA_MUDOU_DESDE_O_PEDIDO = 'A escala mudou desde o pedido. Recuse e peça de novo.';

/** Quantas das alocações estão numa escala que já saiu do rascunho no mês (tem linha em `escala_estado`). */
async function escalasAbertas(c: Consulta, ids: string[]): Promise<number> {
  return (await c.query<{ n: number }>("select count(*)::int as n from alocacao a join escala_estado k on k.escala_id = a.escala_id and k.unidade_id = a.unidade_id and k.mes = date_trunc('month', a.data)::date where a.id = any($1::uuid[])", [ids])).rows[0]!.n;
}

type Aloc = {
  id: string; militar_id: string; escala_id: string; unidade_id: string; data: string; servico_id: string; servico: string; turno_id: string; letra: string; inicio: string; fim: string;
  modelo_id: string | null; funcao_id: string | null; motorista: boolean; cnh: string[]; nome: string; distribuicao: string;
};

/** As alocações pelo id (com o serviço, o turno, o militar e a unidade da escala); `travar` as trava na ordem do id. As que não têm escala (o expediente do Adm) ficam de fora. */
async function carregar(c: Consulta, ids: string[], travar: boolean): Promise<Map<string, Aloc>> {
  const { rows } = await c.query<Aloc>(
    `select a.id, a.militar_id, a.escala_id, a.unidade_id, to_char(a.data, 'YYYY-MM-DD') as data, a.servico_id, s.nome as servico, a.turno_id, t.letra,
            to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, a.modelo_id, a.funcao_id, m.motorista, m.cnh, p.sigla || ' ' || m.nome_guerra as nome, e.distribuicao
       from alocacao a join escala e on e.id = a.escala_id join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id
       join militar m on m.id = a.militar_id join posto_grad p on p.id = m.posto_grad_id
      where a.id = any($1::uuid[]) order by a.id ${travar ? 'for update of a' : ''}`,
    [ids],
  );
  return new Map(rows.map((r) => [r.id, r]));
}

/**
 * A unidade da permuta (6.324): a mesma seção, a dela; seções diferentes, a unidade mais baixa que tem as duas abaixo (ou igual a uma delas), pelo caminho da árvore. É nela que se leem as chaves,
 * que fica a permuta e o número, e é a gestão dela que registra e autoriza.
 */
export async function unidadeDaPermuta(c: Consulta, a: { unidade_id: string }, b: { unidade_id: string }): Promise<string> {
  if (a.unidade_id === b.unidade_id) return a.unidade_id;
  const { rows } = await c.query<{ id: string }>(
    'select x.id from unidade x, unidade ua, unidade ub where ua.id = $1 and ub.id = $2 and x.caminho @> ua.caminho and x.caminho @> ub.caminho order by nlevel(x.caminho) desc limit 1',
    [a.unidade_id, b.unidade_id],
  );
  return rows[0]?.id ?? a.unidade_id;
}

// o motivo vira meio de frase: a primeira letra baixa, menos a da sigla ("ADM não tira Pronto" não vira "aDM não tira Pronto")
const minuscula = (t: string) => (/^[A-ZÀ-Ý]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1)).replace(/\.$/, '');
const horas = (minutos: number) => `${minutos / 60} h`.replace('.', ',');

type Verbo = 'registrar' | 'autorizar' | 'pedir' | 'aceitar' | 'desfazer';

/** A frase da recusa: nomeia o militar e a regra (o voluntário PJES, a uma diária por dia, o choque, o afastamento). Ao desfazer, ela diz que ele não pode voltar ao serviço (6.109). */
function fraseDaRecusa(verbo: Verbo, nome: string, servico: string, motivo: string): string {
  const dele = motivo === 'Não é voluntário PJES' ? `não tem o cadastro de voluntário PJES, que o serviço ${servico} exige` : motivo === 'Afastado' ? 'está afastado nesse dia' : motivo === JA_ESCALADO ? 'já está escalado nesse horário' : null;
  if (verbo === 'desfazer') return `${nome} não pode voltar ao serviço: ${dele ?? minuscula(motivo)}.`;
  return dele ? `Não dá para ${verbo}: ${nome} ${dele}.` : `Não dá para ${verbo}: ${nome} não pode assumir o serviço: ${minuscula(motivo)}.`;
}

/** As chaves da permuta (6.324, RN-87) lidas na unidade e no mês dela: cada restrição que a unidade relaxa. Todas nascem desligadas. */
type ChavesDaPermuta = {
  servicos: boolean; funcoes: boolean; duracoes: boolean; acumulo: boolean; meses: boolean; secoes: boolean;
  /** as regras de quem assume que a unidade relevou: a conferência segue e o gestor recebe o aviso */
  relevar: Set<RegraRelevavel>;
  pedidoPassado: boolean; pedidoFechada: boolean;
};
const CHAVE = {
  servicos: 'PERMUTA_SERVICOS_DIFERENTES', funcoes: 'PERMUTA_FUNCOES_DIFERENTES', duracoes: 'PERMUTA_DURACOES_DIFERENTES', acumulo: 'PERMUTA_COM_ACUMULO', meses: 'PERMUTA_MESES_DIFERENTES', secoes: 'PERMUTA_SECOES_DIFERENTES',
  pedidoPassado: 'PERMUTA_PEDIDO_SERVICO_PASSADO', pedidoFechada: 'PERMUTA_PEDIDO_ESCALA_FECHADA',
} as const;
const CHAVE_DE_QUEM_ASSUME: [Exclude<RegraRelevavel, 'lotacao'>, string][] = [
  ['afastamento', 'PERMUTA_RELEVAR_AFASTAMENTO'], ['cnh', 'PERMUTA_RELEVAR_CNH'], ['voluntario_pjes', 'PERMUTA_RELEVAR_VOLUNTARIO_PJES'],
  ['diaria_unica', 'PERMUTA_RELEVAR_DIARIA_UNICA'], ['descanso_pjes', 'PERMUTA_RELEVAR_DESCANSO_PJES'], ['jornada', 'PERMUTA_RELEVAR_JORNADA'],
];

type Par = { a: Aloc; b: Aloc; unidadeId: string; mes: string; resumo: string; funcoesDiferem: boolean; /** os avisos do par (duração, acúmulo, meses…) */ avisos: string[]; chaves: ChavesDaPermuta; /** as duas alocações são de seções diferentes */ entreSecoes: boolean; /** alguma das duas tem acúmulo (a chave do acúmulo estava ligada) */ comAcumulo: boolean };

/**
 * De onde a conferência lê (6.140.1): do banco, a cada pergunta (o registro, o aceite, a autorização), ou de uma vez para o mês (a lista, que confere centenas de pares).
 * A regra é a mesma; só muda a leitura.
 */
type Leituras = {
  alocs(ids: string[], travar: boolean): Promise<Map<string, Aloc>>;
  temAcumulo(ids: string[]): Promise<boolean>;
  /** os acúmulos das alocações, com o nome da função acumulada (a CNH dela vale para quem assume) */
  acumulosDe(ids: string[]): Promise<{ alocacao_id: string; modelo_id: string; funcao_id: string; funcao: string }[]>;
  estaEmPermuta(ids: string[]): Promise<boolean>;
  parametros(unidadeId: string, chaves: string[], mes: string): Promise<Map<string, ValorParametro>>;
  temNoTurno(militarId: string, data: string, turnoId: string, exceto: string[]): Promise<boolean>;
  cnhDaVaga(modeloId: string, funcaoId: string, mes: string): Promise<string | null>;
  /** a unidade da permuta entre estas duas alocações (a seção, ou a de cima entre seções diferentes) */
  unidadeDaPermuta(a: Aloc, b: Aloc): Promise<string>;
  /** a sigla da seção (só a permuta entre seções a pergunta, para o aviso) */
  sigla(unidadeId: string): Promise<string>;
  /** o motivo de o militar não poder ocupar a vaga e o que as regras relevadas deixaram passar (6.324) */
  motivo(v: Parameters<typeof conferenciaDeFora>[1], o?: { relevar?: ReadonlySet<RegraRelevavel>; deQualquerLotacao?: boolean }): Promise<{ motivo: string | null; relevados: string[] }>;
};

const doBanco = (tx: Consulta): Leituras => ({
  alocs: (ids, travar) => carregar(tx, ids, travar),
  temAcumulo: async (ids) => (await tx.query('select 1 from alocacao_acumulo where alocacao_id = any($1::uuid[]) limit 1', [ids])).rows.length > 0,
  acumulosDe: async (ids) =>
    (await tx.query<{ alocacao_id: string; modelo_id: string; funcao_id: string; funcao: string }>('select x.alocacao_id, x.modelo_id, x.funcao_id, f.nome as funcao from alocacao_acumulo x join funcao f on f.id = x.funcao_id where x.alocacao_id = any($1::uuid[])', [ids])).rows,
  estaEmPermuta: async (ids) => (await tx.query('select 1 from permuta_item where alocacao_id = any($1::uuid[]) and vigente limit 1', [ids])).rows.length > 0,
  parametros: (unidadeId, chaves, mes) => parametrosEmVigor(tx, unidadeId, chaves, mes),
  temNoTurno: async (militarId, data, turnoId, exceto) =>
    (await tx.query('select 1 from alocacao where militar_id = $1 and data = $2::date and turno_id = $3 and id <> all($4::uuid[]) limit 1', [militarId, data, turnoId, exceto])).rows.length > 0,
  cnhDaVaga: (modeloId, funcaoId, mes) => cnhDaVaga(tx, modeloId, funcaoId, mes),
  unidadeDaPermuta: (a, b) => unidadeDaPermuta(tx, a, b),
  sigla: async (unidadeId) => (await tx.query<{ sigla: string }>('select sigla from unidade where id = $1', [unidadeId])).rows[0]?.sigla ?? '',
  motivo: (v, o) => conferenciaDeFora(tx, v, o),
});

const lembrado = <T>(memoria: Map<string, Promise<T>>, chave: string, ler: () => Promise<T>): Promise<T> => {
  let r = memoria.get(chave);
  if (!r) memoria.set(chave, (r = ler()));
  return r;
};

/**
 * A leitura de uma vez, para a lista: o meu serviço e os candidatos (já filtrados: fora de permuta), o que cada militar tem no mês em qualquer unidade e o mês da unidade
 * (`lerLeiturasDoMes`, o do lote). A resposta da elegibilidade é lembrada por militar e horário: das alocações que se ignoram, só as dele e vizinhas do dia mudam a resposta.
 */
async function deUmaVez(tx: Consulta, minha: Aloc & { acumulo?: boolean }, candidatos: { id: string; militar_id: string; acumulo?: boolean }[], mes: string): Promise<Leituras> {
  const alocs = await carregar(tx, [minha.id, ...candidatos.map((x) => x.id)], false);
  const militares = [...new Set([minha.militar_id, ...candidatos.map((x) => x.militar_id)])];
  const comAcumulo = new Set([...(minha.acumulo ? [minha.id] : []), ...candidatos.filter((x) => x.acumulo).map((x) => x.id)]);
  // o mês e o seguinte: com a chave dos meses diferentes os candidatos também vêm do mês seguinte
  const noMes = (
    await tx.query<{ id: string; militar_id: string; data: string; turno_id: string }>(
      "select id, militar_id, to_char(data, 'YYYY-MM-DD') as data, turno_id from alocacao where militar_id = any($1) and data >= ($2 || '-01')::date and data < (($2 || '-01')::date + interval '2 months')",
      [militares, mes],
    )
  ).rows;
  const porId = new Map(noMes.map((x) => [x.id, x]));
  const doMes = await lerLeiturasDoMes(tx, minha.unidade_id, mes);
  // a mesma pergunta (os turnos do horário, o militar no dia, a composição da guarnição) se repete por candidato: no Postgres de verdade cada ida custa, e ela vai uma vez só (a lista só lê)
  const lida = comMemoria(tx);
  const banco = doBanco(lida);
  const parametros = new Map<string, Promise<Map<string, ValorParametro>>>();
  const cnhs = new Map<string, Promise<string | null>>();
  const motivos = new Map<string, Promise<{ motivo: string | null; relevados: string[] }>>();
  return {
    alocs: async (ids) => new Map(ids.flatMap((id) => (alocs.has(id) ? [[id, alocs.get(id)!] as const] : []))),
    temAcumulo: async (ids) => ids.some((id) => comAcumulo.has(id)),
    acumulosDe: (ids) => banco.acumulosDe(ids),
    estaEmPermuta: async () => false,
    parametros: (unidadeId, chaves, m) => lembrado(parametros, `${unidadeId}|${chaves.join(',')}|${m}`, () => banco.parametros(unidadeId, chaves, m)),
    temNoTurno: async (militarId, data, turnoId, exceto) => noMes.some((x) => x.militar_id === militarId && x.data === data && x.turno_id === turnoId && !exceto.includes(x.id)),
    cnhDaVaga: (g, f, m) => lembrado(cnhs, `${g}|${f}|${m}`, () => banco.cnhDaVaga(g, f, m)),
    // a lista só trata de serviços da mesma seção (o pedido do militar não abre a permuta entre seções)
    unidadeDaPermuta: async (a) => a.unidade_id,
    sigla: async () => '',
    motivo: (v, o) => {
      const vizinhas = (v.ignorarAlocacoes ?? []).filter((id) => {
        const x = porId.get(id);
        return !!x && x.militar_id === v.militarId && x.data >= somarDias(v.data, -1) && x.data <= somarDias(v.data, 1);
      });
      const chave = [v.militarId, v.escalaId, v.data, v.turnoId, v.modeloId, v.funcaoId, ...vizinhas.sort(), [...(o?.relevar ?? [])].sort().join('+'), !!o?.deQualquerLotacao].join('|');
      // as leituras do mês valem só para os dias dele: o serviço do mês seguinte lê o banco (pela memória da lista)
      return lembrado(motivos, chave, () => conferenciaDeFora(lida, v, { ...o, ...(v.data.slice(0, 7) === mes ? { doMes } : {}) }));
    },
  };
}

/** Lê as chaves da permuta na unidade e no mês dela, numa leitura só. */
async function chavesDaPermuta(ler: Leituras, unidadeId: string, mes: string): Promise<ChavesDaPermuta> {
  const v = await ler.parametros(unidadeId, [...Object.values(CHAVE), ...CHAVE_DE_QUEM_ASSUME.map(([, k]) => k)], mes);
  const ligada = (chave: string) => v.get(chave) === true;
  return {
    servicos: ligada(CHAVE.servicos), funcoes: ligada(CHAVE.funcoes), duracoes: ligada(CHAVE.duracoes), acumulo: ligada(CHAVE.acumulo), meses: ligada(CHAVE.meses), secoes: ligada(CHAVE.secoes),
    relevar: new Set(CHAVE_DE_QUEM_ASSUME.filter(([, k]) => ligada(k)).map(([regra]) => regra)),
    pedidoPassado: ligada(CHAVE.pedidoPassado), pedidoFechada: ligada(CHAVE.pedidoFechada),
  };
}

/**
 * O que a unidade permite entre os dois serviços, conferido no registro e de novo no aceite e na autorização (6.109): da mesma seção e mês, de mesma duração, serviço e função iguais, sem acúmulo;
 * cada restrição tem a chave dela (6.324) e, ligada, deixa passar com um aviso. As chaves são lidas na unidade da permuta e no mês do serviço mais cedo.
 */
async function conferirPar(a: Aloc, b: Aloc, ler: Leituras): Promise<Omit<Par, 'a' | 'b'>> {
  const entreSecoes = a.unidade_id !== b.unidade_id;
  // entre seções, a permuta é da unidade de cima que tem as duas, e é nela que as chaves são lidas (6.324): a chave ligada só numa seção não basta
  const unidadeId = entreSecoes ? await ler.unidadeDaPermuta(a, b) : a.unidade_id;
  const [mesA, mesB] = [a.data.slice(0, 7), b.data.slice(0, 7)];
  const [cedo, tarde] = mesA <= mesB ? [mesA, mesB] : [mesB, mesA];
  const chaves = await chavesDaPermuta(ler, unidadeId, cedo);
  const avisos: string[] = [];
  if (entreSecoes) {
    if (!chaves.secoes) throw new Recusa(MSG_MESMA_SECAO);
    avisos.push(`Serviços de seções diferentes (${await ler.sigla(a.unidade_id)} e ${await ler.sigla(b.unidade_id)}).`);
  }
  if (cedo !== tarde) {
    if (!chaves.meses) throw new Recusa('Não há permuta entre meses diferentes.');
    avisos.push(`Serviços de meses diferentes (${nomeDoMes(cedo)} e ${nomeDoMes(tarde)}).`);
  }
  const [duracaoA, duracaoB] = [duracaoMinutos(a.inicio, a.fim), duracaoMinutos(b.inicio, b.fim)];
  if (duracaoA !== duracaoB) {
    if (!chaves.duracoes) throw new Recusa('Os dois serviços precisam ter a mesma duração.');
    avisos.push(`Os serviços têm durações diferentes (${horas(duracaoA)} e ${horas(duracaoB)}).`);
  }
  if (dosOficiais(a) || dosOficiais(b)) throw new Recusa(MSG_OFICIAIS);
  if (a.servico_id !== b.servico_id && !chaves.servicos) throw new Recusa('Esta unidade não permite permuta entre serviços diferentes.');
  const funcoesDiferem = a.funcao_id !== b.funcao_id;
  if (funcoesDiferem && !chaves.funcoes) throw new Recusa('Esta unidade não permite permuta entre funções diferentes.');
  const comAcumulo = await ler.temAcumulo([a.id, b.id]);
  if (comAcumulo) {
    if (!chaves.acumulo) throw new Recusa(MSG_ACUMULOS);
    avisos.push('O acúmulo de funções vai junto para quem assume.');
  }
  const meses = cedo === tarde ? 'Mesmo mês' : `Meses diferentes (${nomeDoMes(cedo)} e ${nomeDoMes(tarde)})`;
  const servicos = a.servico_id === b.servico_id ? `mesmo serviço (${a.servico})` : `serviços diferentes (${a.servico} e ${b.servico})`;
  const duracoes = duracaoA === duracaoB ? `mesma duração (${horas(duracaoA)})` : `durações diferentes (${horas(duracaoA)} e ${horas(duracaoB)})`;
  return { unidadeId, mes: cedo, resumo: `${entreSecoes ? 'Seções diferentes, ' : ''}${entreSecoes ? meses.charAt(0).toLowerCase() + meses.slice(1) : meses}, ${servicos} e ${duracoes}.`, funcoesDiferem, avisos, chaves, entreSecoes, comAcumulo };
}

/** As regras do par, antes de qualquer troca: existem, são de militares diferentes, passam nas chaves da unidade (`conferirPar`) e não estão em outra permuta. */
async function regrasDoPar(tx: Consulta, idA: string, idB: string, travar = true, ler: Leituras = doBanco(tx)): Promise<Par> {
  if (idA === idB) throw new Recusa('Escolha dois serviços diferentes.');
  const achadas = await ler.alocs([idA, idB], travar);
  const a = achadas.get(idA);
  const b = achadas.get(idB);
  if (!a || !b) throw new Recusa('Um dos serviços não existe mais. Atualize a tela.');
  if (a.militar_id === b.militar_id) throw new Recusa('Escolha serviços de militares diferentes.');
  const conferido = await conferirPar(a, b, ler);
  if (await ler.estaEmPermuta([idA, idB])) throw new Recusa(MSG_JA_NUMA_PERMUTA);
  return { a, b, ...conferido };
}

type ItemParaAplicar = { alocacaoId: string | null; militarOriginal: string; data: string; turnoId: string; guarnicaoOriginal: string | null; funcaoOriginal: string | null };
type Depois = { alocacaoId: string; militarNovo: string; guarnicaoDepois: string | null; funcaoDepois: string | null };

/** A CNH que a vaga exige (null se a vaga não exige ou a guarnição não tem versão no mês). */
async function cnhDaVaga(tx: Consulta, modeloId: string, funcaoId: string, mes: string): Promise<string | null> {
  const versao = versaoNoMes((await versoesEmVigor(tx, [modeloId], mes, mes)).get(modeloId) ?? [], mes);
  return versao?.composicao.find((f) => f.funcaoId === funcaoId)?.cnhExigida ?? null;
}

/**
 * Troca o dono das duas alocações e confere as regras de alocação do novo dono, na mesma transação (quem chama desfaz se der recusa). Em ordem: trava e confere que cada uma continua como no registro;
 * confere o par de novo (`conferirPar`: a unidade pode ter desligado uma chave depois do registro; o registro já o conferiu e o passa em `doPar`); troca o `militar_id`; com funções diferentes, quem não
 * pode ocupar a vaga (CNH, quadro de motoristas) entra no turno sem função, a menos que a CNH esteja relevada; confere (`conferenciaDeFora` com `ignorarAlocacoes` = as duas e as regras relevadas pelas chaves).
 * Sem `gravar` (as opções do pedido, 6.109) nada é travado nem escrito: a troca fica só na conta, e o choque de chave (o mesmo serviço, dia e turno) é perguntado antes.
 */
async function aplicar(tx: Consulta, itens: [ItemParaAplicar, ItemParaAplicar], verbo: Exclude<Verbo, 'desfazer'>, gravar = true, ler: Leituras = doBanco(tx), doPar?: Pick<Par, 'funcoesDiferem' | 'avisos' | 'chaves' | 'entreSecoes' | 'comAcumulo'>): Promise<{ depois: [Depois, Depois]; avisos: string[] }> {
  const ids = itens.map((i) => i.alocacaoId);
  if (ids.some((i) => i === null)) throw new Recusa(MSG_ESCALA_MUDOU_DESDE_O_REGISTRO);
  const achadas = await ler.alocs(ids as string[], gravar);
  const alocs = itens.map((i) => achadas.get(i.alocacaoId!));
  itens.forEach((i, k) => {
    const a = alocs[k];
    if (!a || a.militar_id !== i.militarOriginal || a.data !== i.data || a.turno_id !== i.turnoId || a.modelo_id !== i.guarnicaoOriginal || a.funcao_id !== i.funcaoOriginal) throw new Recusa(MSG_ESCALA_MUDOU_DESDE_O_REGISTRO);
  });
  const [a, b] = alocs as [Aloc, Aloc];
  const { funcoesDiferem, avisos: avisosDoPar, chaves, entreSecoes, comAcumulo } = doPar ?? (await conferirPar(a, b, ler));
  // o acúmulo vai junto, e quem assume precisa da CNH da função acumulada como de qualquer vaga (6.324)
  const acumulos = comAcumulo ? await ler.acumulosDe(ids as string[]) : [];
  // entre seções, quem assume o serviço da outra não é lotado nela: a lotação deixa de barrar (e não gera aviso: é o próprio sentido da chave)
  const relevar = entreSecoes ? new Set<RegraRelevavel>([...chaves.relevar, 'lotacao']) : chaves.relevar;
  // o novo dono de cada alocação é o dono da outra
  const dono: [Aloc, Aloc] = [b, a];
  for (const [k, aloc] of [a, b].entries()) {
    const jaTem = new Recusa(`${dono[k]!.nome} já tem esse serviço neste turno.`);
    if (!gravar) {
      // o que a troca esbarraria na chave: as alocações já trocadas deixam de ser do dono de antes
      if (await ler.temNoTurno(dono[k]!.militar_id, aloc.data, aloc.turno_id, (ids as string[]).slice(0, k + 1))) throw jaTem;
      continue;
    }
    try {
      await tx.query('update alocacao set militar_id = $2 where id = $1', [aloc.id, dono[k]!.militar_id]);
    } catch (e) {
      if ((e as { code?: string } | null)?.code === '23505') throw jaTem;
      throw e;
    }
  }
  const avisos: string[] = [...avisosDoPar];
  const vagas: [{ g: string | null; f: string | null }, { g: string | null; f: string | null }] = [{ g: a.modelo_id, f: a.funcao_id }, { g: b.modelo_id, f: b.funcao_id }];
  for (const [k, aloc] of [a, b].entries()) {
    const novo = dono[k]!;
    // com a CNH relevada, quem não a tem fica na vaga e o aviso vem da conferência abaixo (G3)
    if (funcoesDiferem && aloc.modelo_id && aloc.funcao_id && !chaves.relevar.has('cnh')) {
      const exigida = await ler.cnhDaVaga(aloc.modelo_id, aloc.funcao_id, aloc.data.slice(0, 7));
      const motivo = exigida ? motivoDaCnh(novo, exigida) : null;
      if (motivo) {
        // quem sai da vaga fica sem função, e o acúmulo é de quem tem a vaga: os dois não convivem
        if (acumulos.some((x) => x.alocacao_id === aloc.id)) throw new Recusa(`Não dá para ${verbo}: ${novo.nome} entraria sem função e o serviço tem acúmulo. Tire o acúmulo antes.`);
        if (gravar) await tx.query('update alocacao set modelo_id = null, guarnicao_id = null, funcao_id = null where id = $1', [aloc.id]);
        vagas[k] = { g: null, f: null };
        avisos.push(`${novo.nome} entra no turno sem função: ${motivo}.`);
      }
    }
  }
  for (const [k, aloc] of [a, b].entries()) {
    const novo = dono[k]!;
    for (const x of acumulos.filter((y) => y.alocacao_id === aloc.id)) {
      const exigida = await ler.cnhDaVaga(x.modelo_id, x.funcao_id, aloc.data.slice(0, 7));
      const sem = exigida ? motivoDaCnh(novo, exigida) : null;
      if (!sem) continue;
      if (!chaves.relevar.has('cnh')) throw new Recusa(`Não dá para ${verbo}: ${novo.nome} não pode assumir o acúmulo de ${x.funcao}: ${minuscula(sem)}.`);
      avisos.push(`${novo.nome} assume o acúmulo de ${x.funcao} mesmo assim: ${minuscula(sem)}.`);
    }
    const { motivo, relevados } = await ler.motivo(
      { escalaId: aloc.escala_id, unidadeId: aloc.unidade_id, data: aloc.data, inicio: aloc.inicio, fim: aloc.fim, modeloId: vagas[k]!.g, funcaoId: vagas[k]!.f, militarId: novo.militar_id, turnoId: aloc.turno_id, ignorarAlocacoes: ids as string[] },
      { relevar, deQualquerLotacao: entreSecoes },
    );
    if (motivo === SEM_VOLUNTARIADO) avisos.push(`${novo.nome} não marcou o voluntariado deste horário.`);
    else if (motivo) throw new Recusa(fraseDaRecusa(verbo, novo.nome, aloc.servico, motivo));
    for (const relevado of relevados) if (relevado !== NAO_LOTADO) avisos.push(`${novo.nome} assume o serviço ${aloc.servico} mesmo assim: ${minuscula(relevado)}.`);
  }
  return {
    depois: [
      { alocacaoId: a.id, militarNovo: b.militar_id, guarnicaoDepois: vagas[0]!.g, funcaoDepois: vagas[0]!.f },
      { alocacaoId: b.id, militarNovo: a.militar_id, guarnicaoDepois: vagas[1]!.g, funcaoDepois: vagas[1]!.f },
    ],
    avisos: semRepetir(avisos),
  };
}

/** Roda `fazer` num savepoint e volta atrás, deu certo ou não: o que a conferência viu não fica gravado. */
async function semGravar<T>(tx: Consulta, fazer: () => Promise<T>): Promise<T> {
  await tx.query('savepoint permuta_conferir');
  try {
    return await fazer();
  } finally {
    await tx.query('rollback to savepoint permuta_conferir');
    await tx.query('release savepoint permuta_conferir');
  }
}

const itensDoPar = ({ a, b }: Par): [ItemParaAplicar, ItemParaAplicar] =>
  [a, b].map((x) => ({ alocacaoId: x.id, militarOriginal: x.militar_id, data: x.data, turnoId: x.turno_id, guarnicaoOriginal: x.modelo_id, funcaoOriginal: x.funcao_id })) as [ItemParaAplicar, ItemParaAplicar];

/** A conferência antes de gravar: o que vale e o que só avisa. Não grava nada. A recusa vem na resposta (`pode: false`), e não como erro. Sem `travar` (as opções do pedido), não trava nem escreve. */
export async function conferir(tx: Consulta, idA: string, idB: string, travar = true, ler: Leituras = doBanco(tx)): Promise<ConferenciaDaPermuta> {
  try {
    const par = await regrasDoPar(tx, idA, idB, travar, ler);
    const rodar = () => aplicar(tx, itensDoPar(par), 'registrar', travar, ler, par);
    const { avisos } = travar ? await semGravar(tx, rodar) : await rodar();
    return { pode: true, recusa: null, avisos, resumo: par.resumo };
  } catch (e) {
    if (e instanceof Recusa) return { pode: false, recusa: e.message, avisos: [], resumo: '' };
    throw e;
  }
}

/**
 * Registra a permuta (aguardando a aprovação); com `comoGestor: 'autorizar'` autoriza na mesma transação. A conferência roda já aqui, e uma recusa não grava nada.
 * O pedido do militar (`papel: 'militar'`, 6.86) começa sempre esperando o aceite do outro militar (RN-88, 6.140.1); o registro pelo escalante ou gestor vai direto à aprovação.
 */
export async function registrar(tx: Consulta, d: Pick<NovaPermuta, 'alocacaoA' | 'alocacaoB' | 'motivo' | 'comoGestor' | 'numeroSei'>, usuarioId: string, papel: 'escalante' | 'gestor' | 'militar'): Promise<Permuta> {
  const par = await regrasDoPar(tx, d.alocacaoA, d.alocacaoB);
  // a permuta entre seções é só do gestor da unidade de cima, pela Grade (6.324, G4): o pedido do militar continua só dentro da seção
  if (papel === 'militar' && par.entreSecoes) throw new Recusa(MSG_MESMA_SECAO);
  // o serviço que já passou não entra no pedido do militar (6.109): quem precisar pede ao gestor, a menos que a unidade ligue a chave (6.324), e então o gestor recebe o aviso
  const doPedido: string[] = [];
  if (papel === 'militar') {
    const passados = [par.a.data, par.b.data].filter((x) => x < hojeRecife());
    if (passados.length && !par.chaves.pedidoPassado) throw new Recusa(MSG_SERVICO_PASSADO);
    doPedido.push(...passados.map(avisoDoServicoPassado));
    // o militar só pede com escala que já saiu do rascunho (a Minha escala só mostra essas), a menos que a unidade ligue a chave
    if ((await escalasAbertas(tx, [d.alocacaoA, d.alocacaoB])) !== 2) {
      if (!par.chaves.pedidoFechada) throw new Recusa(MSG_ESCALA_FECHADA);
      doPedido.push(AVISO_ESCALA_FECHADA);
    }
  }
  const { depois, avisos: deAplicar } = await semGravar(tx, () => aplicar(tx, itensDoPar(par), papel === 'militar' ? 'pedir' : 'registrar', true, doBanco(tx), par));
  const avisos = semRepetir([...doPedido, ...deAplicar]);
  const situacao: SituacaoDaPermuta = papel === 'militar' ? 'aguardando_aceite' : 'aguardando_aprovacao';
  // o número é o próximo do ano do mês da permuta, na unidade
  const ano = Number(par.mes.slice(0, 4));
  // o número é o próximo do ano na unidade; dois registros ao mesmo tempo esperam um ao outro
  await tx.query('select pg_advisory_xact_lock(hashtext($1))', [`permuta|${par.unidadeId}|${ano}`]);
  const numero = (await tx.query<{ n: number }>('select coalesce(max(numero), 0)::int + 1 as n from permuta where unidade_id = $1 and ano = $2', [par.unidadeId, ano])).rows[0]!.n;
  const id = (
    await tx.query<{ id: string }>(
      `insert into permuta (unidade_id, mes, numero, ano, motivo, situacao, registrada_como, registrada_por, aviso, numero_sei)
       values ($1, ($2 || '-01')::date, $3, $4, $5, $9, $6, $7, $8, $10) returning id`,
      [par.unidadeId, par.mes, numero, ano, d.motivo, papel, usuarioId, avisos.join('\n') || null, situacao, d.numeroSei?.trim() || null],
    )
  ).rows[0]!.id;
  const itens = itensDoPar(par);
  try {
    for (const [k, i] of itens.entries()) {
      const prevista = depois[k]!;
      await tx.query(
        // 9.1.2: a guarnição do item é a da alocação (a vaga fica com ela; só o militar muda), e não a da unidade da permuta: entre seções elas diferem
        `insert into permuta_item (permuta_id, alocacao_id, militar_original_id, data, servico_id, turno_id, modelo_original_id, guarnicao_original_id, funcao_original_id, militar_novo_id, modelo_depois_id, guarnicao_depois_id, funcao_depois_id)
         values ($1, $2, $3, $4::date, $5, $6, $7, (select x.guarnicao_id from alocacao x where x.id = $2), $8, $9, $10, case when $10::uuid is null then null else (select x.guarnicao_id from alocacao x where x.id = $2) end, $11)`,
        [id, i.alocacaoId, i.militarOriginal, i.data, k === 0 ? par.a.servico_id : par.b.servico_id, i.turnoId, i.guarnicaoOriginal, i.funcaoOriginal, prevista.militarNovo, prevista.guarnicaoDepois, prevista.funcaoDepois],
      );
    }
  } catch (e) {
    if ((e as { code?: string } | null)?.code === '23505') throw new Recusa(MSG_JA_NUMA_PERMUTA);
    throw e;
  }
  await numeroSeiParaAsDuas(tx, id);
  if (d.comoGestor === 'autorizar') return autorizar(tx, id, usuarioId);
  return (await lerPermuta(tx, id))!;
}

/**
 * As permutas em turnos seguidos (as 24 h) saem num documento só e têm um número SEI só (6.327). Ao registrar uma que forma as 24 h com outra já registrada (ou, no pedido do militar, ao aceitar), o número
 * passa de uma para a outra quando só uma tem (9.4); com os dois números diferentes, ou nenhum, nada muda.
 */
async function numeroSeiParaAsDuas(tx: Consulta, permutaId: string): Promise<void> {
  // quem pode ser o par: outra permuta vigente da mesma unidade com um dos dois militares (nenhuma linha no caso comum, e a conta de linhas lidas por registro não cresce)
  const { rows } = await tx.query<{ id: string; numero_sei: string | null; meu: string | null }>(
    `select p.id, p.numero_sei, (select numero_sei from permuta where id = $1) as meu
       from permuta p
      where p.id <> $1 and p.situacao in ('aguardando_aprovacao', 'autorizada') and p.unidade_id = (select unidade_id from permuta where id = $1)
        and exists (select 1 from permuta_item i where i.permuta_id = p.id and i.vigente and i.militar_original_id in (select militar_original_id from permuta_item where permuta_id = $1))`,
    [permutaId],
  );
  // só há o que passar quando uma tem número e a outra não: com os dois iguais, diferentes ou nenhum, nada muda e a busca do par nem começa
  if (!rows.some((r) => (r.numero_sei === null) !== (r.meu === null))) return;
  const outra = await juntadaDe(tx, permutaId);
  const dela = rows.find((r) => r.id === outra);
  if (!dela) return;
  if (dela.meu === null && dela.numero_sei !== null) await tx.query('update permuta set numero_sei = $2 where id = $1 and numero_sei is null', [permutaId, dela.numero_sei]);
  else if (dela.meu !== null && dela.numero_sei === null) await tx.query('update permuta set numero_sei = $2 where id = $1 and numero_sei is null', [dela.id, dela.meu]);
}

type LinhaDoItem = { alocacao_id: string | null; militar_original_id: string; data: string; turno_id: string; modelo_original_id: string | null; funcao_original_id: string | null };

async function itensGuardados(tx: Consulta, permutaId: string): Promise<[LinhaDoItem, LinhaDoItem]> {
  const { rows } = await tx.query<LinhaDoItem>(
    "select alocacao_id, militar_original_id, to_char(data, 'YYYY-MM-DD') as data, turno_id, modelo_original_id, funcao_original_id from permuta_item where permuta_id = $1 order by data, id",
    [permutaId],
  );
  return rows as [LinhaDoItem, LinhaDoItem];
}

async function travarPermuta(tx: Consulta, permutaId: string): Promise<{ situacao: SituacaoDaPermuta; unidade_id: string }> {
  const p = (await tx.query<{ situacao: SituacaoDaPermuta; unidade_id: string }>('select situacao, unidade_id from permuta where id = $1 for update', [permutaId])).rows[0];
  if (!p) throw new Recusa('Permuta não encontrada.');
  return p;
}

/** Autoriza: troca os donos das duas alocações, com a conferência depois da troca; a recusa desfaz tudo e a permuta fica como estava. */
export async function autorizar(tx: Consulta, permutaId: string, usuarioId: string): Promise<Permuta> {
  const p = await travarPermuta(tx, permutaId);
  if (p.situacao !== 'aguardando_aprovacao') throw new Recusa('Esta permuta não está aguardando a aprovação.');
  const guardados = await itensGuardados(tx, permutaId);
  const itens = guardados.map((i): ItemParaAplicar => ({ alocacaoId: i.alocacao_id, militarOriginal: i.militar_original_id, data: i.data, turnoId: i.turno_id, guarnicaoOriginal: i.modelo_original_id, funcaoOriginal: i.funcao_original_id })) as [ItemParaAplicar, ItemParaAplicar];
  const { depois, avisos } = await aplicar(tx, itens, 'autorizar');
  for (const x of depois) {
    await tx.query('update permuta_item set militar_novo_id = $2, modelo_depois_id = $3, guarnicao_depois_id = case when $3::uuid is null then null else (select a.guarnicao_id from alocacao a where a.id = $5) end, funcao_depois_id = $4 where permuta_id = $1 and alocacao_id = $5', [permutaId, x.militarNovo, x.guarnicaoDepois, x.funcaoDepois, x.alocacaoId]);
  }
  await tx.query(`update permuta set situacao = 'autorizada', decidida_por = $2, decidida_em = now(), aviso = ${avisoRecalculado(3, 4, 5)} where id = $1`, [permutaId, usuarioId, avisos.join('\n'), AVISO_ESCALA_FECHADA, REGEX_AVISO_DO_SERVICO_PASSADO]);
  return (await lerPermuta(tx, permutaId))!;
}

/** Recusa (o motivo é obrigatório): a Grade nunca mudou, e os dois serviços ficam livres para outra permuta. */
export async function recusar(tx: Consulta, permutaId: string, usuarioId: string, motivo: string): Promise<Permuta> {
  const p = await travarPermuta(tx, permutaId);
  if (p.situacao !== 'aguardando_aprovacao' && p.situacao !== 'aguardando_aceite') throw new Recusa(MSG_JA_DECIDIDA);
  await tx.query("update permuta set situacao = 'recusada', motivo_da_recusa = $3, decidida_por = $2, decidida_em = now() where id = $1", [permutaId, usuarioId, motivo]);
  await tx.query('update permuta_item set vigente = false where permuta_id = $1', [permutaId]);
  return (await lerPermuta(tx, permutaId))!;
}

/**
 * Grava ou tira o número SEI do documento (6.109), em qualquer situação: ele costuma chegar depois. O número vale para as duas permutas que formam as 24 h num documento só (6.327): grava nas duas.
 */
export async function mudarNumeroSei(tx: Consulta, permutaId: string, numero: string | null): Promise<Permuta> {
  await travarPermuta(tx, permutaId);
  const juntada = await juntadaDe(tx, permutaId);
  await tx.query('update permuta set numero_sei = $2 where id = any($1::uuid[])', [juntada ? [permutaId, juntada] : [permutaId], numero?.trim() || null]);
  return (await lerPermuta(tx, permutaId))!;
}

/** Quem pediu cancela o pedido enquanto ele não é autorizado (6.109): a Grade nunca mudou, e os dois serviços ficam livres. */
export async function cancelar(tx: Consulta, permutaId: string, usuarioId: string): Promise<Permuta> {
  const p = await travarPermuta(tx, permutaId);
  if (p.situacao !== 'aguardando_aprovacao' && p.situacao !== 'aguardando_aceite') throw new Recusa(MSG_JA_DECIDIDA);
  await tx.query("update permuta set situacao = 'cancelada', decidida_por = $2, decidida_em = now() where id = $1", [permutaId, usuarioId]);
  await tx.query('update permuta_item set vigente = false where permuta_id = $1', [permutaId]);
  return (await lerPermuta(tx, permutaId))!;
}

type ItemAutorizado = {
  alocacao_id: string | null; militar_original_id: string; militar_novo_id: string; modelo_original_id: string | null; guarnicao_original_id: string | null; funcao_original_id: string | null; modelo_depois_id: string | null; funcao_depois_id: string | null;
  data: string; turno_id: string;
};

/** Quantos militares (a vaga própria ou o acúmulo) já ocupam a vaga neste turno, fora as alocações da permuta. */
async function ocupantesDaVaga(tx: Consulta, a: Aloc, modeloId: string, funcaoId: string, daPermuta: string[]): Promise<number> {
  return (
    await tx.query<{ n: number }>(
      `select count(*)::int as n from alocacao x
         where x.escala_id = $1 and x.unidade_id = $2 and x.data = $3::date and x.turno_id = $4 and x.id <> all($7::uuid[])
           and ((x.modelo_id = $5 and x.funcao_id = $6) or exists (select 1 from alocacao_acumulo y where y.alocacao_id = x.id and y.modelo_id = $5 and y.funcao_id = $6))`,
      [a.escala_id, a.unidade_id, a.data, a.turno_id, modeloId, funcaoId, daPermuta],
    )
  ).rows[0]!.n;
}

/**
 * Devolve os donos e as vagas de antes e confere o que impede cada um de voltar (6.109, item 49): alguém mexeu num dos serviços, a vaga de antes foi ocupada, ou uma regra de alocação (choque,
 * afastamento, CNH…). Lança a recusa; quem chama desfaz (o desfazer pela transação, a conferência do painel por um savepoint).
 */
async function voltar(tx: Consulta, permutaId: string): Promise<void> {
  const { rows: itens } = await tx.query<ItemAutorizado>(
    "select alocacao_id, militar_original_id, militar_novo_id, modelo_original_id, guarnicao_original_id, funcao_original_id, modelo_depois_id, funcao_depois_id, to_char(data, 'YYYY-MM-DD') as data, turno_id from permuta_item where permuta_id = $1 order by data, id",
    [permutaId],
  );
  if (itens.some((i) => i.alocacao_id === null)) throw new Recusa(MSG_NAO_DA_PARA_DESFAZER);
  const ids = itens.map((i) => i.alocacao_id!);
  // as chaves do dia do desfazer, na unidade e no mês da permuta (6.324): a unidade pode tê-las mudado depois da autorização
  const daPermuta = (await tx.query<{ unidade_id: string; mes: string }>("select unidade_id, to_char(mes, 'YYYY-MM') as mes from permuta where id = $1", [permutaId])).rows[0]!;
  const chaves = await chavesDaPermuta(doBanco(tx), daPermuta.unidade_id, daPermuta.mes);
  const achadas = await carregar(tx, ids, true);
  const comoFicou = itens.every((i) => {
    const a = achadas.get(i.alocacao_id!);
    return !!a && a.militar_id === i.militar_novo_id && a.modelo_id === i.modelo_depois_id && a.funcao_id === i.funcao_depois_id && a.data === i.data && a.turno_id === i.turno_id;
  });
  if (!comoFicou) throw new Recusa(MSG_NAO_DA_PARA_DESFAZER);
  // a unidade desligou a chave do acúmulo depois da autorização: o desfazer pede para tirar os acúmulos, e não diz que alguém mexeu
  if (!chaves.acumulo && (await tx.query('select 1 from alocacao_acumulo where alocacao_id = any($1::uuid[]) limit 1', [ids])).rows.length > 0) throw new Recusa(msgAcumulos('desfazer'));
  const alocs = itens.map((i) => achadas.get(i.alocacao_id!)!);
  // quem volta é hoje o dono do outro serviço: o nome vem de lá
  const nomeDe = (militarId: string) => alocs.find((a) => a.militar_id === militarId)!.nome;
  // a vaga que a permuta deixou vazia (quem entrou não podia ocupá-la) pode ter sido ocupada por outro
  for (const [k, i] of itens.entries()) {
    const { modelo_original_id: g, funcao_original_id: f } = i;
    if (!g || !f || (g === i.modelo_depois_id && f === i.funcao_depois_id)) continue;
    const a = alocs[k]!;
    const versao = versaoNoMes((await versoesEmVigor(tx, [g], a.data.slice(0, 7), a.data.slice(0, 7))).get(g) ?? [], a.data.slice(0, 7));
    const maximo = versao?.composicao.find((x) => x.funcaoId === f)?.maximo;
    if (maximo === undefined) continue;
    const voltam = itens.filter((x, j) => x.modelo_original_id === g && x.funcao_original_id === f && alocs[j]!.data === a.data && alocs[j]!.turno_id === a.turno_id).length;
    // quem volta cabe se, com eles, a função não passa do máximo (a função sem limite, de máximo nulo, sempre comporta)
    if (!cabeMaisUm((await ocupantesDaVaga(tx, a, g, f, ids)) + voltam - 1, maximo)) throw new Recusa(`${nomeDe(i.militar_original_id)} não pode voltar ao serviço: a vaga dele foi ocupada.`);
  }
  for (const i of itens) {
    try {
      await tx.query('update alocacao set militar_id = $2, modelo_id = $3, guarnicao_id = $5, funcao_id = $4 where id = $1', [i.alocacao_id, i.militar_original_id, i.modelo_original_id, i.funcao_original_id, i.guarnicao_original_id]);
    } catch (e) {
      if ((e as { code?: string } | null)?.code === '23505') throw new Recusa(`${nomeDe(i.militar_original_id)} não pode voltar ao serviço: já tem esse serviço neste turno.`);
      throw e;
    }
  }
  for (const [k, i] of itens.entries()) {
    const a = alocs[k]!;
    const { motivo } = await conferenciaDeFora(
      tx,
      { escalaId: a.escala_id, unidadeId: a.unidade_id, data: a.data, inicio: a.inicio, fim: a.fim, modeloId: i.modelo_original_id, funcaoId: i.funcao_original_id, militarId: i.militar_original_id, turnoId: a.turno_id, ignorarAlocacoes: ids },
      { relevar: chaves.relevar },
    );
    // o voluntariado só avisa, como no registro
    if (motivo && motivo !== SEM_VOLUNTARIADO) throw new Recusa(fraseDaRecusa('desfazer', nomeDe(i.militar_original_id), a.servico, motivo));
  }
}

async function travarAutorizada(tx: Consulta, permutaId: string): Promise<void> {
  if ((await travarPermuta(tx, permutaId)).situacao !== 'autorizada') throw new Recusa(MSG_SO_AUTORIZADA);
}

/** Desfaz uma autorizada: devolve os donos e as vagas de antes, se nada impede. */
export async function desfazer(tx: Consulta, permutaId: string, usuarioId: string): Promise<Permuta> {
  await travarAutorizada(tx, permutaId);
  await voltar(tx, permutaId);
  await tx.query("update permuta set situacao = 'desfeita', decidida_por = $2, decidida_em = now() where id = $1", [permutaId, usuarioId]);
  await tx.query('update permuta_item set vigente = false where permuta_id = $1', [permutaId]);
  return (await lerPermuta(tx, permutaId))!;
}

/** O que o painel confere ao abrir o "Desfazer": o mesmo que o desfazer faria, num savepoint que volta atrás. */
export async function conferirDesfazer(tx: Consulta, permutaId: string): Promise<ConferenciaDoDesfazer> {
  try {
    await travarAutorizada(tx, permutaId);
    await semGravar(tx, () => voltar(tx, permutaId));
    return { pode: true, motivo: null };
  } catch (e) {
    if (e instanceof Recusa) return { pode: false, motivo: e.message };
    throw e;
  }
}

/** As alocações vivas de uma permuta (para o passado: os turnos que a autorização ou o desfazer tocam). */
export async function alocacoesDaPermuta(c: Consulta, permutaId: string): Promise<string[]> {
  return (await c.query<{ alocacao_id: string }>('select alocacao_id from permuta_item where permuta_id = $1 and alocacao_id is not null', [permutaId])).rows.map((r) => r.alocacao_id);
}

/**
 * As alocações que estão numa permuta autorizada e vigente (a marca da Grade e o "original riscado" do Efetivo do dia): por alocação, a permuta e o militar que ficou com o serviço antes.
 * A pendente, a recusada e a desfeita não aparecem: antes de autorizada, a Grade não muda.
 */
export async function permutasAutorizadas(c: Consulta, alocacaoIds: string[]): Promise<Map<string, { id: string; numero: string; numeroSei: string | null; original: { militarId: string; posto: string; nomeGuerra: string; matricula: string } }>> {
  if (!alocacaoIds.length) return new Map();
  const { rows } = await c.query<{ alocacao_id: string; id: string; numero: number; ano: number; numero_sei: string | null; militar_id: string; posto: string; nome_guerra: string; matricula: string }>(
    `select i.alocacao_id, p.id, p.numero, p.ano, p.numero_sei, mo.id as militar_id, po.sigla as posto, mo.nome_guerra, mo.matricula
       from permuta_item i join permuta p on p.id = i.permuta_id join militar mo on mo.id = i.militar_original_id join posto_grad po on po.id = mo.posto_grad_id
      where i.alocacao_id = any($1::uuid[]) and i.vigente and p.situacao = 'autorizada'`,
    [alocacaoIds],
  );
  return new Map(rows.map((r) => [r.alocacao_id, { id: r.id, numero: `${r.numero}/${r.ano}`, numeroSei: r.numero_sei, original: { militarId: r.militar_id, posto: r.posto, nomeGuerra: r.nome_guerra, matricula: r.matricula } }]));
}

type LinhaDaPermuta = {
  id: string; numero: number; ano: number; situacao: SituacaoDaPermuta; motivo: string; aviso: string | null; motivo_da_recusa: string | null; registrada_em: string; decidida_em: string | null;
  registrada_por: string | null; decidida_por: string | null; numero_sei: string | null; unidade_id: string; unidade_sigla: string;
};

async function montar(c: Consulta, linhas: LinhaDaPermuta[]): Promise<Permuta[]> {
  if (!linhas.length) return [];
  const { rows } = await c.query<{
    permuta_id: string; alocacao_id: string | null; data: string; letra: string; inicio: string; fim: string; servico: string; cor: string; militar_original_id: string; nome_original: string; militar_novo_id: string; nome_novo: string;
    g_original: string | null; f_original: string | null; g_depois: string | null; f_depois: string | null;
  }>(
    `select i.permuta_id, i.alocacao_id, to_char(i.data, 'YYYY-MM-DD') as data, t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, s.nome as servico, s.cor,
            i.militar_original_id, po.sigla || ' ' || mo.nome_guerra as nome_original, i.militar_novo_id, pn.sigla || ' ' || mn.nome_guerra as nome_novo,
            go_.nome as g_original, fo.nome as f_original, gd.nome as g_depois, fd.nome as f_depois
       from permuta_item i join turno t on t.id = i.turno_id join servico s on s.id = i.servico_id
       join militar mo on mo.id = i.militar_original_id join posto_grad po on po.id = mo.posto_grad_id
       join militar mn on mn.id = i.militar_novo_id join posto_grad pn on pn.id = mn.posto_grad_id
       left join modelo_guarnicao go_ on go_.id = i.modelo_original_id left join funcao fo on fo.id = i.funcao_original_id
       left join modelo_guarnicao gd on gd.id = i.modelo_depois_id left join funcao fd on fd.id = i.funcao_depois_id
      where i.permuta_id = any($1::uuid[]) order by i.data, t.letra, i.id`,
    [linhas.map((l) => l.id)],
  );
  return linhas.map((l): Permuta => {
    const itens = rows.filter((r) => r.permuta_id === l.id).map((r): ItemDaPermuta => {
      const autorizada = l.situacao === 'autorizada';
      const g = autorizada ? r.g_depois : r.g_original;
      const f = autorizada ? r.f_depois : r.f_original;
      return {
        alocacaoId: r.alocacao_id, data: r.data, letra: r.letra, inicio: r.inicio, fim: r.fim, servico: r.servico, cor: r.cor,
        deixa: { militarId: r.militar_original_id, nome: r.nome_original }, assume: { militarId: r.militar_novo_id, nome: r.nome_novo }, vaga: g && f ? `${f} da ${g}` : null,
      };
    }) as [ItemDaPermuta, ItemDaPermuta];
    return {
      id: l.id, numero: `${l.numero}/${l.ano}`, situacao: l.situacao, motivo: l.motivo, itens, registradaPor: l.registrada_por ?? '', registradaEm: l.registrada_em, decididaPor: l.decidida_por, decididaEm: l.decidida_em,
      motivoDaRecusa: l.motivo_da_recusa, avisos: l.aviso ? l.aviso.split('\n') : [], numeroSei: l.numero_sei, unidade: { id: l.unidade_id, sigla: l.unidade_sigla },
    };
  });
}

const SELECT_PERMUTAS = `select p.id, p.numero, p.ano, p.situacao, p.motivo, p.aviso, p.numero_sei, p.motivo_da_recusa, p.registrada_em::text as registrada_em, p.decidida_em::text as decidida_em,
                                  coalesce(pr.sigla || ' ' || mr.nome_guerra, ur.nome) as registrada_por, coalesce(pd.sigla || ' ' || md.nome_guerra, ud.nome) as decidida_por, p.unidade_id, un.sigla as unidade_sigla
                           from permuta p join unidade un on un.id = p.unidade_id left join usuario ur on ur.id = p.registrada_por left join militar mr on mr.id = ur.militar_id left join posto_grad pr on pr.id = mr.posto_grad_id
                           left join usuario ud on ud.id = p.decidida_por left join militar md on md.id = ud.militar_id left join posto_grad pd on pd.id = md.posto_grad_id`;

/** A permuta é do mês `$2` (aaaa-mm) se foi registrada nele ou se algum dos dois serviços cai nele: a de 31/01 com 02/02 aparece em janeiro e em fevereiro, com o mesmo número (6.324). */
const DO_MES = `(p.mes = ($2 || '-01')::date or exists (select 1 from permuta_item pi where pi.permuta_id = p.id and pi.data >= ($2 || '-01')::date and pi.data < (($2 || '-01')::date + interval '1 month')))`;

export async function lerPermuta(c: Consulta, id: string): Promise<Permuta | null> {
  return (await montar(c, (await c.query<LinhaDaPermuta>(`${SELECT_PERMUTAS} where p.id = $1`, [id])).rows))[0] ?? null;
}

/**
 * As permutas da unidade no mês, da mais antiga para a mais nova: as dela e as entre seções em que algum dos serviços é da unidade (a permuta fica com a unidade de cima, mas aparece também na lista de cada
 * seção, e a Grade marca o serviço, 6.325). Só a gestão da unidade da permuta decide.
 */
export async function listar(c: Consulta, unidadeId: string, mes: string): Promise<Permuta[]> {
  return montar(
    c,
    (
      await c.query<LinhaDaPermuta>(
        `${SELECT_PERMUTAS} where (p.unidade_id = $1 or exists (select 1 from permuta_item pu join alocacao au on au.id = pu.alocacao_id where pu.permuta_id = p.id and au.unidade_id = $1)) and ${DO_MES} order by p.ano, p.numero`,
        [unidadeId, mes],
      )
    ).rows,
  );
}

// ---- O pedido do militar e o aceite do colega (6.86) ----

/** O militar dono da alocação (nulo se ela não existe). */
export async function militarDaAlocacao(c: Consulta, alocacaoId: string): Promise<string | null> {
  return (await c.query<{ militar_id: string }>('select militar_id from alocacao where id = $1', [alocacaoId])).rows[0]?.militar_id ?? null;
}

const FRASE_SEM_ACEITE = 'Este pedido não está esperando o seu aceite.';

/** Quem é parte do pedido: o unidade, a situação e os dois militares (quem pediu e o colega). Só o pedido do militar tem colega que aceita. */
export async function partesDoPedido(c: Consulta, permutaId: string): Promise<{ unidadeId: string; pediuId: string | null; colegaId: string | null } | null> {
  const { rows } = await c.query<{ unidade_id: string; registrada_como: string; pediu: string | null; partes: string[] }>(
    `select p.unidade_id, p.registrada_como, u.militar_id as pediu, array_agg(i.militar_original_id::text) as partes
       from permuta p left join usuario u on u.id = p.registrada_por join permuta_item i on i.permuta_id = p.id
      where p.id = $1 group by p.unidade_id, p.registrada_como, u.militar_id`,
    [permutaId],
  );
  const p = rows[0];
  if (!p) return null;
  // só o pedido do militar tem colega, e quem pediu precisa ser uma das duas pontas
  const doMilitar = p.registrada_como === 'militar' && !!p.pediu && p.partes.includes(p.pediu);
  return { unidadeId: p.unidade_id, pediuId: doMilitar ? p.pediu : null, colegaId: doMilitar ? (p.partes.find((m) => m !== p.pediu) ?? null) : null };
}

/** O colega aceita: o pedido confere de novo (a escala pode ter mudado) e vai ao gestor. Uma recusa na conferência deixa o pedido como estava. */
export async function aceitar(tx: Consulta, permutaId: string): Promise<Permuta> {
  const p = await travarPermuta(tx, permutaId);
  if (p.situacao !== 'aguardando_aceite') throw new Recusa(FRASE_SEM_ACEITE);
  const guardados = await itensGuardados(tx, permutaId);
  const itens = guardados.map((i): ItemParaAplicar => ({ alocacaoId: i.alocacao_id, militarOriginal: i.militar_original_id, data: i.data, turnoId: i.turno_id, guarnicaoOriginal: i.modelo_original_id, funcaoOriginal: i.funcao_original_id })) as [ItemParaAplicar, ItemParaAplicar];
  const { avisos } = await semGravar(tx, () => aplicar(tx, itens, 'aceitar')).catch((e: unknown) => {
    // quem aceita não registrou nada: a frase da escala que mudou fala em pedido
    throw e instanceof Recusa && e.message === MSG_ESCALA_MUDOU_DESDE_O_REGISTRO ? new Recusa(MSG_ESCALA_MUDOU_DESDE_O_PEDIDO) : e;
  });
  await tx.query(`update permuta set situacao = 'aguardando_aprovacao', aviso = ${avisoRecalculado(2, 3, 4)} where id = $1`, [permutaId, avisos.join('\n'), AVISO_ESCALA_FECHADA, REGEX_AVISO_DO_SERVICO_PASSADO]);
  // o pedido do militar só entra no par das 24 h depois do aceite: é aqui que o número SEI da outra passa para ela
  await numeroSeiParaAsDuas(tx, permutaId);
  return (await lerPermuta(tx, permutaId))!;
}

/** O colega recusa: a permuta fica recusada, com o motivo fixo, e os dois serviços ficam livres. */
export async function recusarPeloColega(tx: Consulta, permutaId: string, usuarioId: string): Promise<Permuta> {
  const p = await travarPermuta(tx, permutaId);
  if (p.situacao !== 'aguardando_aceite') throw new Recusa(FRASE_SEM_ACEITE);
  return recusar(tx, permutaId, usuarioId, MOTIVO_DA_RECUSA_DO_COLEGA);
}

type AlocacaoDoMes = {
  id: string; unidade_id: string; militar_id: string; nome: string; servico_id: string; funcao_id: string | null; data: string; letra: string; inicio: string; fim: string; servico: string; cor: string; vaga: string | null;
  numa_permuta: boolean; acumulo: boolean; aberta: boolean; distribuicao: string;
};

const COLUNAS_DA_OPCAO = `a.id, a.unidade_id, a.militar_id, e.distribuicao, p.sigla || ' ' || m.nome_guerra as nome, a.servico_id, a.funcao_id, to_char(a.data, 'YYYY-MM-DD') as data, t.letra, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim,
              s.nome as servico, s.cor, case when f.nome is not null and g.nome is not null then f.nome || ' da ' || g.nome end as vaga,
              exists (select 1 from permuta_item i where i.alocacao_id = a.id and i.vigente) as numa_permuta, exists (select 1 from alocacao_acumulo y where y.alocacao_id = a.id) as acumulo,
              exists (select 1 from escala_estado k where k.escala_id = a.escala_id and k.unidade_id = a.unidade_id and k.mes = date_trunc('month', a.data)::date) as aberta`;
const DE_ONDE_DA_OPCAO = `from alocacao a join escala e on e.id = a.escala_id join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id
         join militar m on m.id = a.militar_id join posto_grad p on p.id = m.posto_grad_id left join modelo_guarnicao g on g.id = a.modelo_id left join funcao f on f.id = a.funcao_id`;
/** As alocações da própria unidade ou, `abaixo`, das unidades dela e de baixo (a Grade com "Unidades subordinadas"). */
const DA_UNIDADE = (abaixo: boolean) => (abaixo ? 'a.unidade_id in (select d.id from unidade d, unidade u where u.id = $1 and d.caminho <@ u.caminho)' : 'a.unidade_id = $1');

/** Todas as alocações das escalas da unidade no mês, com o que decide se entram numa permuta (já está numa, tem acúmulo, a escala já saiu do rascunho). Só lê, sem trava: serve às opções, e não ao registro. */
async function alocacoesDoMes(c: Consulta, unidadeId: string, mes: string, abaixo = false): Promise<AlocacaoDoMes[]> {
  return (
    await c.query<AlocacaoDoMes>(
      `select ${COLUNAS_DA_OPCAO}
         ${DE_ONDE_DA_OPCAO}
        where ${DA_UNIDADE(abaixo)} and a.data >= ($2 || '-01')::date and a.data < (($2 || '-01')::date + interval '1 month')
        order by a.data, t.inicio, s.nome`,
      [unidadeId, mes],
    )
  ).rows;
}

type AlocacaoDoDia = AlocacaoDoMes & { matricula: string; unidade_sigla: string };

/** As alocações de um dia da unidade (ou de baixo dela) e, na mesma leitura, a do serviço que sai (`euId`), que é de outro mês e traz o que decide se ele pode sair (numa permuta, acúmulo). */
async function alocacoesDoDia(c: Consulta, unidadeId: string, data: string, euId: string, abaixo: boolean): Promise<AlocacaoDoDia[]> {
  return (
    await c.query<AlocacaoDoDia>(
      `select ${COLUNAS_DA_OPCAO}, m.matricula, u.sigla as unidade_sigla
         ${DE_ONDE_DA_OPCAO} join unidade u on u.id = a.unidade_id
        where ${DA_UNIDADE(abaixo)} and (a.data = $2::date or a.id = $3)
        order by a.data, t.inicio, s.nome`,
      [unidadeId, data, euId],
    )
  ).rows;
}

/**
 * O serviço que o militar quer deixar pode entrar numa permuta? Fora da escala dos oficiais, de hoje em diante, fora de permuta vigente, sem acúmulo e em escala já aberta. `fraseDoPassado`: o serviço que já
 * passou é recusado com ela, com a chave do serviço passado ligada ou não (o mural: a oferta é de quem ainda vai tirar o serviço, 6.325).
 */
export async function servicoQuePodeSair(tx: Consulta, minhaId: string, hoje: string, fraseDoPassado?: string): Promise<Aloc> {
  const minha = (await carregar(tx, [minhaId], false)).get(minhaId);
  if (!minha) throw new Recusa('Um dos serviços não existe mais. Atualize a tela.');
  if (dosOficiais(minha)) throw new Recusa(MSG_OFICIAIS);
  if (fraseDoPassado && minha.data < hoje) throw new Recusa(fraseDoPassado);
  // as chaves do pedido do militar e do acúmulo (6.324): a unidade pode tê-las ligado
  const chaves = await chavesDaPermuta(doBanco(tx), minha.unidade_id, minha.data.slice(0, 7));
  if (minha.data < hoje && !chaves.pedidoPassado) throw new Recusa(MSG_SERVICO_PASSADO);
  if ((await tx.query('select 1 from permuta_item where alocacao_id = $1 and vigente limit 1', [minhaId])).rows.length > 0) throw new Recusa(MSG_JA_NUMA_PERMUTA);
  if (!chaves.acumulo && (await tx.query('select 1 from alocacao_acumulo where alocacao_id = $1 limit 1', [minhaId])).rows.length > 0) throw new Recusa(MSG_ACUMULOS);
  if (!chaves.pedidoFechada && (await escalasAbertas(tx, [minhaId])) !== 1) throw new Recusa(MSG_ESCALA_FECHADA);
  return minha;
}

/**
 * Os serviços que podem trocar com o serviço do militar (6.140.1): mesmo mês e mesma unidade, de outro militar, com a mesma duração, o mesmo serviço e a mesma função (a menos que os parâmetros
 * da unidade deixem), de hoje em diante, em escala fora do rascunho, fora de permuta vigente, sem acúmulo e fora da escala dos oficiais; e que passam na conferência completa (choque, afastamento,
 * voluntário PJES, uma diária por dia), um a um, sem gravar nem travar. Sem nenhum, `porQueNenhum` diz o que entra. Lança a recusa quando é o serviço do militar que não pode.
 */
export async function servicosQuePodemTrocar(tx: Consulta, minhaId: string, hoje: string, soEstes: (r: { id: string; militar_id: string }) => boolean = () => true): Promise<ListaDeTroca> {
  const minha = await servicoQuePodeSair(tx, minhaId, hoje);
  const mes = minha.data.slice(0, 7);
  const chaves = await chavesDaPermuta(doBanco(tx), minha.unidade_id, mes);
  const duracao = duracaoMinutos(minha.inicio, minha.fim);
  // com a chave dos meses diferentes, o serviço também pode trocar com um do mês seguinte (6.324, G5)
  const doMes = (await Promise.all((chaves.meses ? [mes, somarMeses(mes, 1)] : [mes]).map((m) => alocacoesDoMes(tx, minha.unidade_id, m)))).flat();
  const eu = doMes.find((x) => x.id === minhaId);
  const podem = doMes.filter(
    (r) =>
      soEstes(r) && r.militar_id !== minha.militar_id && !r.numa_permuta && (chaves.acumulo || !r.acumulo) && (chaves.pedidoFechada || r.aberta) && !dosOficiais(r) && (chaves.pedidoPassado || r.data >= hoje) &&
      (chaves.duracoes || duracaoMinutos(r.inicio, r.fim) === duracao) && (chaves.servicos || r.servico_id === minha.servico_id) && (chaves.funcoes || r.funcao_id === minha.funcao_id),
  );
  const servicos: ServicoQuePodeTrocar[] = [];
  const leitura = podem.length ? await deUmaVez(tx, { ...minha, acumulo: eu?.acumulo }, podem, mes) : doBanco(tx);
  for (const r of podem) {
    // só lê: duas pessoas vendo opções do mesmo serviço não esperam uma à outra (6.109)
    const conferencia = await conferir(tx, minhaId, r.id, false, leitura);
    if (!conferencia.pode) continue;
    // os avisos do pedido do militar (serviço que já passou, escala ainda não aberta) que o registro também guardaria
    const doPedido = [...[minha.data, r.data].filter((x) => x < hoje).map(avisoDoServicoPassado), ...(eu?.aberta && r.aberta ? [] : [AVISO_ESCALA_FECHADA])];
    servicos.push({ alocacaoId: r.id, data: r.data, letra: r.letra, inicio: r.inicio, fim: r.fim, servico: r.servico, cor: r.cor, vaga: r.vaga, avisos: semRepetir([...doPedido, ...conferencia.avisos]), militar: { id: r.militar_id, nome: r.nome } });
  }
  if (servicos.length) return { servicos, porQueNenhum: null };
  const porQueNenhum = [
    ...(chaves.servicos ? (chaves.duracoes ? [] : ['serviços de mesma duração']) : chaves.duracoes ? ['serviços iguais'] : ['serviços iguais', 'de mesma duração']),
    ...(chaves.funcoes ? [] : ['na mesma função']),
    ...(chaves.pedidoFechada ? [] : ['em escala em prévia ou publicada']), ...(chaves.pedidoPassado ? [] : ['de hoje em diante']), 'de quem não está noutra permuta',
  ];
  return { servicos, porQueNenhum };
}

/** Os militares com algum serviço que pode trocar (por nome) e, do militar pedido, os serviços: o mesmo conjunto da lista. */
export async function opcoesDoPedido(tx: Consulta, minhaId: string, militarId: string | null, hoje: string): Promise<OpcoesDoPedido> {
  const { servicos } = await servicosQuePodemTrocar(tx, minhaId, hoje);
  const militares = [...new Map(servicos.map((x) => [x.militar.id, { militarId: x.militar.id, nome: x.militar.nome }])).values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return { militares, servicos: militarId ? servicos.filter((x) => x.militar.id === militarId).map(({ militar: _m, ...x }) => x) : null };
}

/** As permutas em que o militar é uma das duas pontas (no mês, se pedido), da mais nova para a mais antiga, vistas por ele. */
export async function minhasPermutas(c: Consulta, militarId: string, mes: string | null): Promise<MinhaPermuta[]> {
  const { rows } = await c.query<LinhaDaPermuta>(
    `${SELECT_PERMUTAS} where p.id in (select i.permuta_id from permuta_item i where i.militar_original_id = $1) and ($2::text is null or ${DO_MES}) order by p.ano desc, p.numero desc`,
    [militarId, mes],
  );
  return comoMinha(c, await montar(c, rows), militarId);
}

/**
 * Põe em cada permuta quem pediu, pelo cadastro do militar (posto e nome de guerra, e não o nome da conta), e se o pedido espera pelo militar. Só o pedido do militar tem "quem pediu":
 * o do escalante e o do gestor não têm colega a esperar.
 */
export async function comoMinha(c: Consulta, permutas: Permuta[], militarId: string): Promise<MinhaPermuta[]> {
  if (!permutas.length) return [];
  const { rows } = await c.query<{ id: string; militar_id: string; nome: string }>(
    `select p.id, u.militar_id, po.sigla || ' ' || m.nome_guerra as nome
       from permuta p join usuario u on u.id = p.registrada_por join militar m on m.id = u.militar_id join posto_grad po on po.id = m.posto_grad_id
      where p.id = any($1::uuid[]) and p.registrada_como = 'militar'`,
    [permutas.map((p) => p.id)],
  );
  const quemPediu = new Map(rows.map((r) => [r.id, { militarId: r.militar_id, nome: r.nome }]));
  return permutas.map((p) => {
    const pediu = quemPediu.get(p.id) ?? null;
    return { ...p, registradaPor: pediu?.nome ?? p.registradaPor, euId: militarId, pediu, esperaVoce: p.situacao === 'aguardando_aceite' && !!pediu && pediu.militarId !== militarId };
  });
}

/**
 * O serviço que sai e as chaves que valem para ele (6.324), lidos antes de olhar os outros serviços, pelas opções da Grade e pelo "Outro mês" (6.325). O serviço escolhido que não pode entrar em permuta
 * (Expediente sem escala, escala dos oficiais) é recusa, com o motivo; o que depende da leitura do mês (já numa permuta, acúmulo) fica com `recusarSeNaoSai`. `mesDoOutro` (aaaa-mm): o mês do outro serviço da
 * permuta; sendo anterior ao do que sai, as chaves são lidas nele, como a conferência faz (as chaves valem no mês do serviço mais cedo, 6.325.1).
 */
async function doServicoQueSai(c: Consulta, alocacaoId: string, unidadeDaGrade?: string, mesDoOutro?: string) {
  const crua = (await c.query<{ escala_id: string | null }>('select escala_id from alocacao where id = $1', [alocacaoId])).rows[0];
  if (!crua) throw new Recusa(MSG_SERVICO_NAO_EXISTE);
  if (crua.escala_id === null) throw new Recusa(MSG_EXPEDIENTE);
  const minha = (await carregar(c, [alocacaoId], false)).get(alocacaoId);
  if (!minha) throw new Recusa(MSG_SERVICO_NAO_EXISTE);
  if (dosOficiais(minha)) throw new Recusa(MSG_OFICIAIS);
  const mes = minha.data.slice(0, 7);
  const mesDasChaves = mesDoOutro && mesDoOutro < mes ? mesDoOutro : mes;
  const chaves = await chavesDaPermuta(doBanco(c), minha.unidade_id, mesDasChaves);
  // a Grade de uma unidade acima da seção, com a chave das seções diferentes ligada nela (6.324): as opções trazem também os serviços das outras seções de baixo dela
  // (a própria unidade do serviço também conta: a Grade dela traz o serviço dela e os das seções de baixo)
  const acima = unidadeDaGrade && (await unidadeDaPermuta(c, { unidade_id: unidadeDaGrade }, minha)) === unidadeDaGrade ? unidadeDaGrade : null;
  const chavesDeCima = acima ? await chavesDaPermuta(doBanco(c), acima, mesDasChaves) : null;
  const entreSecoes = !!chavesDeCima?.secoes;
  // com a chave dos meses diferentes (na seção ou, entre seções, na unidade de cima), a Grade também escolhe o outro serviço em outro mês (6.324, G5; 6.325)
  const comMeses = chaves.meses || (entreSecoes && chavesDeCima!.meses);
  return { minha, mes, mesDasChaves, chaves, chavesDeCima, entreSecoes, comMeses, unidadeDaLista: entreSecoes ? acima! : minha.unidade_id, duracao: duracaoMinutos(minha.inicio, minha.fim) };
}
type ServicoQueSai = Awaited<ReturnType<typeof doServicoQueSai>>;

/** O serviço que sai, lido com os do mês ou do dia, já está numa permuta ou tem acúmulo (que nenhuma chave deixa passar)? Recusa com o motivo. */
function recusarSeNaoSai(eu: AlocacaoDoMes | undefined, { chaves, chavesDeCima, entreSecoes }: ServicoQueSai): void {
  if (eu?.numa_permuta) throw new Recusa(MOTIVO_NUMA_PERMUTA);
  if (eu?.acumulo && !chaves.acumulo && !(entreSecoes && chavesDeCima!.acumulo)) throw new Recusa(MOTIVO_ACUMULO);
}

/** Por que o serviço `x` não pode trocar com o que sai (`minha`), ou `null`; `k` são as chaves da unidade da permuta, `eu` o serviço que sai lido junto (o acúmulo dele vale para o par). */
function motivoDaOpcao(x: AlocacaoDoMes, minha: Aloc, eu: AlocacaoDoMes | undefined, k: ChavesDaPermuta, mes: string, duracao: number): string | null {
  return x.militar_id === minha.militar_id ? 'O mesmo militar.'
    : dosOficiais(x) ? 'É da escala dos oficiais.'
    : x.numa_permuta ? MOTIVO_NUMA_PERMUTA
    : (x.acumulo || eu?.acumulo) && !k.acumulo ? MOTIVO_ACUMULO
    : x.data.slice(0, 7) !== mes && !k.meses ? 'Mês diferente.'
    : !k.duracoes && duracaoMinutos(x.inicio, x.fim) !== duracao ? 'Duração diferente.'
    : !k.servicos && x.servico_id !== minha.servico_id ? 'Serviço diferente.'
    : !k.funcoes && x.funcao_id !== minha.funcao_id ? 'Função diferente.'
    : null;
}

/**
 * As opções de troca de um serviço para a Grade (6.85.1): cada serviço do mês na unidade, menos o escolhido, com o motivo de quem não pode (`null` pode). Só os motivos baratos (militar, duração, serviço e função
 * conforme os parâmetros, permuta e acúmulo); choque, voluntário PJES e afastamento ficam na conferência da janela. Não trava nada. O serviço escolhido que não pode entrar em permuta
 * (Expediente sem escala, já numa permuta, com acúmulo) é recusa, com o motivo.
 */
export async function opcoesDaPermuta(c: Consulta, alocacaoId: string, unidadeDaGrade?: string): Promise<OpcoesDaPermuta> {
  const sai = await doServicoQueSai(c, alocacaoId, unidadeDaGrade);
  const { minha, mes, chaves, chavesDeCima, entreSecoes, comMeses, unidadeDaLista, duracao } = sai;
  const todas = (await Promise.all((comMeses ? [mes, somarMeses(mes, 1)] : [mes]).map((m) => alocacoesDoMes(c, unidadeDaLista, m, entreSecoes)))).flat();
  const eu = todas.find((x) => x.id === alocacaoId);
  recusarSeNaoSai(eu, sai);
  return todas
    .filter((x) => x.id !== alocacaoId)
    // o serviço de outra seção segue as chaves da unidade de cima, onde a permuta fica
    .map((x) => ({ alocacaoId: x.id, motivo: motivoDaOpcao(x, minha, eu, x.unidade_id === minha.unidade_id ? chaves : chavesDeCima!, mes, duracao) }));
}

/**
 * O "Outro mês" do Registrar permuta (6.325): os serviços de um dia de outro mês, com o motivo de quem não pode trocar, para a Grade escolher sem carregar o mês. Sem `data`, só diz se a chave dos meses
 * diferentes vale (na seção ou, entre seções, na unidade de cima). Com a chave desligada, ou com um dia do mesmo mês do serviço que sai (os deste mês estão na Grade), é recusa. O serviço que sai
 * segue as mesmas recusas das opções da Grade. Com um dia de mês anterior ao do serviço que sai, as chaves são as do mês do dia, o mais cedo, como a conferência (6.325.1). Sem dia, `ligada` vale se a chave
 * está ligada no mês do serviço que sai ou no mês anterior a ele (um dia do mês anterior lê a chave do mês dele, 9.4); dois meses antes ou mais, só a regra da rota por dia.
 */
export async function servicosDeOutroDia(c: Consulta, alocacaoId: string, data: string | null, unidadeDaGrade?: string): Promise<OutroMesDaPermuta> {
  const sai = await doServicoQueSai(c, alocacaoId, unidadeDaGrade, data?.slice(0, 7));
  const { minha, mes, mesDasChaves, chaves, chavesDeCima, entreSecoes, comMeses, unidadeDaLista, duracao } = sai;
  if (data === null) {
    const doMesAnterior = comMeses ? null : await doServicoQueSai(c, alocacaoId, unidadeDaGrade, somarMeses(mes, -1));
    return { ligada: comMeses || !!doMesAnterior?.comMeses, servicos: [] };
  }
  if (!comMeses) throw new Recusa(msgMesesDesligada(mesDasChaves));
  if (data.slice(0, 7) === mes) throw new Recusa(MSG_MESMO_MES);
  const doDia = await alocacoesDoDia(c, unidadeDaLista, data, alocacaoId, entreSecoes);
  const eu = doDia.find((x) => x.id === alocacaoId);
  recusarSeNaoSai(eu, sai);
  return {
    ligada: true,
    servicos: doDia
      .filter((x) => x.id !== alocacaoId)
      .map((x) => ({
        alocacaoId: x.id, data: x.data, letra: x.letra, inicio: x.inicio, fim: x.fim, servico: x.servico, cor: x.cor, vaga: x.vaga,
        militar: { id: x.militar_id, nome: x.nome, matricula: x.matricula, unidadeSigla: x.unidade_sigla },
        motivo: motivoDaOpcao(x, minha, eu, x.unidade_id === minha.unidade_id ? chaves : chavesDeCima!, mes, duracao),
      })),
  };
}

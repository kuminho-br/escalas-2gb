// O Painel do mês (6.139): as horas lançadas no mês de uma unidade, por dia de serviço, por serviço, por modelo de guarnição e por cota.
// Conta o que a Grade conta: o que a unidade lançou nas escalas dela (e, com as subordinadas, o que as de baixo lançaram); o removido já não existe; a permuta autorizada trocou o militar da
// alocação, então vale quem faz. Uma consulta só, agrupada no banco; as somas por dia saem daqui.
import { diaSemCota, ESTADOS_DO_PAINEL, mesParaData, type CotaDoPainel, type EstadoDaEscala, type EstadoDoPainel, type FuncaoDoPainel, type GuarnicaoDoPainel, type PainelDoMes, type ServicoDoPainel } from 'contratos';
import { diasDoMes, duracaoMinutos } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { diasDasCotas } from '../cadastros/cota-do-servico.ts';
import { feriadosDoAno } from '../cadastros/feriados.ts';
import { metaPadraoDoDia } from '../efetivo/meta.ts';
import { visibilidadeDoMes } from '../escala/visibilidade.ts';

/** Um grupo de alocações iguais num dia: mesma escala, unidade, serviço, guarnição e horário. */
type Grupo = {
  data: string; escalaId: string | null; unidadeId: string; servicoId: string; guarnicaoId: string | null; funcaoId: string | null; funcaoNome: string | null; inicio: string; fim: string;
  estado: EstadoDaEscala; distribuicao: string | null; n: number; militares: string[];
};

const chave = (nome: string) => nome.trim().toLowerCase();
const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR');
const horasDe = (inicio: string, fim: string) => duracaoMinutos(inicio, fim) / 60;
const TIPOS = ['ordinario', 'pjes', 'diaria'];

export async function montarPainelDoMes(
  c: Consulta,
  unidadeId: string,
  mes: string,
  opcoes: { abaixo: boolean; estados: EstadoDoPainel[] },
  usuarioId: string,
): Promise<PainelDoMes> {
  const primeiro = mesParaData(mes);
  const dias = diasDoMes(mes);
  const noAlcance = (coluna: string) =>
    opcoes.abaixo ? `${coluna} in (select x.id from unidade x join unidade y on y.id = $1 where x.caminho <@ y.caminho)` : `${coluna} = $1`;

  const grupos = (
    await c.query<Grupo>(
      `select to_char(a.data, 'YYYY-MM-DD') as data, a.escala_id as "escalaId", a.unidade_id as "unidadeId", a.servico_id as "servicoId", a.guarnicao_id as "guarnicaoId",
              a.funcao_id as "funcaoId", fu.nome as "funcaoNome", to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, coalesce(k.estado, 'rascunho') as estado, e.distribuicao,
              count(*)::int as n, array_agg(a.militar_id::text) as militares
         from alocacao a
         join turno t on t.id = a.turno_id
         left join escala e on e.id = a.escala_id
         left join funcao fu on fu.id = a.funcao_id
         left join escala_estado k on k.escala_id = a.escala_id and k.unidade_id = a.unidade_id and k.mes = $2::date
        where ${noAlcance('a.unidade_id')} and a.data >= $2::date and a.data < ($2::date + interval '1 month')
        group by a.data, a.escala_id, a.unidade_id, a.servico_id, a.guarnicao_id, a.funcao_id, fu.nome, t.inicio, t.fim, k.estado, e.distribuicao`,
      [unidadeId, primeiro],
    )
  ).rows;

  // quem não vê a escala na Grade não vê as horas dela aqui (o que não tem escala não tem estado: sempre entra)
  const visivel = visibilidadeDoMes(c, usuarioId, mes);
  const visiveis: Grupo[] = [];
  for (const g of grupos) {
    if (g.escalaId === null || (await visivel({ id: g.escalaId, unidadeId: g.unidadeId, dosOficiais: g.distribuicao !== 'pre_escala', estado: g.estado }))) visiveis.push(g);
  }
  const estadosVisiveis: EstadoDoPainel[] = [];
  for (const estado of ESTADOS_DO_PAINEL) {
    if (await visivel({ id: unidadeId, unidadeId, dosOficiais: false, estado })) estadosVisiveis.push(estado);
  }
  const pedidos = new Set<string>(opcoes.estados);
  const noFiltro = visiveis.filter((g) => g.escalaId === null || pedidos.has(g.estado === 'remessada' ? 'publicada' : g.estado));

  // ---- as cotas do mês (da unidade e, com as subordinadas, das de baixo)
  const cotas = (
    await c.query<{ id: string; unidadeId: string; servicoId: string; quantidade: number; prioridade: number; vale: string; nivel: number }>(
      `select c.id, c.unidade_id as "unidadeId", c.servico_id as "servicoId", c.quantidade, c.prioridade, servico_em_vigor(c.servico_id, c.unidade_id, c.mes) as vale, nlevel(u.caminho) as nivel
         from cota c join unidade u on u.id = c.unidade_id
        where ${noAlcance('c.unidade_id')} and c.mes = $2::date`,
      [unidadeId, primeiro],
    )
  ).rows;

  // ---- os serviços: os que têm hora no mês ou cota
  const idsDeServico = [...new Set([...visiveis.map((g) => g.servicoId), ...cotas.map((x) => x.vale), ...cotas.map((x) => x.servicoId)])];
  const cadastro = new Map(
    (
      await c.query<{ id: string; nome: string; cor: string; tipo: string; semEscala: boolean; administrativo: boolean; ordem: number | null; unidadeId: string; nivel: number }>(
        // 6.300: o expediente é o Serviço Administrativo de alguma unidade (a tabela dos papéis), e não o nome
        `select s.id, s.nome, s.cor, s.tipo, s.sem_escala as "semEscala", exists (select 1 from servico_do_papel p where p.papel = 'administrativo' and p.servico_id = s.id) as administrativo,
                -- 6.307.2: a ordem do serviço nas escalas ativas de pré-escala (a menor, se está em mais de uma), e não o nome, põe o Pronto e o Saldo na frente
                (select min(es.ordem) from escala_servico es join escala e on e.id = es.escala_id where es.servico_id = s.id and e.ativa and e.distribuicao = 'pre_escala')::int as ordem, s.unidade_id as "unidadeId", nlevel(u.caminho) as nivel
           from servico s join unidade u on u.id = s.unidade_id where s.id = any($1::uuid[])`,
        [idsDeServico],
      )
    ).rows.map((s) => [s.id, s]),
  );
  const doNome = new Map<string, ServicoDoPainel & { tipo: string; ordem: number | null }>();
  const grupoDoServico = new Map<string, string>(); // id gravado -> id do item no Painel
  // o do nome: o da própria unidade; sem ele, o de mais alto nível
  const preferidos = [...cadastro.values()].sort((a, b) => Number(b.unidadeId === unidadeId) - Number(a.unidadeId === unidadeId) || a.nivel - b.nivel || a.id.localeCompare(b.id));
  for (const s of preferidos) {
    const k = chave(s.nome);
    const item = doNome.get(k) ?? { id: s.id, nome: s.nome, cor: s.cor, tipo: s.tipo, ordem: s.ordem, expediente: false, semEscala: false };
    if (s.ordem !== null && (item.ordem === null || s.ordem < item.ordem)) item.ordem = s.ordem;
    item.expediente ||= s.administrativo;
    item.semEscala ||= s.semEscala;
    doNome.set(k, item);
    grupoDoServico.set(s.id, item.id);
  }
  const comHora = new Set(visiveis.filter((g) => g.escalaId === null || g.distribuicao === 'pre_escala').map((g) => grupoDoServico.get(g.servicoId)!));
  const foraDaConta = new Set([...doNome.values()].filter((s) => s.expediente || s.semEscala).map((s) => s.id));
  const servicos: ServicoDoPainel[] = [...doNome.values()]
    .filter((s) => comHora.has(s.id))
    .sort(
      (a, b) =>
        Number(a.expediente || a.semEscala) - Number(b.expediente || b.semEscala) ||
        TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo) ||
        (a.ordem ?? 99) - (b.ordem ?? 99) ||
        porNome(a, b),
    )
    .map(({ tipo: _tipo, ordem: _ordem, ...s }) => s);

  // ---- as guarnições: as da meta padrão (na ordem dela) e depois as outras que têm gente no mês, pelo nome
  const meta = (await metaPadraoDoDia(c, unidadeId, dias[dias.length - 1]!)).guarnicoes;
  const idsDeGuarnicao = [...new Set(visiveis.flatMap((g) => (g.guarnicaoId ? [g.guarnicaoId] : [])))];
  // o nome de cada guarnição e, 6.252, a composição dela em vigor no mês (as funções do modo Funções), na mesma consulta
  const dasGuarnicoes = (
    await c.query<{ id: string; nome: string; funcaoId: string | null; funcaoNome: string | null }>(
      `select g.id, g.nome, co.funcao_id as "funcaoId", f.nome as "funcaoNome"
         from guarnicao g
         left join guarnicao_versao v on v.guarnicao_id = g.id
          and v.vigencia_desde = (select max(x.vigencia_desde) from guarnicao_versao x where x.guarnicao_id = g.id and x.vigencia_desde <= $2::date)
         left join composicao co on co.guarnicao_versao_id = v.id
         left join funcao f on f.id = co.funcao_id
        where g.id = any($1::uuid[])
        order by g.id, co.ordem, co.funcao_id`,
      [[...new Set([...meta.map((g) => g.guarnicaoId), ...idsDeGuarnicao])], primeiro],
    )
  ).rows;
  const nomes = new Map(dasGuarnicoes.map((g) => [g.id, g.nome]));
  const guarnicaoDoNome = new Map<string, { id: string; nome: string }>();
  for (const g of meta) guarnicaoDoNome.set(chave(g.nome), { id: g.guarnicaoId, nome: g.nome });
  const daMeta = [...guarnicaoDoNome.values()];
  const outras: { id: string; nome: string }[] = [];
  const grupoDaGuarnicao = new Map<string, string>();
  for (const g of visiveis) {
    if (!g.guarnicaoId || foraDaConta.has(grupoDoServico.get(g.servicoId)!) || (g.escalaId !== null && g.distribuicao !== 'pre_escala')) continue;
    const nome = nomes.get(g.guarnicaoId)!;
    let item = guarnicaoDoNome.get(chave(nome));
    if (!item) {
      item = { id: g.guarnicaoId, nome };
      guarnicaoDoNome.set(chave(nome), item);
      outras.push(item);
    }
    grupoDaGuarnicao.set(g.guarnicaoId, item.id);
  }
  const guarnicoes: GuarnicaoDoPainel[] = [...daMeta, ...outras.sort(porNome)].map((g, ordem) => ({ id: g.id, nome: g.nome, ordem }));

  // ---- 6.252: as funções, uma por nome (como as guarnições): as da composição das guarnições no mês e as que têm hora lançada; cada uma diz em que guarnições existe
  // a guarnição da meta que ninguém usou no mês é ela mesma; a que só tem hora de Expediente ou de serviço sem guarnição não está na lista do Painel (nulo)
  const unificada = (id: string) => grupoDaGuarnicao.get(id) ?? guarnicaoDoNome.get(chave(nomes.get(id) ?? ''))?.id ?? null;
  const funcaoDoNome = new Map<string, { id: string; nome: string; guarnicaoIds: Set<string> }>();
  const grupoDaFuncao = new Map<string, string>(); // id gravado -> id da função no Painel
  const registrarFuncao = (id: string, nome: string, guarnicaoId: string | null) => {
    const item = funcaoDoNome.get(chave(nome)) ?? { id, nome, guarnicaoIds: new Set<string>() };
    if (guarnicaoId) item.guarnicaoIds.add(guarnicaoId);
    funcaoDoNome.set(chave(nome), item);
    grupoDaFuncao.set(id, item.id);
  };
  for (const x of dasGuarnicoes) {
    const guarnicao = unificada(x.id);
    if (x.funcaoId && guarnicao) registrarFuncao(x.funcaoId, x.funcaoNome!, guarnicao);
  }
  for (const g of visiveis) {
    if (!g.funcaoId || foraDaConta.has(grupoDoServico.get(g.servicoId)!) || (g.escalaId !== null && g.distribuicao !== 'pre_escala')) continue;
    registrarFuncao(g.funcaoId, g.funcaoNome!, g.guarnicaoId ? grupoDaGuarnicao.get(g.guarnicaoId)! : null);
  }
  const funcoes: FuncaoDoPainel[] = [
    ...[...funcaoDoNome.values()].sort(porNome).map((f, ordem) => ({ id: f.id, nome: f.nome, ordem, guarnicaoIds: [...f.guarnicaoIds].sort() })),
    { id: null, nome: 'Sem função', ordem: funcaoDoNome.size, guarnicaoIds: [] },
  ];

  // ---- as cotas, uma por nome de serviço
  const metasDe = await diasDasCotas(c, cotas.map((x) => x.id));
  const turnos = (
    await c.query<{ servicoId: string; inicio: string; fim: string }>(
      `select servico_id as "servicoId", to_char(inicio, 'HH24:MI') as inicio, to_char(fim, 'HH24:MI') as fim from turno where servico_id = any($1::uuid[])`,
      [cotas.map((x) => x.vale)],
    )
  ).rows;
  type Cota = CotaDoPainel & { donas: { unidadeId: string; servicoId: string }[]; duracoes: number[] };
  const cotaDoNome = new Map<string, Cota>();
  for (const x of [...cotas].sort((a, b) => Number(b.unidadeId === unidadeId) - Number(a.unidadeId === unidadeId) || a.nivel - b.nivel || a.prioridade - b.prioridade || a.id.localeCompare(b.id))) {
    const nome = cadastro.get(x.servicoId)!.nome;
    const item = cotaDoNome.get(chave(nome)) ?? { id: x.id, servicoId: x.servicoId, nome, quantidade: 0, prioridade: x.prioridade, horasPorCota: 0, metas: [], donas: [], duracoes: [] };
    item.quantidade += x.quantidade;
    for (const m of metasDe.get(x.id) ?? []) {
      // 6.296: o dia sem cota (meta 0 e máximo 0) não é dia com meta
      if (diaSemCota(m)) continue;
      const ja = item.metas.find((y) => y.data === m.data);
      if (ja) ja.minimo += m.minimo;
      else item.metas.push({ data: m.data, minimo: m.minimo });
    }
    item.donas.push({ unidadeId: x.unidadeId, servicoId: x.vale });
    item.duracoes.push(...turnos.filter((t) => t.servicoId === x.vale).map((t) => horasDe(t.inicio, t.fim)));
    cotaDoNome.set(chave(nome), item);
  }
  const daCota = new Map<string, string>(); // "unidade|serviço" -> id da cota no Painel
  for (const item of cotaDoNome.values()) for (const d of item.donas) daCota.set(`${d.unidadeId}|${d.servicoId}`, item.id);
  const listaDeCotas: CotaDoPainel[] = [...cotaDoNome.values()]
    .sort((a, b) => a.prioridade - b.prioridade || porNome(a, b))
    .map(({ donas: _donas, duracoes, metas, ...x }) => ({
      ...x,
      horasPorCota: duracoes.length ? duracoes.reduce((s, h) => s + h, 0) / duracoes.length : 0,
      metas: metas.sort((a, b) => a.data.localeCompare(b.data)),
    }));

  // ---- as somas por dia
  type Soma = { horas: number; n: number; militares: Set<string> };
  const somar = <K>(mapa: Map<K, Soma>, k: K, g: Grupo) => {
    const s = mapa.get(k) ?? { horas: 0, n: 0, militares: new Set<string>() };
    s.horas += g.n * horasDe(g.inicio, g.fim);
    s.n += g.n;
    for (const m of g.militares) s.militares.add(m);
    mapa.set(k, s);
  };
  const porDia = new Map(dias.map((data) => [data, { servicos: new Map<string, Soma>(), guarnicoes: new Map<string | null, Soma>(), funcoes: new Map<string, Soma & { guarnicaoId: string | null; funcaoId: string | null }>(), cotas: new Map<string, Soma>() }]));
  for (const g of noFiltro) {
    const dia = porDia.get(g.data)!;
    // a cota conta tudo o que a consome (a rodada dos oficiais também), como a tela Cotas
    const cota = daCota.get(`${g.unidadeId}|${g.servicoId}`);
    if (cota) somar(dia.cotas, cota, g);
    if (g.escalaId !== null && g.distribuicao !== 'pre_escala') continue; // a Grade não mostra a rodada dos oficiais
    const servico = grupoDoServico.get(g.servicoId)!;
    somar(dia.servicos, servico, g);
    if (!foraDaConta.has(servico)) {
      const guarnicao = g.guarnicaoId ? grupoDaGuarnicao.get(g.guarnicaoId)! : null;
      somar(dia.guarnicoes, guarnicao, g);
      // 6.252: o modo Funções: a mesma conta, por guarnição e função (quem tem guarnição e não tem função, ou nenhuma das duas, é "Sem função")
      const funcao = g.funcaoId ? grupoDaFuncao.get(g.funcaoId)! : null;
      const chaveDaParte = `${guarnicao}|${funcao}`;
      somar(dia.funcoes as Map<string, Soma>, chaveDaParte, g);
      Object.assign(dia.funcoes.get(chaveDaParte)!, { guarnicaoId: guarnicao, funcaoId: funcao });
    }
  }

  const feriados = new Map<string, string>();
  for (const f of await feriadosDoAno(c, unidadeId, Number(mes.slice(0, 4)))) if (f.data.startsWith(mes) && !feriados.has(f.data)) feriados.set(f.data, f.descricao);
  // o site conta os militares distintos entre os itens ligados: cada um vira um número, sem nome, só desta resposta
  const numeros = new Map<string, number>();
  const numeroDe = (militarId: string) => numeros.get(militarId) ?? (numeros.set(militarId, numeros.size), numeros.size - 1);
  const linhas = <K>(mapa: Map<K, Soma>) => [...mapa].map(([id, s]) => ({ id, horas: s.horas, militares: s.militares.size, quem: [...s.militares].map(numeroDe) }));

  return {
    mes,
    estadosVisiveis,
    feriados: [...feriados].map(([data, descricao]) => ({ data, descricao })).sort((a, b) => a.data.localeCompare(b.data)),
    servicos,
    guarnicoes,
    funcoes,
    cotas: listaDeCotas,
    dias: dias.map((data) => {
      const d = porDia.get(data)!;
      return {
        data,
        porServico: linhas(d.servicos),
        porGuarnicao: linhas(d.guarnicoes),
        porFuncao: [...d.funcoes.values()].map((s) => ({ guarnicaoId: s.guarnicaoId, funcaoId: s.funcaoId, horas: s.horas, militares: s.militares.size, quem: [...s.militares].map(numeroDe) })),
        porCota: [...d.cotas].map(([id, s]) => ({ id, horas: s.horas, vagas: s.n })),
      };
    }),
  };
}

// O Efetivo do dia da Visualização (6.158): todas as escalas de uma unidade num dia de serviço (das 08h de D às 08h de D+1), por turno, guarnição e função, só com o que a conta pode ver
// (a regra de `visibilidade.ts`; o rascunho nunca entra). Quem manteve o serviço num afastamento (6.175) sai da função como numa permuta: a função fica vaga, com quem saiu e o tipo do afastamento (6.181). É a foto do dia: não é a
// montagem da Confecção (`efetivo/efetivo-do-dia.ts`, o dia do calendário).
import { servicosDosPapeisSql } from '../cadastros/servico-do-papel.ts';
import type { ArvoreDoEfetivo, EfetivoDaCorporacao, EstadoVisivel, GuarnicaoNaCorporacao, LinhaDaFuncaoNaCorporacao, TurnoNaCorporacao } from 'contratos';
import { cnhParaEscala } from 'dominio';
import type { Consulta } from '../banco/banco.ts';
import { versaoNoMes } from '../cadastros/guarnicoes-regras.ts';
import { versoesEmVigor } from '../cadastros/guarnicoes.ts';
import { CADASTRO, temPapel } from '../acesso.ts';
import { ordemDaArvore } from '../arvore.ts';
import { hojeRecife, somarDias } from '../datas.ts';
import { diaDoServico } from './dia-de-servico.ts';
import { permutasAutorizadas } from '../permutas/permutas.ts';
import { visibilidadeDoMes } from './visibilidade.ts';

const ALFABETICA = (a: string, b: string) => a.localeCompare(b, 'pt-BR');

/** Uma linha de função de um militar numa guarnição (o acúmulo é a mesma alocação em outra função), já com o dia e a hora de início do turno. */
type Ocupacao = {
  alocacaoId: string; data: string; inicio: string; fim: string; letra: string; instante: string;
  escalaId: string; escala: string; oficiais: boolean; estado: EstadoVisivel; emRetificacao: boolean;
  guarnicaoId: string; funcaoId: string;
  servico: string; cor: string;
  militarId: string; nomeGuerra: string; matricula: string; posto: string; ordemDoPosto: number; antiguidade: number | null;
  /** o tipo do afastamento que cobre o dia da alocação (6.175.1: o serviço mantido); sem afastamento, nulo */
  afastamento: string | null;
  /** 6.266: o militar é do quadro de motoristas e as categorias que a carteira habilita (vazio fora do quadro); a alocação de acúmulo não marca: o motorista aparece na função principal só */
  motorista: boolean; cnh: string[]; acumulo: boolean;
};

/**
 * O trecho `where` do que pode ser do dia de serviço D (`$2`): a alocação de D−1 a D+1 (quem decide o dia é `diaDoServico`, 6.202), de escala (o serviço sem escala não entra), com
 * guarnição e função, sem o expediente e fora do rascunho (a linha do estado só existe fora dele). O militar afastado no dia em que o serviço começa fica na consulta: é o serviço mantido (6.175), que leva o tipo do afastamento
 * e que a montagem do cartão tira da função (6.181).
 */
const DO_DIA_DE_SERVICO = `a.unidade_id = $1 and a.data between ($2::date - 1) and ($2::date + 1) and a.guarnicao_id is not null and a.funcao_id is not null and k.estado <> 'rascunho'
   and s.id is distinct from ${servicosDosPapeisSql('administrativo', 'a.unidade_id')}`;

async function ocupacoesDoDia(c: Consulta, unidadeId: string, dia: string): Promise<Ocupacao[]> {
  const { rows: perto } = await c.query<{
    id: string; data: string; inicio: string; fim: string; letra: string; escala_id: string; escala: string; oficiais: boolean; estado: EstadoVisivel; em_retificacao: boolean;
    guarnicao_id: string; funcao_id: string; servico: string; cor: string; militar_id: string; nome_guerra: string; matricula: string; posto: string; ordem: number; antiguidade: number | null;
    afastamento: string | null; motorista: boolean; cnh: string[];
  }>(
    `select a.id, to_char(a.data, 'YYYY-MM-DD') as data, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, t.letra,
            a.escala_id, e.nome as escala, (e.distribuicao <> 'pre_escala') as oficiais, k.estado, k.em_retificacao, a.guarnicao_id, a.funcao_id, s.nome as servico, s.cor,
            m.id as militar_id, m.nome_guerra, m.matricula, p.sigla as posto, p.ordem, m.antiguidade, m.motorista, m.cnh,
            (select t2.nome from afastamento f join tipo_afastamento t2 on t2.id = f.tipo_afastamento_id
              where f.militar_id = a.militar_id and f.inicio <= a.data and f.fim >= a.data order by f.inicio, f.id limit 1) as afastamento
       from alocacao a
       join escala e on e.id = a.escala_id
       join escala_estado k on k.escala_id = a.escala_id and k.unidade_id = a.unidade_id and k.mes = date_trunc('month', a.data)::date
       join turno t on t.id = a.turno_id
       join servico s on s.id = a.servico_id
       join militar m on m.id = a.militar_id
       join posto_grad p on p.id = m.posto_grad_id
      where ${DO_DIA_DE_SERVICO}`,
    [unidadeId, dia],
  );
  const rows = perto.filter((r) => diaDoServico(r.data, r.inicio, r.fim) === dia);
  if (!rows.length) return [];
  const acumulos = (
    await c.query<{ alocacao_id: string; guarnicao_id: string; funcao_id: string }>('select alocacao_id, guarnicao_id, funcao_id from alocacao_acumulo where alocacao_id = any($1::uuid[])', [rows.map((r) => r.id)])
  ).rows;
  const da = (r: (typeof rows)[number], guarnicaoId: string, funcaoId: string, acumulo = false): Ocupacao => ({
    alocacaoId: r.id, data: r.data, inicio: r.inicio, fim: r.fim, letra: r.letra, instante: `${r.data}T${r.inicio}`, escalaId: r.escala_id, escala: r.escala, oficiais: r.oficiais, estado: r.estado, emRetificacao: r.em_retificacao,
    guarnicaoId, funcaoId, servico: r.servico, cor: r.cor, militarId: r.militar_id, nomeGuerra: r.nome_guerra, matricula: r.matricula, posto: r.posto, ordemDoPosto: r.ordem, antiguidade: r.antiguidade, afastamento: r.afastamento,
    motorista: r.motorista, cnh: cnhParaEscala(r), acumulo,
  });
  return [...rows.map((r) => da(r, r.guarnicao_id, r.funcao_id)), ...acumulos.map((x) => da(rows.find((r) => r.id === x.alocacao_id)!, x.guarnicao_id, x.funcao_id, true))];
}

const porAntiguidade = (a: Ocupacao, b: Ocupacao) => b.ordemDoPosto - a.ordemDoPosto || (a.antiguidade ?? 1e9) - (b.antiguidade ?? 1e9) || ALFABETICA(a.nomeGuerra, b.nomeGuerra);

/** A escala que o cartão diz: a prévia, quando há prévia nele (a pessoa precisa saber); senão a que tem mais gente no cartão. */
function escalaDoCartao(linhas: Ocupacao[]): { escalaId: string; nome: string; estado: EstadoVisivel } {
  const porEscala = new Map<string, { escalaId: string; nome: string; estado: EstadoVisivel; n: number }>();
  for (const o of linhas) porEscala.set(o.escalaId, { escalaId: o.escalaId, nome: o.escala, estado: o.estado, n: (porEscala.get(o.escalaId)?.n ?? 0) + 1 });
  const [primeira] = [...porEscala.values()].sort((a, b) => Number(b.estado === 'previa') - Number(a.estado === 'previa') || b.n - a.n || ALFABETICA(a.nome, b.nome));
  return { escalaId: primeira!.escalaId, nome: primeira!.nome, estado: primeira!.estado };
}

/** Uma escala em prévia que entrou no efetivo do dia, com o mês da alocação (o documento em PDF da 6.161 guarda a lista: só quem vê cada uma abre o documento). */
export type PreviaNoEfetivo = { escalaId: string; mes: string; oficiais: boolean };

export async function montarEfetivoDaCorporacao(c: Consulta, usuarioId: string, unidadeId: string, dia: string): Promise<EfetivoDaCorporacao> {
  return (await montarEfetivoComPrevias(c, usuarioId, unidadeId, dia)).efetivo;
}

/** O efetivo do dia e as escalas em prévia que entraram nele (por escala e mês: na virada do mês, a mesma escala pode estar publicada num mês e em prévia no outro). */
/**
 * `agrupar`: `'letra'` (a tela, 6.158) faz um bloco por horário e letra do turno; `'horario'` (o documento do dia, 6.161.3) junta as letras do mesmo horário, e a mesma guarnição no mesmo horário
 * vira um cartão só, com as vagas contadas sobre todos os ocupantes (o `letra` do bloco fica o da primeira ocupação).
 */
export async function montarEfetivoComPrevias(
  c: Consulta,
  usuarioId: string,
  unidadeId: string,
  dia: string,
  opcoes: { agrupar?: 'letra' | 'horario'; /** 6.196: o número do SEI junto de quem saiu por permuta (só o documento em PDF) */ comSei?: boolean } = {},
): Promise<{ efetivo: EfetivoDaCorporacao; previas: PreviaNoEfetivo[] }> {
  const unidade = (await c.query<{ sigla: string }>('select sigla from unidade where id = $1', [unidadeId])).rows[0];
  const base: EfetivoDaCorporacao = { dia, unidadeId, unidadeSigla: unidade?.sigla ?? '', turnos: [], escalas: [] };
  const todas = await ocupacoesDoDia(c, unidadeId, dia);
  if (!todas.length) return { efetivo: base, previas: [] };

  // a visibilidade: uma por escala e mês (o mês é o da alocação: o turno da noite do último dia do mês e o das 06h do dia 1 podem ter estados diferentes)
  const podePorMes = new Map<string, ReturnType<typeof visibilidadeDoMes>>();
  const decididas = new Map<string, boolean>();
  const visiveis: Ocupacao[] = [];
  for (const o of todas) {
    const mes = o.data.slice(0, 7);
    const chave = `${o.escalaId}|${mes}`;
    if (!decididas.has(chave)) {
      if (!podePorMes.has(mes)) podePorMes.set(mes, visibilidadeDoMes(c, usuarioId, mes));
      decididas.set(chave, await podePorMes.get(mes)!({ id: o.escalaId, unidadeId, dosOficiais: o.oficiais, estado: o.estado }));
    }
    if (decididas.get(chave)) visiveis.push(o);
  }
  if (!visiveis.length) return { efetivo: base, previas: [] };

  const guarnicaoIds = [...new Set(visiveis.map((o) => o.guarnicaoId))];
  const nomesDasGuarnicoes = new Map((await c.query<{ id: string; nome: string }>('select id, nome from guarnicao where id = any($1::uuid[])', [guarnicaoIds])).rows.map((g) => [g.id, g.nome]));
  const nomesDasFuncoes = new Map(
    (await c.query<{ id: string; nome: string }>('select id, nome from funcao where id = any($1::uuid[])', [[...new Set(visiveis.map((o) => o.funcaoId))]])).rows.map((f) => [f.id, f.nome]),
  );
  // 6.215: só as versões que valem nos meses dos turnos do dia (o do dia e, na virada, o vizinho), e não a história inteira de cada guarnição
  const meses = visiveis.map((o) => o.data.slice(0, 7)).sort();
  const versoes = await versoesEmVigor(c, guarnicaoIds, meses[0]!, meses.at(-1)!);
  const permutas = await permutasAutorizadas(c, [...new Set(visiveis.map((o) => o.alocacaoId))]);

  const blocos = new Map<string, { letra: string; inicio: string; fim: string; data: string; instante: string; ocupacoes: Ocupacao[] }>();
  for (const o of visiveis) {
    const chave = opcoes.agrupar === 'horario' ? `${o.instante}|${o.fim}` : `${o.instante}|${o.fim}|${o.letra}`;
    const b = blocos.get(chave) ?? { letra: o.letra, inicio: o.inicio, fim: o.fim, data: o.data, instante: o.instante, ocupacoes: [] };
    b.ocupacoes.push(o);
    blocos.set(chave, b);
  }

  const turnos: TurnoNaCorporacao[] = [...blocos.values()]
    .sort((a, b) => (a.instante < b.instante ? -1 : a.instante > b.instante ? 1 : a.fim < b.fim ? -1 : a.fim > b.fim ? 1 : ALFABETICA(a.letra, b.letra)))
    .map((b) => {
      const mes = b.data.slice(0, 7);
      const cartoes = guarnicaoIds
        .map((guarnicaoId) => ({ guarnicaoId, dela: b.ocupacoes.filter((o) => o.guarnicaoId === guarnicaoId), versao: versaoNoMes(versoes.get(guarnicaoId) ?? [], mes) }))
        .filter((x) => x.dela.length > 0)
        .sort((x, y) => (x.versao?.prioridade ?? 1e9) - (y.versao?.prioridade ?? 1e9) || ALFABETICA(nomesDasGuarnicoes.get(x.guarnicaoId) ?? '', nomesDasGuarnicoes.get(y.guarnicaoId) ?? ''));
      const guarnicoes: GuarnicaoNaCorporacao[] = cartoes.map(({ guarnicaoId, dela, versao }) => {
        // as funções na ordem da composição; a função que não é mais da composição (a versão mudou) vem depois, pelo nome
        const composicao = versao?.composicao ?? [];
        const foraDaComposicao = [...new Set(dela.map((o) => o.funcaoId))].filter((id) => !composicao.some((f) => f.funcaoId === id)).sort((x, y) => ALFABETICA(nomesDasFuncoes.get(x) ?? '', nomesDasFuncoes.get(y) ?? ''));
        const linhas: LinhaDaFuncaoNaCorporacao[] = [];
        let ativada = Boolean(versao?.ativa) && composicao.length > 0;
        for (const f of [...composicao.map((x) => ({ funcaoId: x.funcaoId, funcao: x.funcao, minimo: x.minimo })), ...foraDaComposicao.map((id) => ({ funcaoId: id, funcao: nomesDasFuncoes.get(id) ?? '', minimo: 0 }))]) {
          // 6.181: quem manteve o serviço num afastamento saiu da função, como numa permuta: a função fica vaga, com quem saiu; ele não conta como de serviço nem preenche o mínimo. Na função, primeiro quem
          // está de serviço, depois as vagas de quem saiu (cada uma no lugar de uma vaga comum) e, por último, as vagas comuns que faltam para o mínimo; os dois grupos, pela antiguidade
          const doDia = dela.filter((o) => o.funcaoId === f.funcaoId).sort(porAntiguidade);
          const presentes = doDia.filter((o) => !o.afastamento);
          const sairam = doDia.filter((o) => o.afastamento);
          for (const o of presentes) {
            const permuta = permutas.get(o.alocacaoId);
            const original = permuta?.original;
            const sei = opcoes.comSei ? permuta?.numeroSei : null;
            linhas.push({
              funcao: f.funcao, vaga: false, posto: o.posto, nomeGuerra: o.nomeGuerra, matricula: o.matricula, servico: { nome: o.servico, cor: o.cor },
              ...(o.motorista && !o.acumulo ? { motorista: { cnh: o.cnh, ordemDoPosto: o.ordemDoPosto, antiguidade: o.antiguidade } } : {}),
              ...(original ? { saiu: { posto: original.posto, nomeGuerra: original.nomeGuerra, matricula: original.matricula, ...(sei ? { sei } : {}) } } : {}),
            });
          }
          // quem saiu por afastamento e entrou por permuta mostra só o afastamento (a linha da permuta não vem)
          for (const o of sairam) linhas.push({ funcao: f.funcao, vaga: true, saiuPorAfastamento: { posto: o.posto, nomeGuerra: o.nomeGuerra, matricula: o.matricula, afastamento: o.afastamento! } });
          for (let i = presentes.length + sairam.length; i < f.minimo; i++) linhas.push({ funcao: f.funcao, vaga: true });
          if (presentes.length < f.minimo) ativada = false;
        }
        return { guarnicaoId, nome: nomesDasGuarnicoes.get(guarnicaoId) ?? '', descricao: versao?.tipoViatura ?? null, viatura: versao?.viatura ?? null, ativada, escala: escalaDoCartao(dela), linhas };
      });
      // o fim cai depois do dia D? (o turno que vira o dia, ou o que começa no dia seguinte)
      const fimNoDiaSeguinte = (b.fim <= b.inicio ? somarDias(b.data, 1) : b.data) > dia;
      // onde o turno começa em relação às 08h do dia D (6.202): a tela desenha a régua por aqui
      const desde = (b.data > dia ? 1440 : b.data < dia ? -1440 : 0) + Number(b.inicio.slice(0, 2)) * 60 + Number(b.inicio.slice(3, 5)) - 480;
      return { letra: b.letra, inicio: b.inicio, fim: b.fim, fimNoDiaSeguinte, desde, guarnicoes };
    });

  // a lista do pé: uma por escala que entrou na foto, na ordem do primeiro serviço dela (e, no mesmo horário, pelo nome), com a cor desse serviço e o estado do primeiro turno
  const primeiraDe = new Map<string, Ocupacao>();
  for (const o of [...visiveis].sort((a, b) => (a.instante < b.instante ? -1 : a.instante > b.instante ? 1 : ALFABETICA(a.escala, b.escala)))) if (!primeiraDe.has(o.escalaId)) primeiraDe.set(o.escalaId, o);
  const escalas = [...primeiraDe.values()].map((o) => ({ escalaId: o.escalaId, nome: o.escala, cor: o.cor, estado: o.estado, emRetificacao: o.emRetificacao }));

  const previas = [...new Map(visiveis.filter((o) => o.estado === 'previa').map((o) => [`${o.escalaId}|${o.data.slice(0, 7)}`, { escalaId: o.escalaId, mes: o.data.slice(0, 7), oficiais: o.oficiais }])).values()];
  return { efetivo: { ...base, turnos, escalas }, previas };
}

/**
 * 6.255: as unidades de baixo de `unidadeId` (ativas no dia, na ordem da árvore) com quantas guarnições cada uma tem no dia de serviço, com o que a conta pode ver (a mesma regra de visibilidade do efetivo de cada unidade).
 * Duas leituras para a árvore inteira, qualquer que seja o tamanho dela: as unidades e as guarnições do dia agrupadas por unidade, escala, mês e horário. O efetivo de cada unidade só se lê quando o bloco dela é aberto.
 */
export async function arvoreDoEfetivo(c: Consulta, usuarioId: string, unidadeId: string, dia: string): Promise<Omit<ArvoreDoEfetivo, 'podeGerarPdf'>> {
  const unidades = (
    await c.query<{ id: string; sigla: string; mae_id: string | null; trilha: string[] }>(
      `select u.id, u.sigla, u.mae_id, array(select a.sigla::text from unidade a where a.caminho @> u.caminho and a.caminho <@ g.caminho order by nlevel(a.caminho)) as trilha
         from unidade u join unidade g on g.id = $1
        where u.caminho <@ g.caminho and u.desde <= $2::date and (u.ate is null or u.ate >= $2::date)`,
      [unidadeId, dia],
    )
  ).rows;
  // a própria unidade vem na mesma leitura (ela conta as guarnições dela, para o PDF); as de baixo são as outras
  if (unidades.length <= 1) return { unidades: [], proprias: 0 };
  const grupos = (
    await c.query<{ unidade_id: string; escala_id: string; oficiais: boolean; estado: EstadoVisivel; data: string; inicio: string; fim: string; guarnicao_id: string }>(
      `select a.unidade_id, a.escala_id, (e.distribuicao <> 'pre_escala') as oficiais, k.estado, to_char(a.data, 'YYYY-MM-DD') as data, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, a.guarnicao_id
         from alocacao a
         join escala e on e.id = a.escala_id
         join escala_estado k on k.escala_id = a.escala_id and k.unidade_id = a.unidade_id and k.mes = date_trunc('month', a.data)::date
         join turno t on t.id = a.turno_id
         join servico s on s.id = a.servico_id
        where a.unidade_id = any($1::uuid[]) and a.data between ($2::date - 1) and ($2::date + 1) and a.guarnicao_id is not null and a.funcao_id is not null and k.estado <> 'rascunho'
          and s.id is distinct from ${servicosDosPapeisSql('administrativo', 'a.unidade_id')}
        group by a.unidade_id, a.escala_id, e.distribuicao, k.estado, a.data, t.inicio, t.fim, a.guarnicao_id`,
      [unidades.map((u) => u.id), dia],
    )
  ).rows;
  // a visibilidade: uma decisão por unidade, escala, mês e estado (a publicada não consulta nada). Quem lê por nível a unidade pedida lê todas as de baixo (a prévia inclusive): uma consulta só; as outras
  // contas decidem a prévia unidade por unidade, e o custo cresce com o número de unidades que têm prévia no dia
  const veTudo = grupos.some((g) => g.estado === 'previa') ? await temPapel(c, usuarioId, unidadeId, CADASTRO, hojeRecife()) : false;
  const podePorMes = new Map<string, ReturnType<typeof visibilidadeDoMes>>();
  const decididas = new Map<string, boolean>();
  const guarnicoes = new Map<string, Set<string>>();
  for (const g of grupos) {
    if (diaDoServico(g.data, g.inicio, g.fim) !== dia) continue;
    const mes = g.data.slice(0, 7);
    const chave = `${g.unidade_id}|${g.escala_id}|${mes}`;
    if (!decididas.has(chave)) {
      if (!podePorMes.has(mes)) podePorMes.set(mes, visibilidadeDoMes(c, usuarioId, mes));
      decididas.set(chave, veTudo || (await podePorMes.get(mes)!({ id: g.escala_id, unidadeId: g.unidade_id, dosOficiais: g.oficiais, estado: g.estado })));
    }
    if (!decididas.get(chave)) continue;
    const dela = guarnicoes.get(g.unidade_id) ?? new Set<string>();
    dela.add(g.guarnicao_id);
    guarnicoes.set(g.unidade_id, dela);
  }
  return {
    unidades: unidades
      .filter((u) => u.id !== unidadeId)
      .sort((x, y) => ordemDaArvore(x.trilha, y.trilha))
      .map((u) => ({ id: u.id, sigla: u.sigla, maeId: u.mae_id, guarnicoes: guarnicoes.get(u.id)?.size ?? 0 })),
    proprias: guarnicoes.get(unidadeId)?.size ?? 0,
  };
}

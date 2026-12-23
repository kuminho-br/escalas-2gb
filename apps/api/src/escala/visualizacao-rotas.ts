// A visualização de escalas para a corporação (fases 7.3 e 7.3.1): a lista do mês, a escala em leitura, o registro das alterações no passado e a escala do próprio militar. Quem vê cada
// estado está em `visibilidade.ts`; não toca nas camadas de visão da "escala em montagem": o rascunho continua só de quem já via.
import { servicosDosPapeisSql } from '../cadastros/servico-do-papel.ts';
import { Data, Id, LIMITE_DE_PROXIMOS, Mes, mesParaData, PedidoDeDocumento, somarMeses, type DocumentoNoHistorico, type EscalaDoMes, type EscalaVisivel, type MeuServico, type MinhaEscala, type ProximosServicos } from 'contratos';
import { parametroEmVigorDasUnidades } from '../cadastros/configuracoes.ts';
import { Hono } from 'hono';
import { porSigla } from '../arvore.ts';
import { CADASTRO, exigirSessao, recusaDePapel, unidadeDoRegistro, type AmbienteApi } from '../acesso.ts';
import { exigirLeituraDaEscala } from '../visao/leitura.ts';
import type { Auth } from '../auth.ts';
import type { Banco, Consulta } from '../banco/banco.ts';
import { agoraRecife, hojeRecife, somarDias } from '../datas.ts';
import { lerRegistro } from '../registro.ts';
import { paraArquivo, quemGerou } from '../documentos/comum.ts';
import { NADA_NO_DIA, documentoDaArvore, documentoDoDia } from '../documentos/efetivo-do-dia.ts';
import { documentoDaEscala } from '../documentos/escala-do-mes.ts';
import { documentoParaAbrir, documentosDaEscala, documentosDoDia, guardarDocumento, historicoDaUnidade } from '../documentos/historico.ts';
import { lerCorpo } from '../erros.ts';
import { arvoreDoEfetivo, montarEfetivoDaCorporacao } from './efetivo-da-corporacao.ts';
import { montarEscalaDoMes } from './leitura.ts';
import { MSG_ESCALA_FORA, resolverUnidadeDoMes, unidadeDoMes } from './unidade-do-mes.ts';
import { podeVerEscala, visibilidadeDoMes } from './visibilidade.ts';

const MES_INVALIDO = 'Mês inválido: use o formato aaaa-mm.';
const NAO_ABERTA = 'Esta escala não está aberta para você.';
const DIA_INVALIDO = 'Dia inválido: use o formato aaaa-mm-dd.';
const UNIDADE_INEXISTENTE = 'Unidade não encontrada.';
const DOCUMENTO_INEXISTENTE = 'Documento não encontrado.';
const SO_QUEM_CONFECCIONA = 'Só quem confecciona a escala gera o PDF.';
const UNIDADE_FORA_DA_ARVORE = 'Só as unidades de baixo da unidade escolhida entram no PDF.';
const LISTA_SEM_ALVO = 'Informe a escala e o mês, ou a unidade e o dia.';

/** A escala como a corporação a vê: só quem está onde, sem a matrícula, a cota de saldo, as remoções nem o que falta para a montagem (esses vêm vazios). O tipo do afastamento fica (6.175.1). */
function paraACorporacao({ preEscala: _preEscala, ...e }: EscalaDoMes): EscalaDoMes {
  const sem = <T extends { matricula: string; saldos?: unknown }>(o: T): T => {
    const { saldos: _saldos, ...resto } = o;
    return { ...resto, matricula: '' } as T;
  };
  return {
    ...e,
    podeAlterarPassado: false,
    resumo: { preenchidas: 0, obrigatorias: 0, obrigatoriasVazias: 0 },
    dias: e.dias.map((d) => ({
      ...d,
      obrigatoriasVazias: 0,
      metasAbaixo: [],
      faixas: d.faixas.map((f) => ({
        ...f,
        removidos: [],
        semPosto: f.semPosto.map(sem),
        guarnicoes: f.guarnicoes.map((g) => ({ ...g, completa: true, faltam: [], funcoes: g.funcoes.map((fn) => ({ ...fn, ocupantes: fn.ocupantes.map(sem) })) })),
      })),
    })),
  };
}

const MSG_NAO_E_MILITAR = 'Esta conta não é de um militar.';

export type LinhaDoServico = {
  id: string; data: string; inicio: string; fim: string; servico: string; cor: string; turno: MeuServico['turno']; escala: string | null; sigla: string; unidade_id: string; escala_id: string | null; turno_id: string;
  guarnicao_id: string | null; guarnicao: string | null; funcao: string | null; estado: MeuServico['estado']; em_retificacao: boolean; oficiais: boolean;
};

/** As colunas dos serviços do militar e o que se junta a elas (as mesmas para a escala do mês e para os próximos serviços); quem chama põe o `where`, com `VISIVEL`, e a ordem. */
const SERVICOS_DO_MILITAR = `select a.id, to_char(a.data, 'YYYY-MM-DD') as data, to_char(t.inicio, 'HH24:MI') as inicio, to_char(t.fim, 'HH24:MI') as fim, s.nome as servico, s.cor, t.letra as turno, e.nome as escala, u.sigla, u.id as unidade_id,
              a.escala_id, a.turno_id, a.guarnicao_id, g.nome as guarnicao, f.nome as funcao, k.estado, coalesce(k.em_retificacao, false) as em_retificacao, coalesce(e.distribuicao = 'rodada_de_cotas', false) as oficiais
         from alocacao a left join escala e on e.id = a.escala_id
         left join escala_estado k on k.escala_id = a.escala_id and k.unidade_id = a.unidade_id and k.mes = date_trunc('month', a.data)::date
         join servico s on s.id = a.servico_id join turno t on t.id = a.turno_id join unidade u on u.id = a.unidade_id
         left join guarnicao g on g.id = a.guarnicao_id left join funcao f on f.id = a.funcao_id`;

// o que o militar vê: o serviço de uma escala que já saiu do rascunho (a linha do estado só existe fora dele) e o lançado sem escala, menos o Expediente (6.119)
// 6.300: o Expediente é o Serviço Administrativo da unidade do lançamento
const VISIVEL = `((a.escala_id is not null and k.escala_id is not null) or (a.escala_id is null and s.id is distinct from ${servicosDosPapeisSql('administrativo', 'a.unidade_id')}))`;

const minutosDe = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));

/** O serviço já acabou em `agora`? O fim é o dia mais a hora do fim; quando o fim não é depois do início (o turno que vira o dia, ou termina à meia-noite), é no dia seguinte. */
function jaAcabou(x: { data: string; inicio: string; fim: string }, agora: { dia: string; minutos: number }): boolean {
  const fimNoDiaSeguinte = minutosDe(x.fim) <= minutosDe(x.inicio);
  const diaDoFim = fimNoDiaSeguinte ? somarDias(x.data, 1) : x.data;
  return diaDoFim < agora.dia || (diaDoFim === agora.dia && minutosDe(x.fim) <= agora.minutos);
}

/** O militar da conta, ou null (a conta não é de um militar). */
async function militarDaConta(banco: Banco, usuarioId: string): Promise<string | null> {
  return (await banco.query<{ militar_id: string }>('select militar_id from usuario where id = $1 and ativo', [usuarioId])).rows[0]?.militar_id ?? null;
}

/**
 * Os serviços do militar no mês que a Minha escala mostra (os das escalas que não são rascunho e os lançados sem escala, menos o Expediente), em ordem de dia e hora. A regra de visibilidade é esta, num
 * lugar só: a Minha escala conta a partir dela.
 */
export async function servicosDaMinhaEscala(banco: Consulta, militarId: string, mes: string): Promise<LinhaDoServico[]> {
  const { rows } = await banco.query<LinhaDoServico>(
    `${SERVICOS_DO_MILITAR}
      where a.militar_id = $1 and a.data >= $2::date and a.data < ($2::date + interval '1 month') and ${VISIVEL}
      order by a.data, t.inicio, s.nome`,
    [militarId, mesParaData(mes)],
  );
  return rows;
}

/** Cada linha como serviço do militar, com quem compõe a guarnição daquele turno. */
async function comComposicao(banco: Banco, militarId: string, rows: LinhaDoServico[]): Promise<MeuServico[]> {
  const servicos: MeuServico[] = [];
  for (const x of rows) {
    const composicao = x.guarnicao_id
      ? (
          await banco.query<{ patente: string; nome_guerra: string; funcao: string | null; militar_id: string }>(
            `select * from (
               select p.sigla as patente, m.nome_guerra, f.nome as funcao, m.id as militar_id
                 from alocacao a join militar m on m.id = a.militar_id join posto_grad p on p.id = m.posto_grad_id left join funcao f on f.id = a.funcao_id
                where a.escala_id = $1 and a.unidade_id = $5 and a.data = $2::date and a.turno_id = $3 and a.guarnicao_id = $4
               union all
               select p.sigla, m.nome_guerra, f.nome, m.id
                 from alocacao_acumulo y join alocacao a on a.id = y.alocacao_id join militar m on m.id = a.militar_id join posto_grad p on p.id = m.posto_grad_id left join funcao f on f.id = y.funcao_id
                where a.escala_id = $1 and a.unidade_id = $5 and a.data = $2::date and a.turno_id = $3 and y.guarnicao_id = $4
             ) todos order by nome_guerra, funcao`,
            [x.escala_id, x.data, x.turno_id, x.guarnicao_id, x.unidade_id],
          )
        ).rows.map((o) => ({ patente: o.patente, nomeGuerra: o.nome_guerra, funcao: o.funcao, eu: o.militar_id === militarId }))
      : [];
    servicos.push({ alocacaoId: x.id, data: x.data, inicio: x.inicio, fim: x.fim, servico: x.servico, cor: x.cor, turno: x.turno, escala: x.escala, unidadeSigla: x.sigla, unidadeId: x.unidade_id, estado: x.estado, emRetificacao: x.em_retificacao, dosOficiais: x.oficiais, guarnicao: x.guarnicao, funcao: x.funcao, composicao });
  }
  return servicos;
}

/** `agora`: o relógio (os testes o trocam). */
export function rotasVisualizacao(dep: { banco: Banco; auth: Auth; agora?: () => Date }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/visualizacao/*', '/eu/escala/*', '/eu/proximos-servicos', '/escalas/:id/mes/:mes/registro']) r.use(caminho, sessao);

  /** As escalas que a conta pode ver no mês (as que já saíram do rascunho e que a regra de `visibilidade.ts` abre para ela), de todas as unidades que não foram extintas. */
  r.get('/visualizacao/escalas/:mes', async (c) => {
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    const { rows } = await dep.banco.query<{ id: string; nome: string; unidade_id: string; sigla: string; estado: EscalaVisivel['estado']; em_retificacao: boolean; em: string; oficiais: boolean }>(
      `select e.id, e.nome, k.unidade_id, u.sigla, k.estado, k.em_retificacao, to_char(k.mudou_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as em, (e.distribuicao <> 'pre_escala') as oficiais
         from escala_estado k join escala e on e.id = k.escala_id join unidade u on u.id = k.unidade_id
        where k.mes = $1::date and (u.ate is null or u.ate >= $2::date)
        order by e.nome`,
      [mesParaData(mes), hojeRecife()],
    );
    // pela sigla da unidade e, dentro dela, pelo nome (a ordem estável guarda a do banco)
    rows.sort((a, b) => porSigla(a.sigla, b.sigla));
    const pode = visibilidadeDoMes(dep.banco, c.get('usuarioId'), mes);
    const abertas: typeof rows = [];
    for (const x of rows) if (await pode({ id: x.id, unidadeId: x.unidade_id, dosOficiais: x.oficiais, estado: x.estado })) abertas.push(x);
    // 6.274: o prazo da remessa de cada linha (o dia-limite do mês seguinte, pelo parâmetro da unidade, herdado de cima): uma leitura só para todas as unidades da lista, e nenhuma com a lista vazia
    const dias = abertas.length ? await parametroEmVigorDasUnidades(dep.banco, [...new Set(abertas.map((x) => x.unidade_id))], 'REMESSA_DIA_LIMITE', mes) : new Map();
    const proximo = somarMeses(mes, 1);
    const lista: EscalaVisivel[] = abertas.map((x) => ({ escalaId: x.id, nome: x.nome, unidadeId: x.unidade_id, unidadeSigla: x.sigla, mes, estado: x.estado, emRetificacao: x.em_retificacao, em: x.em, dosOficiais: x.oficiais, prazoDaRemessa: `${proximo}-${String(Number(dias.get(x.unidade_id))).padStart(2, '0')}` }));
    return c.json(lista);
  });

  /** A escala do mês só para leitura; 404 se ela não está aberta para a conta (rascunho, ou prévia fora do alcance). */
  r.get('/visualizacao/escalas/:id/mes/:mes', async (c) => {
    const id = c.req.param('id');
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    // 6.98.4: o mês da unidade pedida em `?unidade=` (sem ela, o da dona)
    const doMes = await unidadeDoMes(c, dep.banco, id);
    if (doMes instanceof Response) return doMes;
    if (!(await podeVerEscala(dep.banco, c.get('usuarioId'), id, mes, doMes.unidadeId))) return c.json({ erro: NAO_ABERTA }, 404);
    // 6.160: o cadastro do documento da escala da rota (a adaptada de outra unidade também vale pelo dela)
    const doc = (await dep.banco.query<{ titulo: string; militares_doc: 'todos' | 'escalados'; dias_doc: 'todos' | 'com_escalados' }>('select titulo, militares_doc, dias_doc from escala where id = $1', [id])).rows[0]!;
    return c.json({ ...paraACorporacao(await montarEscalaDoMes(dep.banco, id, mes, undefined, doMes.unidadeId)), documento: { titulo: doc.titulo, militares: doc.militares_doc, dias: doc.dias_doc } });
  });

  /** O efetivo do dia de serviço da unidade (6.158), de toda conta e só para leitura: o que a conta pode ver das escalas dela. Quem manteve o serviço num afastamento sai da função: ela fica "(vago)", com quem saiu e o tipo (6.181). */
  r.get('/visualizacao/unidades/:u/efetivo/:dia', async (c) => {
    const dia = c.req.param('dia');
    if (!Data.safeParse(dia).success) return c.json({ erro: DIA_INVALIDO }, 400);
    const unidadeId = c.req.param('u');
    if (!Id.safeParse(unidadeId).success || !(await dep.banco.query('select 1 from unidade where id = $1', [unidadeId])).rows.length) return c.json({ erro: UNIDADE_INEXISTENTE }, 404);
    return c.json(await montarEfetivoDaCorporacao(dep.banco, c.get('usuarioId'), unidadeId, dia));
  });

  /** 6.255: as unidades de baixo da unidade no dia (ativas, na ordem da árvore), cada uma com quantas guarnições tem no dia de serviço: só a árvore, o efetivo de cada uma vem ao abrir o bloco (a rota acima). De toda conta, como o efetivo. */
  r.get('/visualizacao/unidades/:u/efetivo/:dia/arvore', async (c) => {
    const dia = c.req.param('dia');
    if (!Data.safeParse(dia).success) return c.json({ erro: DIA_INVALIDO }, 400);
    const unidadeId = c.req.param('u');
    if (!Id.safeParse(unidadeId).success || !(await dep.banco.query('select 1 from unidade where id = $1', [unidadeId])).rows.length) return c.json({ erro: UNIDADE_INEXISTENTE }, 404);
    const arvore = await arvoreDoEfetivo(dep.banco, c.get('usuarioId'), unidadeId, dia);
    // só a conta que confecciona na unidade (e, por isso, nas de baixo) gera o PDF: a tela só mostra a marca e o botão para ela
    return c.json({ ...arvore, podeGerarPdf: arvore.unidades.length > 0 && (await confecciona(c.get('usuarioId'), unidadeId)) });
  });

  /** 6.159: a unidade da rota existe? (o id inválido também é "não encontrada") */
  const unidadeExiste = async (u: string) => Id.safeParse(u).success && (await dep.banco.query('select 1 from unidade where id = $1', [u])).rows.length > 0;

  /** A conta confecciona na unidade (nível de acesso de auxiliar para cima nela ou acima)? Quem só consulta, pelas camadas de visão, não: a mesma conferência das rotas que alteram a escala (6.229). */
  const confecciona = async (usuarioId: string, unidadeId: string) => !(await recusaDePapel(dep.banco, usuarioId, unidadeId, CADASTRO, hojeRecife()));

  /**
   * Gera o documento em PDF (6.161) e o guarda: a escala do mês ou o efetivo do dia, com o que quem gera vê. Só gera quem confecciona (6.229): 403 para os outros. 201 com o documento; 404 quando a
   * escala ou a unidade não existe; 400 no dia sem nada aberto.
   */
  r.post('/visualizacao/documentos', async (c) => {
    const corpo = await lerCorpo(c, PedidoDeDocumento);
    if (!corpo.ok) return corpo.resposta;
    const p = corpo.dados;
    const usuarioId = c.get('usuarioId');
    const agora = dep.agora?.() ?? new Date();
    let guardado: { id: string; geradoEm: string };
    let documento: Pick<DocumentoNoHistorico, 'tipo' | 'titulo' | 'referencia' | 'previa'>;
    if (p.tipo === 'escala_do_mes') {
      const doMes = await resolverUnidadeDoMes(dep.banco, p.escalaId, p.unidadeId);
      if (doMes === 'nao-encontrada') return c.json({ erro: 'Escala não encontrada.' }, 404);
      if (doMes === 'fora') return c.json({ erro: MSG_ESCALA_FORA }, 400);
      if (!(await confecciona(usuarioId, doMes.unidadeId))) return c.json({ erro: SO_QUEM_CONFECCIONA }, 403);
      const d = await documentoDaEscala(dep.banco, usuarioId, p.escalaId, p.mes, doMes.unidadeId, agora);
      if (!d) return c.json({ erro: NAO_ABERTA }, 404);
      documento = { tipo: 'escala_do_mes', titulo: d.titulo, referencia: `${p.mes}-01`, previa: d.previa };
      guardado = await guardarDocumento(dep.banco, { documento: 'escala_publicada', unidadeId: d.unidadeId, escalaId: p.escalaId, referencia: documento.referencia, previa: d.previa, titulo: d.titulo, pdf: d.pdf, geradoPor: usuarioId, geradoEm: agora, previas: d.previas });
    } else {
      if (!(await unidadeExiste(p.unidadeId))) return c.json({ erro: UNIDADE_INEXISTENTE }, 404);
      if (!(await confecciona(usuarioId, p.unidadeId))) return c.json({ erro: SO_QUEM_CONFECCIONA }, 403);
      // 6.255: com `unidades`, o PDF junta o efetivo de cada uma (a unidade de cima ou as de baixo dela: quem confecciona na de cima confecciona nas de baixo)
      if (p.unidades) {
        const dentro = (await dep.banco.query<{ n: string }>('select count(*)::text as n from unidade u join unidade g on g.id = $2 where u.id = any($1::uuid[]) and u.caminho <@ g.caminho', [p.unidades, p.unidadeId])).rows[0]!.n;
        if (Number(dentro) !== new Set(p.unidades).size) return c.json({ erro: UNIDADE_FORA_DA_ARVORE }, 400);
      }
      const d = p.unidades ? await documentoDaArvore(dep.banco, usuarioId, p.unidadeId, p.unidades, p.dia, agora) : await documentoDoDia(dep.banco, usuarioId, p.unidadeId, p.dia, agora);
      if (d === 'vazio') return c.json({ erro: NADA_NO_DIA }, 400);
      documento = { tipo: 'efetivo_do_dia', titulo: d.titulo, referencia: p.dia, previa: d.previa };
      guardado = await guardarDocumento(dep.banco, { documento: 'efetivo_dia', unidadeId: p.unidadeId, escalaId: null, referencia: p.dia, previa: d.previa, titulo: d.titulo, pdf: d.pdf, geradoPor: usuarioId, geradoEm: agora, previas: d.previas });
    }
    const resposta: DocumentoNoHistorico = { id: guardado.id, ...documento, geradoEm: guardado.geradoEm, por: await quemGerou(dep.banco, usuarioId), desatualizado: false };
    return c.json(resposta, 201);
  });

  /**
   * Os PDFs gerados (6.229), do mais novo ao mais velho e sem limite, cada um com "desatualizado": `?escala=&mes=` (e `&unidade=`, a unidade do mês, como na leitura da escala) para a escala no mês,
   * de quem abre aquela escala (404 para quem não a abre); `?unidade=&dia=` para o efetivo do dia, de toda conta, com a prévia que cada PDF leva (RN-118).
   */
  r.get('/visualizacao/documentos', async (c) => {
    const { escala, mes, unidade, dia } = c.req.query();
    if (escala !== undefined) {
      if (!mes || !Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
      if (unidade !== undefined && !Id.safeParse(unidade).success) return c.json({ erro: 'Unidade inválida.' }, 400);
      const doMes = await resolverUnidadeDoMes(dep.banco, escala, unidade);
      if (doMes === 'nao-encontrada') return c.json({ erro: 'Escala não encontrada.' }, 404);
      if (doMes === 'fora') return c.json({ erro: MSG_ESCALA_FORA }, 400);
      if (!(await podeVerEscala(dep.banco, c.get('usuarioId'), escala, mes, doMes.unidadeId))) return c.json({ erro: NAO_ABERTA }, 404);
      return c.json(await documentosDaEscala(dep.banco, { escalaId: escala, unidadeId: doMes.unidadeId, mes }));
    }
    if (unidade === undefined || dia === undefined) return c.json({ erro: LISTA_SEM_ALVO }, 400);
    if (!Data.safeParse(dia).success) return c.json({ erro: DIA_INVALIDO }, 400);
    if (!(await unidadeExiste(unidade))) return c.json({ erro: UNIDADE_INEXISTENTE }, 404);
    return c.json(await documentosDoDia(dep.banco, { unidadeId: unidade, dia }));
  });

  /** A lista dos documentos gerados da unidade (6.161): os 20 mais novos que a conta pode ver. Só a busca da tela inicial a usa (6.102.8); a Visualização lista por escala e por dia. */
  r.get('/visualizacao/unidades/:u/documentos', async (c) => {
    const u = c.req.param('u');
    if (!(await unidadeExiste(u))) return c.json({ erro: UNIDADE_INEXISTENTE }, 404);
    return c.json(await historicoDaUnidade(dep.banco, c.get('usuarioId'), u));
  });

  /** O PDF de um documento gerado (6.161), como anexo: "escala-{nome}-{aaaa-mm}.pdf" ou "efetivo-{sigla}-{aaaa-mm-dd}.pdf"; 404 se não existe ou se a conta não abre aquela escala (6.229). */
  r.get('/visualizacao/documentos/:id/pdf', async (c) => {
    const id = c.req.param('id');
    const d = Id.safeParse(id).success ? await documentoParaAbrir(dep.banco, c.get('usuarioId'), id) : null;
    if (!d) return c.json({ erro: DOCUMENTO_INEXISTENTE }, 404);
    const nome =
      d.documento.tipo === 'escala_executada'
        ? `escala-executada-${paraArquivo((await dep.banco.query<{ nome: string }>('select nome from escala where id = $1', [d.escalaId])).rows[0]?.nome ?? 'escala')}-${d.documento.referencia.slice(0, 7)}.pdf`
        : d.documento.tipo === 'escala_do_mes'
        ? `escala-${paraArquivo((await dep.banco.query<{ nome: string }>('select nome from escala where id = $1', [d.escalaId])).rows[0]?.nome ?? 'escala')}-${d.documento.referencia.slice(0, 7)}.pdf`
        : `efetivo-${paraArquivo((await dep.banco.query<{ sigla: string }>('select sigla from unidade where id = $1', [d.unidadeId])).rows[0]?.sigla ?? 'unidade')}-${d.documento.referencia}.pdf`;
    return c.body(d.pdf, 200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${nome}"` });
  });

  /** As alterações no passado da escala no mês, da mais nova para a mais velha: de quem lê a escala da unidade (nível de acesso nela ou acima, ou a camada de visão da escala em montagem); o militar comum não lê. */
  r.get('/escalas/:id/mes/:mes/registro', async (c) => {
    const id = c.req.param('id');
    const doMes = await unidadeDoMes(c, dep.banco, id);
    if (doMes instanceof Response) return doMes;
    const unidadeId = doMes.unidadeId;
    const negado = await exigirLeituraDaEscala(c, unidadeId);
    if (negado) return negado;
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    return c.json(await lerRegistro(dep.banco, { escalaId: id, mes, tipo: 'escala_no_passado', unidadeId }));
  });

  /** Os serviços do militar da conta no mês (os das escalas que não são rascunho e os lançados sem escala), em ordem de dia e hora, com quem compõe a guarnição de cada um. */
  r.get('/eu/escala/:mes', async (c) => {
    const mes = c.req.param('mes');
    if (!Mes.safeParse(mes).success) return c.json({ erro: MES_INVALIDO }, 400);
    const militarId = await militarDaConta(dep.banco, c.get('usuarioId'));
    if (!militarId) return c.json({ erro: MSG_NAO_E_MILITAR }, 404);
    const minha: MinhaEscala = { mes, servicos: await comComposicao(dep.banco, militarId, await servicosDaMinhaEscala(dep.banco, militarId, mes)) };
    return c.json(minha);
  });

  /** Os próximos serviços do militar da conta (6.55): os que ainda não acabaram em Recife (o em andamento conta), nas mesmas escalas da Minha escala, em ordem de data e início, até `LIMITE_DE_PROXIMOS`, atravessando o mês. */
  r.get('/eu/proximos-servicos', async (c) => {
    const militarId = await militarDaConta(dep.banco, c.get('usuarioId'));
    if (!militarId) return c.json({ erro: MSG_NAO_E_MILITAR }, 404);
    const agora = agoraRecife(dep.agora?.());
    // o que já acabou só pode estar entre ontem (o turno que vira o dia) e hoje: o limite do SQL sobra para os dois dias, e o corte final é feito aqui
    const { rows } = await dep.banco.query<LinhaDoServico>(
      `${SERVICOS_DO_MILITAR}
        where a.militar_id = $1 and a.data >= $2::date and ${VISIVEL}
        order by a.data, t.inicio, s.nome
        limit 40`,
      [militarId, somarDias(agora.dia, -1)],
    );
    const proximos = rows.filter((x) => !jaAcabou(x, agora)).slice(0, LIMITE_DE_PROXIMOS);
    const resposta: ProximosServicos = { servicos: await comComposicao(dep.banco, militarId, proximos) };
    return c.json(resposta);
  });

  return r;
}

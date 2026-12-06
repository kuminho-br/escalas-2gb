// Militares: identificação, rastreio (alterar situação), CNH e afastamentos.
import { rotuloDaLotacao } from './rotulo-da-lotacao.ts';
import {
  AlteracaoDeSituacao,
  ConferidoDoVoluntariado,
  ConfirmarExclusao,
  NovoPosto,
  EdicaoAfastamento,
  EdicaoMilitar,
  MENSAGEM_FIM_ANTES_DO_INICIO,
  Mes,
  mesParaData,
  MSG_SEM_PECULIO,
  type Assunto,
  NovoAfastamento,
  NovoMilitar,
  PeriodoDoAfastamento,
  type Comportamento,
  type Equipe,
  type FichaMilitar,
  type LinhaMilitar,
  type ListaDoPeculio,
  type Posto,
  type UnidadeDeLotacao,
  type VoluntariadoDoMilitar,
} from 'contratos';
import { cnhHabilitadas, diasDoMes } from 'dominio';
import { Hono, type Context } from 'hono';
import { alcancesDe, CADASTRO, ehAdministrador, exigirAdministradorRaiz, exigirAlgumPapel, exigirPapel, exigirSessao, podeNoAssunto, temPapel, unidadeDoRegistro, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { postoCurto } from '../oficiais/participantes.ts';
import { faixasDoMes, unidadeDoMilitarNoMes, voluntariadoDoMilitar } from '../voluntariado/leitura.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { removerServicosDoAfastamento, servicosNoAfastamento } from './afastamento-e-escala.ts';
import { temVotoDeVerdade } from '../enquete/quem.ts';
import { apagarMilitar, oQueVaiJunto } from './apagar-militar.ts';
import { aplicarAlteracaoDeSituacao, conferirAlteracaoDeSituacao, corpoDaRecusa, RecusaDaAlteracao, unidadeAtualDoMilitar, unidadesDoAcesso } from './alterar-situacao.ts';
import { cancelarPeriodo, editarPeriodo, periodosQueQuemPedePodeMexer } from './mudanca-do-rastreio.ts';
import { mudarPeriodoAberto, periodoAberto } from './periodo-aberto.ts';
import { lerQuadros, quadroParaOPosto } from './quadros.ts';
import { categoriaMaisAlta, pendenciasDoMilitar, repetidasPorAntiguidade, situacaoNoMes } from './militares-regras.ts';

type Ctx = Context<AmbienteApi>;
const MSG_EMAIL_REPETIDO = 'Este e-mail já é de outro militar.';
const MSG_EMAIL_PESSOAL_INSTITUCIONAL = 'Este é um e-mail institucional: use outro, pessoal.';
const MSG_29_FEV = 'Informe o ano: 29/02 só existe em ano bissexto.';
/** Uma recusa de campo dentro da transação da ficha: vira 400 no campo, e a transação desfaz tudo. */
class RecusaDeCampo extends Error {
  constructor(mensagem: string, readonly campo: string) {
    super(mensagem);
  }
}
const MSG_EMAIL_COM_ACESSO = 'Desative o acesso antes de apagar o e-mail.';
const MSG_MATRICULA = { '23505': 'Já existe um militar com essa matrícula.', '23503': 'Posto, unidade ou equipe não encontrado.' };

const limitesDoMes = (mes: string) => {
  const d = diasDoMes(mes);
  return { primeiro: d[0]!, ultimo: d[d.length - 1]! };
};

type LinhaBanco = {
  id: string;
  matricula: string;
  posto: string;
  posto_grad_id: string;
  quadro_id: string | null;
  quadro_sigla: string | null;
  nome_guerra: string;
  nome_completo: string | null;
  sexo: 'M' | 'F' | null;
  nascimento_dia: number | null;
  nascimento_mes: number | null;
  nascimento_ano: number | null;
  cpf: string | null;
  rg_funcional: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  telefone: string | null;
  email: string | null;
  email_pessoal: string | null;
  comportamento: Comportamento | null;
  comportamento_boletim: string | null;
  antiguidade: number | null;
  motorista: boolean;
  cnh: string[];
  voluntario_pjes: boolean;
  funcao_militar_id: string | null;
  funcao_nome: string | null;
  abono_permanencia: boolean;
  /** a situação do período pode ser escalada (substitui o antigo `ativo` do militar) */
  ativo: boolean;
  situacao_id: string | null;
  situacao_nome: string | null;
  equipe: string | null;
  jornada: 'pronto' | 'adm' | null;
  /** o dia em que começa o período mostrado */
  periodo_desde: string | null;
};

async function afastamentosNoMes(c: Consulta, ids: string[], mes: string) {
  const { primeiro, ultimo } = limitesDoMes(mes);
  const { rows } = await c.query<{ militar_id: string; tipo: string; inicio: string; fim: string }>(
    `select a.militar_id, t.nome as tipo, to_char(a.inicio, 'YYYY-MM-DD') as inicio, to_char(a.fim, 'YYYY-MM-DD') as fim
       from afastamento a join tipo_afastamento t on t.id = a.tipo_afastamento_id
      where a.militar_id = any($1) and a.inicio <= $3 and a.fim >= $2`,
    [ids, primeiro, ultimo],
  );
  return rows;
}

/** A data em que a lotação mostrada começa, só quando ela ainda não chegou ('Lotação a partir de…'); a chave fica ausente quando a lotação já valia. */
function aPartirDe(m: { periodo_desde: string | null }, mes: string): { lotacaoAPartirDe?: string } {
  return m.periodo_desde && m.periodo_desde > diaDeReferencia(mes) ? { lotacaoAPartirDe: m.periodo_desde } : {};
}

function linhaDe(m: LinhaBanco, afast: { tipo: string; inicio: string; fim: string }[], mes: string, repetidaCom: string[] = []): LinhaMilitar {
  return {
    id: m.id,
    matricula: m.matricula,
    posto: m.posto,
    quadro: m.quadro_id && m.quadro_sigla ? { id: m.quadro_id, sigla: m.quadro_sigla } : null,
    nomeGuerra: m.nome_guerra,
    nomeCompleto: m.nome_completo,
    equipe: m.equipe,
    jornada: m.jornada,
    motorista: m.motorista ? categoriaMaisAlta(m.cnh) : null,
    voluntarioPjes: m.voluntario_pjes,
    ativo: m.ativo,
    situacao: situacaoNoMes(afast, mes),
    pendencias: pendenciasDoMilitar({ motorista: m.motorista, cnh: m.cnh, jornada: m.jornada, equipe: m.equipe, antiguidade: m.antiguidade, nomeCompleto: m.nome_completo, quadro: m.quadro_id, repetidaCom }),
    ...aPartirDe(m, mes),
  };
}

/**
 * O dia que decide a situação de um militar num mês: hoje, se o mês é o de hoje; o primeiro dia, se o mês é futuro; o último, se já passou.
 * Com o rastreio por dia, um militar pode ter dois períodos no mesmo mês: a lista e a ficha mostram o que vale neste dia.
 */
function diaDeReferencia(mes: string): string {
  const { primeiro, ultimo } = limitesDoMes(mes);
  const hoje = hojeRecife();
  return hoje < primeiro ? primeiro : hoje > ultimo ? ultimo : hoje;
}

/** `$2` e `$3` são os limites do mês e `$4`, o dia de referência; `quem` é a coluna do militar. O período do militar que vale no dia; sem ele, o mais novo que toca o mês. */
const PERIODO_DO_DIA = (quem: string) =>
  `(select x.id from rastreio x
     where x.militar_id = ${quem} and x.desde <= $3 and (x.ate is null or x.ate >= $2)
     order by (x.desde <= $4 and (x.ate is null or x.ate >= $4)) desc, x.desde desc limit 1)`;

/**
 * O período que põe o militar na lista da unidade `$1` (6.48): o que vale no dia de referência (`$4`), se for nela ou numa de baixo; sem ele, a
 * próxima chegada à unidade (ou a uma de baixo) depois desse dia, ainda no mês (até `$3`), que a lista mostra como "Lotação a partir de".
 * Quem saiu (subiu para uma unidade de cima, foi para outra ou ficou sem período) não entra: o período antigo que toca o mês não conta.
 */
const PERIODO_NA_UNIDADE = (quem: string) => {
  const naSubarvore = `from rastreio x join unidade ux on ux.id = x.unidade_id join unidade alvo2 on alvo2.id = $1 where x.militar_id = ${quem} and alvo2.caminho @> ux.caminho`;
  return `coalesce(
    (select x.id ${naSubarvore} and x.desde <= $4 and (x.ate is null or x.ate >= $4) limit 1),
    (select x.id ${naSubarvore} and x.desde > $4 and x.desde <= $3 order by x.desde limit 1))`;
};

const SELECT_MILITAR = `
  select m.id, m.matricula, p.sigla as posto, m.posto_grad_id, l.quadro_id, (select q.sigla from quadro q where q.id = l.quadro_id) as quadro_sigla, m.nome_guerra, m.nome_completo, m.sexo, m.nascimento_dia, m.nascimento_mes, m.nascimento_ano,
         m.cpf, m.rg_funcional, m.cep, m.logradouro, m.numero, m.complemento, m.bairro, m.cidade, m.uf,
         m.telefone, m.email, m.email_pessoal, m.comportamento, m.comportamento_boletim, m.antiguidade, m.motorista, m.cnh,
         m.voluntario_pjes, m.funcao_militar_id, (select f.nome from funcao_militar f where f.id = m.funcao_militar_id) as funcao_nome, m.abono_permanencia,
         coalesce(sm.escalavel, false) as ativo, l.situacao_id, sm.nome as situacao_nome, e.nome as equipe, l.jornada, to_char(l.desde, 'YYYY-MM-DD') as periodo_desde`;

/** Ficha completa; a lotação "atual" é a que cobre o mês. null se o militar não existe. */
async function carregarFicha(c: Consulta, id: string, mes: string, usuarioId: string): Promise<FichaMilitar | null> {
  const { primeiro, ultimo } = limitesDoMes(mes);
  const { rows } = await c.query<LinhaBanco>(
    `${SELECT_MILITAR}
       from militar m
       join posto_grad p on p.id = m.posto_grad_id
       left join rastreio l on l.militar_id = m.id and l.id = ${PERIODO_DO_DIA('m.id')}
       left join equipe e on e.id = l.equipe_id
       left join situacao_militar sm on sm.id = l.situacao_id
      where m.id = $1`,
    [id, primeiro, ultimo, diaDeReferencia(mes)],
  );
  const m = rows[0];
  if (!m) return null;
  const rastreio = await c.query<{
    id: string; unidade_id: string; sigla: string; equipe: string | null; jornada: 'pronto' | 'adm'; quadro: string | null; situacao: string; desde: string; ate: string | null;
    autor_nome: string | null; autor_posto: string | null; alterado_em: string | null;
  }>(
    `select l.id, l.unidade_id, un.sigla, e.nome as equipe, l.jornada, q.sigla as quadro, sm.nome as situacao, to_char(l.desde, 'YYYY-MM-DD') as desde, to_char(l.ate, 'YYYY-MM-DD') as ate,
            mm.nome_guerra as autor_nome, pp.sigla as autor_posto, to_char(la.em at time zone 'America/Recife', 'YYYY-MM-DD"T"HH24:MI:SS') as alterado_em
       from rastreio l join unidade un on un.id = l.unidade_id left join equipe e on e.id = l.equipe_id left join quadro q on q.id = l.quadro_id
       join situacao_militar sm on sm.id = l.situacao_id
       -- a última mudança deste período que não foi só fechá-lo (o fim do período é posto por quem abre o próximo, e o período antigo segue com quem o abriu):
       -- quem mexeu e quando (sem usuário, ou usuário sem militar, não há autor)
       left join lateral (
         select a.em, a.usuario_id from auditoria a
          where a.tabela = 'rastreio' and a.registro_id = l.id::text and not (a.acao = 'update' and (a.antes - 'ate') is not distinct from (a.depois - 'ate'))
          order by a.id desc limit 1
       ) la on true
       left join usuario uu on uu.id = la.usuario_id left join militar mm on mm.id = uu.militar_id left join posto_grad pp on pp.id = mm.posto_grad_id
      where l.militar_id = $1 order by l.desde desc`,
    [id],
  );
  // a lotação de cada período pelo rótulo da 6.92, lido de uma vez (a unidade de um período antigo pode ter sido extinta)
  const rotulos = await rotuloDaLotacao(c, rastreio.rows.map((l) => l.unidade_id), hojeRecife());
  const afastamentos = await c.query<{ id: string; tipo: string; tipo_afastamento_id: string; inicio: string; fim: string; motivo: string | null; boletim: string | null }>(
    `select a.id, t.nome as tipo, a.tipo_afastamento_id, to_char(a.inicio, 'YYYY-MM-DD') as inicio, to_char(a.fim, 'YYYY-MM-DD') as fim, a.motivo, a.boletim
       from afastamento a join tipo_afastamento t on t.id = a.tipo_afastamento_id
      where a.militar_id = $1 order by a.inicio`,
    [id],
  );
  // a CNH é do militar: aparece mesmo fora do quadro de motoristas (só não vale para a escala)
  const cnh = [...m.cnh].sort();
  // compara com os ativos que estão na mesma unidade no dia de referência (a mesma regra da lista, 6.48: quem já saiu não conta); sem lotação ou inativo, não compara
  const colegas = await c.query<{ id: string; nome_guerra: string; antiguidade: number | null }>(
    `select distinct m2.id, m2.nome_guerra, m2.antiguidade
       from rastreio l0
       join rastreio l2 on l2.unidade_id = l0.unidade_id and l2.id = ${PERIODO_DO_DIA('l2.militar_id')}
       join situacao_militar sm2 on sm2.id = l2.situacao_id and sm2.escalavel
       join militar m2 on m2.id = l2.militar_id
      where l0.militar_id = $1 and l0.id = ${PERIODO_DO_DIA('l0.militar_id')}
      order by m2.nome_guerra`,
    [id, primeiro, ultimo, diaDeReferencia(mes)],
  );
  const repetidaCom = repetidasPorAntiguidade(colegas.rows.map((x) => ({ id: x.id, nomeGuerra: x.nome_guerra, antiguidade: x.antiguidade }))).get(id) ?? [];
  // o que quem pede pode editar: o Pecúlio é de quem cuida dele (a competência Pecúlio); a escala, de quem tem papel nela ou acima
  const hoje = hojeRecife();
  const lotacaoAtual = await unidadeAtualDoMilitar(c, id, hoje);
  // o administrador age em todo militar, tenha ele lotação ou não (o militar recém-criado ainda não tem a primeira)
  const admin = await ehAdministrador(c, usuarioId, hoje);
  let escala = !lotacaoAtual && admin;
  if (lotacaoAtual) {
    for (const u of await unidadesDoAcesso(c, id)) {
      if (await temPapel(c, usuarioId, u, CADASTRO, hoje)) {
        escala = true;
        break;
      }
    }
    // a soma (6.93.1): quem cuida das Escalas do militar por uma competência também mexe nos dados da escala dele
    escala = escala || (await podeNoAssunto(c, usuarioId, 'escalas', { unidadeId: lotacaoAtual }, hoje));
  }
  const podeEditar = {
    peculio: lotacaoAtual ? await podeNoAssunto(c, usuarioId, 'peculio', { unidadeId: lotacaoAtual }, hoje) : admin,
    escala,
  };
  const mexe = await periodosQueQuemPedePodeMexer(c, usuarioId, rastreio.rows.map((l) => ({ id: l.id, unidadeId: l.unidade_id, desde: l.desde })), podeEditar.peculio, admin, hoje);
  // CPF, nascimento, endereço e abono de permanência: de quem cuida do Pecúlio e do administrador; para os outros as chaves nem saem
  const veDadosRestritos = podeEditar.peculio || admin;
  // a seção Voluntariado (6.115): o processo e o "Conferido", com quem e quando (o dia de Recife); sem a conta de quem conferiu (apagada), só o dia
  const vol = (await c.query<{ processo: string | null; conferido: boolean; em: string | null; posto: string | null; nome_guerra: string | null }>(
    `select m.voluntario_pjes_processo as processo, m.voluntario_pjes_conferido as conferido, to_char(m.voluntario_pjes_conferido_em at time zone 'America/Recife', 'YYYY-MM-DD') as em,
            p.sigla as posto, pm.nome_guerra
       from militar m left join usuario u on u.id = m.voluntario_pjes_conferido_por left join militar pm on pm.id = u.militar_id left join posto_grad p on p.id = pm.posto_grad_id
      where m.id = $1`,
    [id],
  )).rows[0]!;
  return {
    ...linhaDe(m, afastamentos.rows, mes, repetidaCom),
    voluntariado: { pjes: m.voluntario_pjes, processo: vol.processo, conferido: vol.conferido, conferidoPor: vol.conferido && vol.posto && vol.nome_guerra ? `${postoCurto(vol.posto)} ${vol.nome_guerra}` : null, conferidoEm: vol.conferido ? vol.em : null },
    antiguidadeRepetidaCom: repetidaCom,
    podeEditar,
    postoGradId: m.posto_grad_id,
    nomeCompleto: m.nome_completo,
    sexo: m.sexo,
    funcao: m.funcao_nome,
    funcaoMilitarId: m.funcao_militar_id,
    veDadosRestritos,
    ...(veDadosRestritos
      ? {
          abonoPermanencia: m.abono_permanencia,
          nascimento: m.nascimento_dia !== null && m.nascimento_mes !== null ? { dia: m.nascimento_dia, mes: m.nascimento_mes, ano: m.nascimento_ano } : null,
          cpf: m.cpf,
          rgFuncional: m.rg_funcional,
          endereco: { cep: m.cep, logradouro: m.logradouro, numero: m.numero, complemento: m.complemento, bairro: m.bairro, cidade: m.cidade, uf: m.uf },
        }
      : {}),
    situacaoDoMilitar: m.situacao_id && m.situacao_nome ? { id: m.situacao_id, nome: m.situacao_nome, escalavel: m.ativo } : null,
    telefone: m.telefone,
    email: m.email,
    emailPessoal: m.email_pessoal,
    comportamento: m.comportamento,
    comportamentoBoletim: m.comportamento_boletim,
    antiguidade: m.antiguidade,
    noQuadroDeMotoristas: m.motorista,
    cnh,
    cnhPorHierarquia: cnhHabilitadas(cnh).filter((x) => !cnh.includes(x)),
    rastreio: rastreio.rows.map((l) => ({
      id: l.id, unidadeId: l.unidade_id, lotacao: rotulos.get(l.unidade_id) ?? l.sigla, equipe: l.equipe, jornada: l.jornada, quadro: l.quadro, situacao: l.situacao, desde: l.desde, ate: l.ate,
      alteradoPor: l.autor_nome && l.autor_posto ? { patente: postoCurto(l.autor_posto), nomeGuerra: l.autor_nome } : null,
      alteradoEm: l.autor_nome && l.autor_posto ? l.alterado_em : null,
      podeMexer: mexe.has(l.id),
    })),
    afastamentos: afastamentos.rows.map((a) => ({ id: a.id, tipo: a.tipo, tipoAfastamentoId: a.tipo_afastamento_id, inicio: a.inicio, fim: a.fim, motivo: a.motivo, boletim: a.boletim })),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Confere o papel numa unidade do militar: as das lotações deste mês em diante (uma transferência
 * marcada para o mês que vem não tira o acesso de quem cuida dele agora). Sem nenhuma, vale a
 * lotação mais recente. 404 se o registro não existe.
 */
export async function exigirPapelNoRegistro(c: Ctx, tabela: 'militar' | 'afastamento', id: string, assuntos: Assunto[] = []): Promise<Response | null> {
  const banco = c.get('banco');
  const naoAchou = () => c.json({ erro: tabela === 'militar' ? 'Militar não encontrado.' : 'Afastamento não encontrado.' }, 404);
  if (!(await unidadeDoRegistro(banco, tabela, id))) {
    // um militar sem nenhuma lotação (o administrador criado na instalação, o cadastro que ainda não foi lotado): só o administrador o abre, para dar a primeira
    // (vale também para o afastamento dele: o administrador inclui, edita e apaga, e quem não é administrador não o acha)
    const semLotacao = UUID.test(id) && (await banco.query(tabela === 'militar' ? 'select 1 from militar where id = $1' : 'select 1 from afastamento where id = $1', [id])).rows.length > 0;
    return semLotacao && (await ehAdministrador(banco, c.get('usuarioId'), hojeRecife())) ? null : naoAchou();
  }
  const militarId = tabela === 'militar' ? id : (await banco.query<{ militar_id: string }>('select militar_id from afastamento where id = $1', [id])).rows[0]!.militar_id;
  const unidades = await unidadesDoAcesso(banco, militarId);
  let negado: Response | null = null;
  for (const u of unidades) {
    negado = await exigirPapel(c, u, CADASTRO);
    if (!negado) return null;
  }
  // a soma (6.93.1): quem cuida do militar por um assunto (a hierarquia dele ou uma competência) também passa, sem nível na lotação; cada campo ainda é conferido pelo assunto dele
  for (const assunto of assuntos) if (await podeNoAssunto(banco, c.get('usuarioId'), assunto, { militarId }, hojeRecife())) return null;
  return negado;
}

/** A porta de quem edita pelo Pecúlio e pela escala: o nível na lotação (a linha) ou o Pecúlio ou as Escalas do militar (a soma, 6.93.1). */
const NA_FICHA: Assunto[] = ['peculio', 'escalas'];
/** O nível em `u` (a linha) ou o assunto sobre a unidade: a porta das listas e do cadastro. 404 se a unidade não existe. */
async function exigirPapelOuAssunto(c: Ctx, unidadeId: string, assunto: Assunto): Promise<Response | null> {
  const negado = await exigirPapel(c, unidadeId, CADASTRO);
  if (negado && (await podeNoAssunto(c.get('banco'), c.get('usuarioId'), assunto, { unidadeId }, hojeRecife()))) return null;
  return negado;
}

/** Tipo de afastamento existente e ativo; senão, a resposta 400. */
async function conferirTipo(c: Ctx, tipoId: string): Promise<Response | null> {
  const t = (await c.get('banco').query<{ ativo: boolean }>('select ativo from tipo_afastamento where id = $1', [tipoId])).rows[0];
  if (!t) return c.json({ erro: 'Escolha um tipo de afastamento.', campos: { tipoAfastamentoId: 'Escolha um tipo de afastamento.' } }, 400);
  if (!t.ativo) return c.json({ erro: 'Este tipo de afastamento está desativado.', campos: { tipoAfastamentoId: 'Este tipo de afastamento está desativado.' } }, 400);
  return null;
}

/** 403 do bloco do Pecúlio: só quem cuida do Pecúlio da unidade (a competência Pecúlio) altera, com a frase fixa. */
async function exigirDonoDoPeculio(c: Ctx, unidadeId: string): Promise<Response | null> {
  if (await podeNoAssunto(c.get('banco'), c.get('usuarioId'), 'peculio', { unidadeId }, hojeRecife())) return null;
  return c.json({ erro: MSG_SEM_PECULIO }, 403);
}

/** Os campos da ficha que são do Pecúlio, de quem cuida dele. O resto do PATCH é da escala (a SB edita): as habilitações, motorista e CNH. O voluntário PJES é da SP (6.32). */
const CAMPOS_DO_PECULIO = ['postoGradId', 'nomeCompleto', 'nomeGuerra', 'antiguidade', 'sexo', 'nascimento', 'cpf', 'rgFuncional', 'endereco', 'telefone', 'email', 'emailPessoal', 'comportamento', 'comportamentoBoletim', 'funcaoMilitarId', 'abonoPermanencia', 'voluntarioPjes', 'voluntarioPjesProcesso'] as const;

const militarDoAfastamento = async (c: Consulta, afastamentoId: string): Promise<string> =>
  (await c.query<{ militar_id: string }>('select militar_id from afastamento where id = $1', [afastamentoId])).rows[0]!.militar_id;

/** Exige o dono do Pecúlio sobre o militar (pela lotação atual dele); 404 se o militar não existe. */
async function exigirDonoDoPeculioDoMilitar(c: Ctx, militarId: string): Promise<Response | null> {
  const ref = await unidadeAtualDoMilitar(c.get('banco'), militarId, hojeRecife());
  if (ref) return exigirDonoDoPeculio(c, ref);
  // sem lotação só o administrador age (ele dá a primeira); para os outros o militar nem aparece
  return (await ehAdministrador(c.get('banco'), c.get('usuarioId'), hojeRecife())) ? null : c.json({ erro: 'Este militar ainda não tem lotação.' }, 409);
}

/** Motorista e CNH: quem tem nível na lotação do militar (a linha) ou cuida das Escalas dele (a soma). */
async function podeMexerNaEscalaDoMilitar(c: Ctx, militarId: string): Promise<boolean> {
  const banco = c.get('banco');
  const hoje = hojeRecife();
  for (const u of await unidadesDoAcesso(banco, militarId)) if (await temPapel(banco, c.get('usuarioId'), u, CADASTRO, hoje)) return true;
  return podeNoAssunto(banco, c.get('usuarioId'), 'escalas', { militarId }, hoje);
}

const mesDaConsulta = (c: Ctx) => c.req.query('mes') ?? hojeRecife().slice(0, 7);

export function rotasMilitares(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/postos', '/postos/*', '/quadros', '/unidades-de-lotacao', '/unidades/:u/equipes', '/unidades/:u/militares', '/unidades/:u/peculio', '/militares/*', '/afastamentos/*']) r.use(caminho, sessao);

  r.get('/postos', async (c) => {
    const negado = await exigirAlgumPapel(c);
    if (negado) return negado;
    const { rows } = await dep.banco.query<Posto>('select id, sigla, nome, ordem from posto_grad order by ordem');
    return c.json(rows);
  });

  // os quadros são fixos e não têm nada sigiloso: qualquer pessoa com sessão lê
  // a sigla e o nome de um posto ou graduação: só o administrador. A ordem não muda (a antiguidade nas escalas vem dela, e não da sigla), e não há
  // rota para criar nem apagar posto. A auditoria vem do gatilho da tabela.
  r.patch('/postos/:id', async (c) => {
    const negado = await exigirAdministradorRaiz(c);
    if (negado) return negado;
    const corpo = await lerCorpo(c, NovoPosto);
    if (!corpo.ok) return corpo.resposta;
    const id = c.req.param('id');
    const { sigla, nome } = corpo.dados;
    const MSG = 'Já existe um posto com esta sigla.';
    const resultado = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      const antes = (await tx.query<Posto>('select id, sigla, nome, ordem from posto_grad where id::text = $1 for update', [id])).rows[0];
      if (!antes) return { status: 404 as const };
      if ((await tx.query('select 1 from posto_grad where lower(sigla) = lower($1) and id <> $2', [sigla, antes.id])).rows.length) return { status: 409 as const };
      const depois = (await tx.query<Posto>('update posto_grad set sigla = $2, nome = $3 where id = $1 returning id, sigla, nome, ordem', [antes.id, sigla, nome])).rows[0]!;
      return { status: 200 as const, posto: depois };
    });
    if (resultado.status === 404) return c.json({ erro: 'Posto não encontrado.' }, 404);
    if (resultado.status === 409) return c.json({ erro: MSG, campos: { sigla: MSG } }, 409);
    return c.json(resultado.posto);
  });

  r.get('/quadros', async (c) => c.json(await lerQuadros(dep.banco)));

  // as unidades em que a pessoa pode lotar um militar, de qualquer tipo: as que ela pode cadastrar (o administrador, todas). Cada uma com a unidade de
  // cima (`maeId`): o site mostra a árvore, e a sigla que se repete (a "1ª SB" de cada grupamento) fica no lugar dela, sem sufixo (6.45)
  r.get('/unidades-de-lotacao', async (c) => {
    const negado = await exigirAlgumPapel(c);
    if (negado) return negado;
    const hoje = hojeRecife();
    const { rows } = await dep.banco.query<UnidadeDeLotacao>(
      `select u.id, u.sigla, u.nome, u.mae_id as "maeId" from unidade u where (u.ate is null or u.ate >= $1::date) order by u.sigla, u.caminho`,
      [hoje],
    );
    // a soma (6.93.1): as unidades que a pessoa cuida no Pecúlio, pela hierarquia (as de baixo do nível dela) e pelas competências (a unidade fixa, com ou sem as de baixo)
    const alcances = await alcancesDe(dep.banco, c.get('usuarioId'), 'peculio', hoje);
    const cobertas = new Set(
      alcances.length
        ? (await dep.banco.query<{ id: string }>(
            `select u.id from unidade u where exists (
               select 1 from unnest($1::uuid[], $2::boolean[]) as a(id, abaixo) join unidade al on al.id = a.id
                where case when a.abaixo then al.caminho @> u.caminho else al.id = u.id end)`,
            [alcances.map((a) => a.unidadeId), alcances.map((a) => a.incluiAbaixo)],
          )).rows.map((x) => x.id)
        : [],
    );
    return c.json(rows.filter((u) => cobertas.has(u.id)));
  });

  r.get('/unidades/:u/militares', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapel(c, u, CADASTRO);
    if (negado) return negado;
    const mes = mesDaConsulta(c);
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const { primeiro, ultimo } = limitesDoMes(mes);
    const { rows } = await dep.banco.query<LinhaBanco>(
      `${SELECT_MILITAR}
         from rastreio l
         join unidade un on un.id = l.unidade_id
         join unidade alvo on alvo.id = $1
         join militar m on m.id = l.militar_id
         join posto_grad p on p.id = m.posto_grad_id
         left join equipe e on e.id = l.equipe_id
         left join situacao_militar sm on sm.id = l.situacao_id
        where alvo.caminho @> un.caminho and l.desde <= $3 and (l.ate is null or l.ate >= $2)
          and l.id = ${PERIODO_NA_UNIDADE('m.id')}
        order by p.ordem desc, m.antiguidade asc nulls last, m.nome_guerra`,
      [u, primeiro, ultimo, diaDeReferencia(mes)],
    );
    // os externos (6.33): militares de outra unidade trazidos para a escala daqui, vigentes no dia de referência; o resto da linha é a do período deles na lotação de origem
    const externos = (
      await dep.banco.query<LinhaBanco & { lotacao_sigla: string | null; lotacao_unidade: string | null }>(
        `${SELECT_MILITAR}, un.sigla as lotacao_sigla, un.id as lotacao_unidade
           from vinculo_externo ve
           join militar m on m.id = ve.militar_id
           join posto_grad p on p.id = m.posto_grad_id
           left join rastreio l on l.militar_id = m.id and l.id = ${PERIODO_DO_DIA('m.id')}
           left join unidade un on un.id = l.unidade_id
           left join equipe e on e.id = l.equipe_id
           left join situacao_militar sm on sm.id = l.situacao_id
          where ve.unidade_id = $1 and ve.desde <= $3 and (ve.ate is null or ve.ate >= $2)
          order by p.ordem desc, m.antiguidade asc nulls last, m.nome_guerra`,
        [u, primeiro, ultimo, diaDeReferencia(mes)],
      )
    ).rows.filter((x) => !rows.some((m) => m.id === x.id));
    const afast = await afastamentosNoMes(dep.banco, [...rows, ...externos].map((m) => m.id), mes);
    // 6.121 (item 105): a lotação do externo pelo rótulo, como na lista dos externos
    const rotulos = await rotuloDaLotacao(dep.banco, externos.map((m) => m.lotacao_unidade), hojeRecife());
    const nomeDaExterna = externos.length ? ((await dep.banco.query<{ nome: string }>("select nome from equipe where tipo = 'externa' limit 1")).rows[0]?.nome ?? null) : null;
    const repetidas = repetidasPorAntiguidade(rows.filter((m) => m.ativo).map((m) => ({ id: m.id, nomeGuerra: m.nome_guerra, antiguidade: m.antiguidade })));
    return c.json([
      ...rows.map((m) => linhaDe(m, afast.filter((a) => a.militar_id === m.id), mes, repetidas.get(m.id))),
      // o cadastro incompleto do externo é da unidade dele, e não daqui: sem pendências, com a equipe Externa do cadastro (6.64) e a unidade de origem
      ...externos.map((m) => ({ ...linhaDe(m, afast.filter((a) => a.militar_id === m.id), mes), equipe: nomeDaExterna, pendencias: [], externo: { lotacao: rotulos.get(m.lotacao_unidade ?? '') ?? m.lotacao_sigla ?? '' } })),
    ]);
  });

  // O módulo Pecúlio: os militares que estão em :u e nas unidades de baixo no dia de referência do mês (ou chegam depois dele, ainda no mês), com os dados de contato, e os aniversariantes do mês.
  // Quem tem papel de cadastro em :u lê; quem edita cada bloco é o dono dele (a ficha diz).
  r.get('/unidades/:u/peculio', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapelOuAssunto(c, u, 'peculio');
    if (negado) return negado;
    const mes = mesDaConsulta(c);
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const { primeiro, ultimo } = limitesDoMes(mes);
    // `?abaixo=nao`: só os lotados direto na unidade; qualquer outro valor (ou nenhum) traz também os das unidades de baixo (6.50)
    const soDiretos = c.req.query('abaixo') === 'nao';
    const { rows: todasAsLotacoes } = await dep.banco.query<LinhaBanco & { lotacao: string; lotacao_id: string }>(
      `${SELECT_MILITAR}, un.sigla as lotacao, un.id as lotacao_id
         from rastreio l
         join unidade un on un.id = l.unidade_id
         join unidade alvo on alvo.id = $1
         join militar m on m.id = l.militar_id
         join posto_grad p on p.id = m.posto_grad_id
         left join equipe e on e.id = l.equipe_id
         left join situacao_militar sm on sm.id = l.situacao_id
        where ${soDiretos ? 'un.id = alvo.id' : 'alvo.caminho @> un.caminho'} and l.desde <= $3 and (l.ate is null or l.ate >= $2)
          and l.id = ${PERIODO_NA_UNIDADE('m.id')}
        order by p.ordem desc, m.antiguidade asc nulls last, m.nome_guerra`,
      [u, primeiro, ultimo, diaDeReferencia(mes)],
    );
    // a lista é do Pecúlio (6.93.1): só entram os militares que a pessoa cuida (a hierarquia ou uma competência, com ou sem as de baixo); a unidade pedida pode ter mais gente do que o alcance dela
    const hoje = hojeRecife();
    const admin = await ehAdministrador(dep.banco, c.get('usuarioId'), hoje);
    const veDaUnidade = new Map<string, boolean>();
    for (const un of new Set(todasAsLotacoes.map((m) => m.lotacao_id))) veDaUnidade.set(un, admin || (await podeNoAssunto(dep.banco, c.get('usuarioId'), 'peculio', { unidadeId: un }, hoje)));
    const rows = todasAsLotacoes.filter((m) => veDaUnidade.get(m.lotacao_id) === true);
    // a lotação de cada linha pelo rótulo da 6.92, lido de uma vez para as unidades da lista (não por linha)
    const rotulos = await rotuloDaLotacao(dep.banco, rows.map((m) => m.lotacao_id), hoje);
    const rotuloDe = (m: { lotacao: string; lotacao_id: string }) => rotulos.get(m.lotacao_id) ?? m.lotacao;
    const repetidas = repetidasPorAntiguidade(rows.filter((m) => m.ativo).map((m) => ({ id: m.id, nomeGuerra: m.nome_guerra, antiguidade: m.antiguidade })));
    const numeroDoMes = Number(mes.slice(5, 7));
    const veNascimento = (m: { lotacao_id: string }) => veDaUnidade.get(m.lotacao_id) === true;
    const lista: ListaDoPeculio = {
      militares: rows.map((m) => ({
        militarId: m.id,
        matricula: m.matricula,
        posto: m.posto,
        nomeGuerra: m.nome_guerra,
        nomeCompleto: m.nome_completo,
        lotacao: rotuloDe(m),
        lotacaoId: m.lotacao_id,
        telefone: m.telefone,
        email: m.email,
        ...aPartirDe(m, mes),
        pendencias: pendenciasDoMilitar({
          motorista: m.motorista, cnh: m.cnh, jornada: m.jornada, equipe: m.equipe, antiguidade: m.antiguidade, nomeCompleto: m.nome_completo, quadro: m.quadro_id, repetidaCom: repetidas.get(m.id),
        }),
      })),
      // quem não tem o nascimento preenchido não entra, nem quem está numa situação que não pode ser escalada (reserva, adido…); no mesmo dia, a ordem é a da lista (posto, antiguidade, nome). Sem ver o nascimento de nenhum
      // militar da lista, a chave nem existe (a tela esconde a seção, em vez de dizer que ninguém faz aniversário)
      ...(rows.some(veNascimento)
        ? {
            aniversariantes: rows
              .flatMap((m) => (veNascimento(m) && m.ativo && m.nascimento_dia !== null && m.nascimento_mes === numeroDoMes ? [{ militarId: m.id, posto: m.posto, nomeGuerra: m.nome_guerra, dia: m.nascimento_dia, lotacao: rotuloDe(m) }] : []))
              .sort((a, b) => a.dia - b.dia),
          }
        : {}),
    };
    return c.json(lista);
  });

  r.post('/unidades/:u/militares', async (c) => {
    const u = c.req.param('u');
    const negado = await exigirPapelOuAssunto(c, u, 'peculio');
    if (negado) return negado;
    // cadastrar militar é do Pecúlio: quem cuida do Pecúlio da unidade em que ele entra
    const naoEDono = await exigirDonoDoPeculio(c, u);
    if (naoEDono) return naoEDono;
    const corpo = await lerCorpo(c, NovoMilitar);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    try {
      const quadro = await quadroParaOPosto(dep.banco, d.postoGradId, d.quadroId, null);
      if ('erro' in quadro) return c.json({ erro: quadro.erro, campos: { quadroId: quadro.erro } }, 400);
      const ficha = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        const id = (
          await tx.query<{ id: string }>(
            `insert into militar (matricula, posto_grad_id, nome_completo, nome_guerra, antiguidade, motorista, cnh, voluntario_pjes)
             values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
            [d.matricula, d.postoGradId, d.nomeCompleto, d.nomeGuerra, d.antiguidade, d.motorista, d.cnh, d.voluntarioPjes],
          )
        ).rows[0]!.id;
        await tx.query('insert into rastreio (militar_id, unidade_id, equipe_id, jornada, desde, quadro_id) values ($1, $2, $3, $4, $5, $6)', [
          id, u, d.lotacao.equipeId, d.lotacao.jornada, d.lotacao.desde, quadro.quadroId,
        ]);
        return carregarFicha(tx, id, d.lotacao.desde.slice(0, 7), c.get('usuarioId'));
      });
      return c.json(ficha, 201);
    } catch (e) {
      return respostaDoErroDoBanco(c, e, MSG_MATRICULA);
    }
  });

  r.get('/militares/:id', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id, NA_FICHA);
    if (negado) return negado;
    const mes = mesDaConsulta(c);
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    return c.json(await carregarFicha(dep.banco, id, mes, c.get('usuarioId')));
  });

  // apagar um militar, com tudo o que é dele: só o administrador, depois de ver o que vai junto e de digitar a matrícula (entrega 6.13)
  const MSG_SO_ADMIN = 'Só o administrador do sistema apaga um militar.';
  const militarDe = async (id: string) =>
    (await dep.banco.query<{ matricula: string }>('select matricula from militar where id::text = $1', [id])).rows[0];
  r.get('/militares/:id/exclusao', async (c) => {
    const negado = await exigirAdministradorRaiz(c, MSG_SO_ADMIN);
    if (negado) return negado;
    const id = c.req.param('id');
    if (!(await militarDe(id))) return c.json({ erro: 'Militar não encontrado.' }, 404);
    return c.json(await dep.banco.transacao((tx) => oQueVaiJunto(tx, id)));
  });

  r.delete('/militares/:id', async (c) => {
    const negado = await exigirAdministradorRaiz(c, MSG_SO_ADMIN);
    if (negado) return negado;
    const id = c.req.param('id');
    const corpo = await lerCorpo(c, ConfirmarExclusao);
    if (!corpo.ok) return corpo.resposta;
    const m = await militarDe(id);
    if (!m) return c.json({ erro: 'Militar não encontrado.' }, 404);
    if (corpo.dados.matricula.trim() !== m.matricula) return c.json({ erro: 'Digite a matrícula para confirmar.', campos: { matricula: 'Digite a matrícula para confirmar.' } }, 400);
    const meu = (await dep.banco.query<{ militar_id: string | null }>('select militar_id from usuario where id = $1', [c.get('usuarioId')])).rows[0]?.militar_id;
    if (meu === id) return c.json({ erro: 'Você não pode apagar o seu próprio cadastro.' }, 409);
    // 6.122: o voto da enquete não se apaga
    if (await temVotoDeVerdade(dep.banco, id)) return c.json({ erro: 'Este militar tem voto na enquete dos destaques e não pode ser apagado.' }, 409);
    try {
      await comUsuario(dep.banco, c.get('usuarioId'), (tx) => apagarMilitar(tx, id));
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
    return c.body(null, 204);
  });

  // 6.115: o "Conferido" do voluntariado PJES, o controle temporário de quem cuida do Pecúlio da unidade do militar (o poder ou a competência, também de cima). Marcar guarda quem e quando; marcar de novo
  // o que já está marcado não troca quem conferiu; desmarcar limpa os dois. A ficha volta atualizada, como no PATCH.
  r.put('/militares/:id/voluntariado/conferido', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id, NA_FICHA);
    if (negado) return negado;
    const naoEDono = await exigirDonoDoPeculioDoMilitar(c, id);
    if (naoEDono) return naoEDono;
    const mes = mesDaConsulta(c);
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const corpo = await lerCorpo(c, ConferidoDoVoluntariado);
    if (!corpo.ok) return corpo.resposta;
    const ficha = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
      await tx.query('select id from militar where id = $1 for update', [id]);
      await tx.query(
        `update militar set voluntario_pjes_conferido_por = case when not $2::boolean then null when voluntario_pjes_conferido then voluntario_pjes_conferido_por else $3::uuid end,
                voluntario_pjes_conferido_em = case when not $2::boolean then null when voluntario_pjes_conferido then voluntario_pjes_conferido_em else now() end,
                voluntario_pjes_conferido = $2::boolean
          where id = $1`,
        [id, corpo.dados.conferido, c.get('usuarioId')],
      );
      return carregarFicha(tx, id, mes, c.get('usuarioId'));
    });
    return c.json(ficha);
  });

  // 6.115: o voluntariado marcado do militar no mês, só para ler (o calendário da seção Voluntariado da ficha): as faixas do mês, as do mês anterior, os blocos da seção dele no mês e a folga.
  // A mesma porta da ficha. Sem seção no mês, só as faixas.
  r.get('/militares/:id/voluntariado', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id, NA_FICHA);
    if (negado) return negado;
    const mes = mesDaConsulta(c);
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const unidadeId = await unidadeDoMilitarNoMes(dep.banco, id, mes);
    const dados: VoluntariadoDoMilitar = unidadeId
      ? await voluntariadoDoMilitar(dep.banco, unidadeId, id, mes)
      : { militarId: id, mes, faixas: await faixasDoMes(dep.banco, id, mes), doMesAnterior: [], blocos: [], folgas: null };
    return c.json(dados);
  });

  r.patch('/militares/:id', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id, NA_FICHA);
    if (negado) return negado;
    // o mês da ficha devolvida vale antes de gravar: mês quebrado não pode deixar a gravação pela metade
    const mes = mesDaConsulta(c);
    if (!Mes.safeParse(mes).success) return c.json({ erro: 'Mês inválido: use o formato aaaa-mm.' }, 400);
    const corpo = await lerCorpo(c, EdicaoMilitar);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    // os campos do Pecúlio e os da escala são conferidos separadamente, antes de gravar: com um campo do Pecúlio sem permissão, nada é gravado
    if (CAMPOS_DO_PECULIO.some((k) => d[k] !== undefined)) {
      const naoEDono = await exigirDonoDoPeculioDoMilitar(c, id);
      if (naoEDono) return naoEDono;
    }
    // os dados da escala (motorista e CNH) são de quem cuida das Escalas do militar ou tem nível na lotação dele; só o Pecúlio não basta (6.93.1)
    if ((d.motorista !== undefined || d.cnh !== undefined) && !(await podeMexerNaEscalaDoMilitar(c, id))) return c.json({ erro: 'Você não tem nível de acesso sobre este militar.' }, 403);
    // a função é do catálogo: precisa existir e estar ativa (a que o militar já tem pode ser regravada, mesmo desativada)
    if (d.funcaoMilitarId) {
      const f = (await dep.banco.query<{ ativo: boolean; dele: boolean }>(
        'select f.ativo, exists (select 1 from militar m where m.id = $2 and m.funcao_militar_id = f.id) as dele from funcao_militar f where f.id = $1', [d.funcaoMilitarId, id])).rows[0];
      const msg = !f ? 'Escolha uma função da lista.' : !f.ativo && !f.dele ? 'Esta função está desativada.' : null;
      if (msg) return c.json({ erro: msg, campos: { funcaoMilitarId: msg } }, 400);
    }
    try {
      const ficha = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        // o estado atual é lido já dentro da transação, com a linha travada: duas edições ao mesmo tempo, em campos
        // diferentes, não se atropelam (a segunda parte do que a primeira gravou)
        const atual = (await tx.query<Pick<LinhaBanco, 'posto_grad_id' | 'nome_completo' | 'nome_guerra' | 'sexo' | 'nascimento_dia' | 'nascimento_mes' | 'nascimento_ano' | 'cpf' | 'rg_funcional' | 'cep' | 'logradouro' | 'numero' | 'complemento' | 'bairro' | 'cidade' | 'uf' | 'telefone' | 'email' | 'email_pessoal' | 'comportamento' | 'comportamento_boletim' | 'antiguidade' | 'motorista' | 'cnh' | 'voluntario_pjes' | 'funcao_militar_id' | 'abono_permanencia'> & { voluntario_pjes_processo: string | null }>(
          `select posto_grad_id, nome_completo, nome_guerra, sexo, nascimento_dia, nascimento_mes, nascimento_ano, cpf, rg_funcional, cep, logradouro, numero, complemento, bairro, cidade, uf,
                  telefone, email, email_pessoal, comportamento, comportamento_boletim, antiguidade, motorista, cnh, voluntario_pjes, funcao_militar_id, abono_permanencia, voluntario_pjes_processo from militar where id = $1 for update`,
          [id],
        )).rows[0]!;
        // `undefined` mantém o que está gravado; `null` limpa
        const novo = <T,>(valor: T | undefined, gravado: T): T => (valor === undefined ? gravado : valor);
        const nascimentoDia = d.nascimento === undefined ? atual.nascimento_dia : (d.nascimento?.dia ?? null);
        const nascimentoMes = d.nascimento === undefined ? atual.nascimento_mes : (d.nascimento?.mes ?? null);
        // 29/02 sem ano (e sem um ano bissexto já gravado) não tem como ser conferido: o pedido é recusado e o que está gravado, inclusive o ano, fica como está
        if (d.nascimento && d.nascimento.dia === 29 && d.nascimento.mes === 2 && d.nascimento.ano == null) {
          const gravado = d.nascimento.ano === undefined ? atual.nascimento_ano : null;
          if (gravado === null || !((gravado % 4 === 0 && gravado % 100 !== 0) || gravado % 400 === 0)) throw new RecusaDeCampo(MSG_29_FEV, 'nascimento');
        }
        // sem o ano no pedido, o ano gravado continua (se a data ainda existe nele: 29/02 só em ano bissexto); `ano: null` limpa
        const anoMantido = atual.nascimento_ano !== null && !(d.nascimento?.dia === 29 && d.nascimento.mes === 2 && !((atual.nascimento_ano % 4 === 0 && atual.nascimento_ano % 100 !== 0) || atual.nascimento_ano % 400 === 0)) ? atual.nascimento_ano : null;
        const nascimentoAno = d.nascimento === undefined ? atual.nascimento_ano : d.nascimento === null ? null : d.nascimento.ano === undefined ? anoMantido : d.nascimento.ano;
        // o e-mail pessoal não pode ser o institucional de ninguém (nem o do próprio militar), sem diferenciar a caixa
        const emailPessoal = novo(d.emailPessoal, atual.email_pessoal);
        if (d.emailPessoal && (await tx.query('select 1 from militar where lower(email) = lower($1)', [d.emailPessoal])).rows.length) throw new RecusaDeCampo(MSG_EMAIL_PESSOAL_INSTITUCIONAL, 'emailPessoal');
        const endereco = d.endereco ?? {};
        // desmarcar o quadro de motoristas não apaga a CNH: ela só deixa de valer para a escala
        const motorista = d.motorista ?? atual.motorista;
        const cnh = d.cnh ?? atual.cnh;
        const postoGradId = d.postoGradId ?? atual.posto_grad_id;
        // o número do processo (6.115) e o "Conferido": mudar a caixa ou o processo desmarca o "Conferido", limpando quem e quando; gravar o mesmo valor não mexe
        const processo = d.voluntarioPjesProcesso === undefined ? atual.voluntario_pjes_processo : d.voluntarioPjesProcesso;
        const mudouOVoluntariado = (d.voluntarioPjes !== undefined && d.voluntarioPjes !== atual.voluntario_pjes) || processo !== atual.voluntario_pjes_processo;
        await tx.query(
          `update militar set posto_grad_id = $2, nome_guerra = $3, antiguidade = $4, motorista = $5, cnh = $6, voluntario_pjes = $7,
                  nome_completo = $8, sexo = $9, nascimento_dia = $10, nascimento_mes = $11, nascimento_ano = $12, telefone = $13, email = $14, comportamento = $15, comportamento_boletim = $16,
                  cpf = $17, cep = $18, logradouro = $19, numero = $20, complemento = $21, bairro = $22, cidade = $23, uf = $24,
                  funcao_militar_id = $25, abono_permanencia = $26, email_pessoal = $27, rg_funcional = $28, voluntario_pjes_processo = $29,
                  voluntario_pjes_conferido = case when $30::boolean then false else voluntario_pjes_conferido end,
                  voluntario_pjes_conferido_por = case when $30::boolean then null else voluntario_pjes_conferido_por end,
                  voluntario_pjes_conferido_em = case when $30::boolean then null else voluntario_pjes_conferido_em end
            where id = $1`,
          [
            id,
            postoGradId,
            d.nomeGuerra ?? atual.nome_guerra,
            d.antiguidade === undefined ? atual.antiguidade : d.antiguidade,
            motorista,
            cnh,
            d.voluntarioPjes ?? atual.voluntario_pjes,
            d.nomeCompleto ?? atual.nome_completo,
            novo(d.sexo, atual.sexo),
            nascimentoDia,
            nascimentoMes,
            nascimentoAno,
            novo(d.telefone, atual.telefone),
            novo(d.email, atual.email),
            novo(d.comportamento, atual.comportamento),
            novo(d.comportamentoBoletim, atual.comportamento_boletim),
            novo(d.cpf, atual.cpf),
            novo(endereco.cep, atual.cep),
            novo(endereco.logradouro, atual.logradouro),
            novo(endereco.numero, atual.numero),
            novo(endereco.complemento, atual.complemento),
            novo(endereco.bairro, atual.bairro),
            novo(endereco.cidade, atual.cidade),
            novo(endereco.uf, atual.uf),
            novo(d.funcaoMilitarId, atual.funcao_militar_id),
            d.abonoPermanencia ?? atual.abono_permanencia,
            emailPessoal,
            novo(d.rgFuncional, atual.rg_funcional),
            processo,
            mudouOVoluntariado,
          ],
        );
        // o quadro vale por período e acompanha o posto: trocar o MAJ do QOA por CEL leva o período aberto ao QOC (um período novo, a partir de hoje)
        if (d.postoGradId !== undefined && d.postoGradId !== atual.posto_grad_id) {
          const aberto = await periodoAberto(tx, id);
          if (aberto) {
            const quadro = await quadroParaOPosto(tx, postoGradId, undefined, aberto.quadro_id);
            if (!('erro' in quadro)) await mudarPeriodoAberto(tx, id, hojeRecife(), { quadroId: quadro.quadroId });
          }
        }
        return carregarFicha(tx, id, mes, c.get('usuarioId'));
      });
      return c.json(ficha);
    } catch (e) {
      if (e instanceof RecusaDeCampo) return c.json({ erro: e.message, campos: { [e.campo]: e.message } }, 400);
      // o e-mail é único sem distinção de maiúsculas (índice militar_email_unico): o 409 vai no campo
      const doBanco = e as { code?: string; message?: string; constraint?: string } | null;
      // quem tem acesso ativo entra pelo e-mail da ficha (gatilho militar_email_para_usuario): apagá-lo pede desativar o acesso antes
      if (doBanco?.code === 'P0001' && /email_obrigatorio_com_acesso/.test(doBanco.message ?? '')) {
        return c.json({ erro: MSG_EMAIL_COM_ACESSO, campos: { email: MSG_EMAIL_COM_ACESSO } }, 409);
      }
      if (doBanco?.code === '23505' && /militar_cpf_unico/.test(`${doBanco.constraint ?? ''} ${doBanco.message ?? ''}`) && d.cpf) {
        const dono = (await dep.banco.query<{ nome_guerra: string }>('select nome_guerra from militar where cpf = $1 and id <> $2', [d.cpf, id])).rows[0];
        const msg = `Este CPF já é de ${dono?.nome_guerra ?? 'outro militar'}.`;
        return c.json({ erro: msg, campos: { cpf: msg } }, 409);
      }
      if (doBanco?.code === '23505' && /militar_rg_funcional_unico/.test(`${doBanco.constraint ?? ''} ${doBanco.message ?? ''}`) && d.rgFuncional) {
        const dono = (await dep.banco.query<{ nome_guerra: string }>('select nome_guerra from militar where rg_funcional = $1 and id <> $2', [d.rgFuncional, id])).rows[0];
        const msg = `Este RG funcional já é de ${dono?.nome_guerra ?? 'outro militar'}.`;
        return c.json({ erro: msg, campos: { rgFuncional: msg } }, 409);
      }
      if (doBanco?.code === '23505' && /militar_email_unico|usuario_email/.test(`${doBanco.constraint ?? ''} ${doBanco.message ?? ''}`)) {
        return c.json({ erro: MSG_EMAIL_REPETIDO, campos: { email: MSG_EMAIL_REPETIDO } }, 409);
      }
      return respostaDoErroDoBanco(c, e, MSG_MATRICULA);
    }
  });

  // "Alterar situação": lotação (a unidade), equipe e jornada a partir de um mês. No mês do período aberto, substitui o período; depois dele,
  // fecha o período aberto no fim do mês anterior e abre outro; antes dele, é 400. A regra está em alterar-situacao.ts (a mesma do lote, 6.52).
  r.post('/militares/:id/situacao', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id, NA_FICHA);
    if (negado) return negado;
    const corpo = await lerCorpo(c, AlteracaoDeSituacao);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const motivo = await conferirAlteracaoDeSituacao(dep.banco, c.get('usuarioId'), id, d, hojeRecife());
    if (motivo) return c.json(corpoDaRecusa(motivo), motivo.status);
    // a unidade do período aberto que a conferência viu: se outra gravação a trocar até a transação, a resposta é 409
    const unidadeAberta = (await dep.banco.query<{ unidade_id: string }>('select unidade_id from rastreio where militar_id = $1 and ate is null', [id])).rows[0]?.unidade_id ?? null;
    try {
      const resultado = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        const { criado } = await aplicarAlteracaoDeSituacao(tx, c.get('usuarioId'), id, d, unidadeAberta);
        return { ficha: await carregarFicha(tx, id, d.desde.slice(0, 7), c.get('usuarioId')), criado };
      });
      return c.json(resultado.ficha, resultado.criado ? 201 : 200);
    } catch (e) {
      if (e instanceof RecusaDaAlteracao) return c.json(corpoDaRecusa(e.motivo), e.motivo.status);
      return respostaDoErroDoBanco(c, e, MSG_MATRICULA);
    }
  });

  // Cancelar e editar um período do histórico de rastreio: a regra está em mudanca-do-rastreio.ts (a mudança que ainda não vale; na fase de testes, o administrador mexe em qualquer um)
  r.delete('/militares/:id/rastreio/:periodoId', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id, NA_FICHA);
    if (negado) return negado;
    try {
      return c.json(await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await cancelarPeriodo(tx, c.get('usuarioId'), id, c.req.param('periodoId'), hojeRecife());
        return carregarFicha(tx, id, hojeRecife().slice(0, 7), c.get('usuarioId'));
      }));
    } catch (e) {
      if (e instanceof RecusaDaAlteracao) return c.json(corpoDaRecusa(e.motivo), e.motivo.status);
      return respostaDoErroDoBanco(c, e, MSG_MATRICULA);
    }
  });

  r.put('/militares/:id/rastreio/:periodoId', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id, NA_FICHA);
    if (negado) return negado;
    const corpo = await lerCorpo(c, AlteracaoDeSituacao);
    if (!corpo.ok) return corpo.resposta;
    try {
      return c.json(await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await editarPeriodo(tx, c.get('usuarioId'), id, c.req.param('periodoId'), corpo.dados, hojeRecife());
        return carregarFicha(tx, id, hojeRecife().slice(0, 7), c.get('usuarioId'));
      }));
    } catch (e) {
      if (e instanceof RecusaDaAlteracao) return c.json(corpoDaRecusa(e.motivo), e.motivo.status);
      return respostaDoErroDoBanco(c, e, MSG_MATRICULA);
    }
  });

  /** 6.107: o que sairia se o afastamento fosse lançado no período, para a janela mostrar antes de gravar. A porta é a do lançar. */
  r.get('/militares/:id/afastamentos/servicos', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id, NA_FICHA);
    if (negado) return negado;
    const naoEDono = await exigirDonoDoPeculioDoMilitar(c, id);
    if (naoEDono) return naoEDono;
    const periodo = PeriodoDoAfastamento.safeParse({ inicio: c.req.query('inicio'), fim: c.req.query('fim') });
    if (!periodo.success) return c.json({ erro: 'Confira o período do afastamento.' }, 400);
    return c.json(await servicosNoAfastamento(dep.banco, id, periodo.data.inicio, periodo.data.fim));
  });

  r.post('/militares/:id/afastamentos', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'militar', id, NA_FICHA);
    if (negado) return negado;
    const naoEDono = await exigirDonoDoPeculioDoMilitar(c, id);
    if (naoEDono) return naoEDono;
    const corpo = await lerCorpo(c, NovoAfastamento);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const tipoRuim = await conferirTipo(c, d.tipoAfastamentoId);
    if (tipoRuim) return tipoRuim;
    try {
      // 6.107: o lançamento e a saída dos serviços do período são uma coisa só
      const novo = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        const criado = (await tx.query<{ id: string }>(
          'insert into afastamento (militar_id, tipo_afastamento_id, inicio, fim, motivo, boletim) values ($1, $2, $3, $4, $5, $6) returning id',
          [id, d.tipoAfastamentoId, d.inicio, d.fim, d.motivo ?? null, d.boletim ?? null],
        )).rows[0]!;
        return { ...criado, removidos: await removerServicosDoAfastamento(tx, id, d.inicio, d.fim, c.get('usuarioId'), d.tipoAfastamentoId) };
      });
      return c.json(novo, 201);
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  r.patch('/afastamentos/:id', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'afastamento', id, NA_FICHA);
    if (negado) return negado;
    const militarId = await militarDoAfastamento(dep.banco, id);
    const naoEDono = await exigirDonoDoPeculioDoMilitar(c, militarId);
    if (naoEDono) return naoEDono;
    const corpo = await lerCorpo(c, EdicaoAfastamento);
    if (!corpo.ok) return corpo.resposta;
    const atual = (await dep.banco.query<{ tipo: string; inicio: string; fim: string; motivo: string | null; boletim: string | null }>(
      "select tipo_afastamento_id as tipo, to_char(inicio, 'YYYY-MM-DD') as inicio, to_char(fim, 'YYYY-MM-DD') as fim, motivo, boletim from afastamento where id = $1",
      [id],
    )).rows[0]!;
    // `undefined` mantém o que está gravado; `null` limpa o motivo ou o boletim
    const novo = {
      tipo: corpo.dados.tipoAfastamentoId ?? atual.tipo,
      inicio: corpo.dados.inicio ?? atual.inicio,
      fim: corpo.dados.fim ?? atual.fim,
      motivo: corpo.dados.motivo === undefined ? atual.motivo : corpo.dados.motivo,
      boletim: corpo.dados.boletim === undefined ? atual.boletim : corpo.dados.boletim,
    };
    if (novo.fim < novo.inicio) return c.json({ erro: MENSAGEM_FIM_ANTES_DO_INICIO, campos: { fim: MENSAGEM_FIM_ANTES_DO_INICIO } }, 400);
    if (corpo.dados.tipoAfastamentoId) {
      const tipoRuim = await conferirTipo(c, novo.tipo);
      if (tipoRuim) return tipoRuim;
    }
    try {
      const removidos = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
        await tx.query('update afastamento set tipo_afastamento_id = $2, inicio = $3, fim = $4, motivo = $5, boletim = $6 where id = $1', [id, novo.tipo, novo.inicio, novo.fim, novo.motivo, novo.boletim]);
        // 6.107: só os dias que o período ganhou; encurtar não devolve
        return removerServicosDoAfastamento(tx, militarId, novo.inicio, novo.fim, c.get('usuarioId'), novo.tipo, { inicio: atual.inicio, fim: atual.fim });
      });
      return c.json({ id, tipoAfastamentoId: novo.tipo, inicio: novo.inicio, fim: novo.fim, motivo: novo.motivo, boletim: novo.boletim, removidos });
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  r.delete('/afastamentos/:id', async (c) => {
    const id = c.req.param('id');
    const negado = await exigirPapelNoRegistro(c, 'afastamento', id, NA_FICHA);
    if (negado) return negado;
    const naoEDono = await exigirDonoDoPeculioDoMilitar(c, await militarDoAfastamento(dep.banco, id));
    if (naoEDono) return naoEDono;
    await comUsuario(dep.banco, c.get('usuarioId'), (tx) => tx.query('delete from afastamento where id = $1', [id]));
    return c.body(null, 204);
  });

  return r;
}

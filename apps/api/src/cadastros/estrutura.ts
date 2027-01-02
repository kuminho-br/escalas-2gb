// A árvore de unidades (entrega 6.25): genérica e editável. Toda unidade se comporta igual, qualquer que seja o tipo (o tipo é só um nome).
// Quem edita: o administrador, tudo; o gestor cria unidades abaixo da sua e das de baixo, renomeia a sua e
// as de baixo, e move, extingue e exclui só as de baixo, nunca a própria. Mover muda na hora quem alcança a unidade, porque o acesso é conferido
// pelo caminho da unidade a cada pedido. Toda mudança passa por `comUsuario`: a auditoria registra quem fez.
import { exigirSemTrava } from '../travas/travas.ts';
import {
  AlteracaoDeUnidade, EnderecoDaUnidade, ExtinguirUnidade, NovaUnidade,
  type EfeitoDeMover, type EnderecoDaUnidadeNaTela, type HerancaDaUnidade, type LigadosAUnidade, type NoDaArvore, type PessoaNoEfeito, type RodapeDaUnidade,
} from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, GESTAO, papeisVigentes, temPapel, temPapelAcima, type AmbienteApi, type Papel } from '../acesso.ts';
import { ordemDaArvore } from '../arvore.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo } from '../erros.ts';
import { enderecoEmVigor, enderecoProprio, posicaoDaUnidade, unidadesNoMapa } from './endereco-da-unidade.ts';
import {
  alterarUnidade, conferirMovimento, criarUnidade, extinguirUnidade, gravarEnderecoDaUnidade, MSG_NAO_ENCONTRADA, MSG_RAIZ_NAO_EXCLUI, MSG_SEM_ACIMA, unidadePorId, type UnidadeBasica,
} from './estrutura-nucleo.ts';

const ORDEM = new Intl.Collator('pt-BR', { numeric: true });
const vigente = (p: string) => `pu.desde <= ${p}::date and (pu.ate is null or pu.ate >= ${p}::date)`;
const VIGENTE = vigente('$2');

const msgComHistorico = (itens: string[]) => `Esta unidade tem histórico (${itens.join(', ')}). Extinga em vez de excluir.`;


/** O que está ligado a cada unidade, em palavras: o texto no singular e no plural, por tabela do banco que aponta para `unidade`. */
export const ROTULOS: Record<string, [string, string]> = {
  rastreio: ['militar que já foi lotado', 'militares que já foram lotados'],
  modelo_guarnicao_ese: ['bloco do ESE de uma guarnição', 'blocos do ESE de guarnições'],
  ocorrencia: ['ocorrência', 'ocorrências'],
  ocorrencia_area_de_atendimento: ['município atendido', 'municípios atendidos'],
  despachante_habilitado: ['despachante habilitado', 'despachantes habilitados'],
  despacho_assumido: ['despacho assumido', 'despachos assumidos'],
  papel_usuario: ['nível de acesso', 'níveis de acesso'],
  parametro: ['parâmetro', 'parâmetros'],
  feriado: ['feriado', 'feriados'],
  funcao: ['função', 'funções'],
  servico: ['serviço', 'serviços'],
  modelo_guarnicao: ['guarnição', 'guarnições'],
  guarnicao: ['guarnição cadastrada na unidade', 'guarnições cadastradas na unidade'],
  escala: ['escala', 'escalas'],
  cota: ['cota', 'cotas'],
  equipe: ['equipe', 'equipes'],
  modulo_em_evidencia: ['módulo em evidência na tela inicial', 'módulos em evidência na tela inicial'],
  imagem_do_modulo: ['foto de módulo da tela inicial', 'fotos de módulos da tela inicial'],
  documento_gerado: ['documento gerado', 'documentos gerados'],
  modelo_impressao: ['modelo de impressão', 'modelos de impressão'],
  meta_dia: ['meta do dia', 'metas do dia'],
  meta_padrao_versao: ['versão da meta padrão', 'versões da meta padrão'],
  oficiais_mes: ['mês da escala dos oficiais', 'meses da escala dos oficiais'],
  oficiais_saldo: ['saldo da escala dos oficiais', 'saldos da escala dos oficiais'],
  vinculo_externo: ['vínculo externo', 'vínculos externos'],
  missao: ['missão', 'missões'],
  publicacao: ['publicação', 'publicações'],
  secao_editavel: ['configuração das seções que o militar edita', 'configurações das seções que o militar edita'],
  marca_de_blocos: ['marca de escala nos blocos do voluntariado', 'marcas de escala nos blocos do voluntariado'],
  escala_desligada: ['escala desligada na unidade', 'escalas desligadas na unidade'],
  equipe_desligada: ['equipe desligada na unidade', 'equipes desligadas na unidade'],
  servico_do_papel: ['serviço do rodízio, do Administrativo ou do Operacional', 'serviços do rodízio, do Administrativo e do Operacional'],
  acervo_pasta: ['pasta do Acervo', 'pastas do Acervo'],
  acervo_material: ['material do Acervo', 'materiais do Acervo'],
  acervo_espalhado: ['material do Acervo espalhado para as unidades', 'materiais do Acervo espalhados para as unidades'],
  acervo_nome_adaptado: ['pasta do Acervo com nome adaptado', 'pastas do Acervo com nome adaptado'],
  acervo_trava: ['trava de pasta do Acervo', 'travas de pastas do Acervo'],
  adaptacao_guardada: ['adaptação guardada de uma mudança de cima', 'adaptações guardadas de mudanças de cima'],
  aviso_de_mudanca: ['aviso de mudança vinda de cima', 'avisos de mudanças vindas de cima'],
  mudanca_de_cima: ['mudança feita pela unidade de cima', 'mudanças feitas pela unidade de cima'],
  ajuda_texto: ['texto de ajuda das telas', 'textos de ajuda das telas'],
  alocacao: ['serviço escalado', 'serviços escalados'],
  ancora_do_ciclo: ['marca do ciclo do Pronto', 'marcas do ciclo do Pronto'],
  arquivo: ['arquivo guardado', 'arquivos guardados'],
  aviso: ['aviso', 'avisos'],
  competencia: ['competência', 'competências'],
  dia_vermelho: ['dia vermelho', 'dias vermelhos'],
  enquete: ['enquete', 'enquetes'],
  escala_estado: ['estado de escala num mês', 'estados de escalas nos meses'],
  escala_remessa: ['remessa de escala', 'remessas de escalas'],
  ese_exportacao: ['exportação para o ESE', 'exportações para o ESE'],
  funcao_padrao: ['função padrão de militar na escala', 'funções padrão de militares na escala'],
  funcao_padrao_mes: ['mês com funções padrão salvas', 'meses com funções padrão salvas'],
  instrucao: ['instrução', 'instruções'],
  instrucao_aplicacao: ['registro do adjunto numa instrução', 'registros do adjunto em instruções'],
  link_da_unidade: ['link útil da unidade', 'links úteis da unidade'],
  nota_lembrete: ['lembrete de nota', 'lembretes de notas'],
  permuta: ['permuta', 'permutas'],
  quiz_baralho: ['baralho do Quiz', 'baralhos do Quiz'],
  quiz_sessao: ['sessão do Quiz', 'sessões do Quiz'],
  registro_de_alteracao: ['registro de alteração de escala', 'registros de alterações de escala'],
  remocao: ['militar tirado de um serviço', 'militares tirados de serviços'],
  trava: ['trava de assunto', 'travas de assuntos'],
};
const rotulo = (tabela: string, n: number) => {
  const [um, varios] = ROTULOS[tabela] ?? [`registro em ${tabela}`, `registros em ${tabela}`];
  return `${n} ${n === 1 ? um : varios}`;
};

// uma entrada por schema (o real e o espelho do Laboratório): a leitura do catálogo é do caminho da sessão, e cada schema tem as suas tabelas
const tabelasLigadas = new Map<string, Promise<{ tabela: string; coluna: string }[]>>();
/** Toda tabela que aponta para `unidade` (menos a própria árvore), lida do catálogo do banco: uma tabela nova entra na conta sem mudar o código. */
export async function tabelasQueApontamParaUnidade(c: Consulta) {
  const schema = (await c.query<{ s: string }>('select current_schema() as s')).rows[0]!.s;
  let lidas = tabelasLigadas.get(schema);
  if (!lidas) {
    lidas = c
      .query<{ tabela: string; coluna: string }>(
        `select c.conrelid::regclass::text as tabela, a.attname as coluna
           from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
          where c.contype = 'f' and c.confrelid = 'unidade'::regclass and c.conrelid <> 'unidade'::regclass
          order by 1`,
      )
      .then((r) => r.rows)
      .catch((e) => { tabelasLigadas.delete(schema); throw e; });
    tabelasLigadas.set(schema, lidas);
  }
  return lidas;
}

/**
 * O histórico de cada unidade (em palavras): tudo o que um dia foi ligado a ela, mesmo o que já passou. As filhas, ainda que extintas, contam. A exceção é a evidência da tela inicial vencida em `hoje`
 * (6.195): ela já saiu da tela sozinha e não prende a unidade.
 */
async function historicoDas(c: Consulta, ids: string[], hoje: string): Promise<Map<string, string[]>> {
  const itens = new Map<string, string[]>(ids.map((id) => [id, []]));
  const filhas = await c.query<{ mae_id: string; n: number }>('select mae_id, count(*)::int as n from unidade where mae_id = any($1::uuid[]) group by mae_id', [ids]);
  for (const f of filhas.rows) itens.get(f.mae_id)!.push(`${f.n} ${f.n === 1 ? 'unidade abaixo' : 'unidades abaixo'}`);
  for (const { tabela, coluna } of await tabelasQueApontamParaUnidade(c)) {
    const conta = tabela === 'rastreio' ? 'count(distinct militar_id)' : 'count(*)';
    const soVigente = tabela === 'modulo_em_evidencia';
    const { rows } = await c.query<{ unidade: string; n: number }>(
      `select ${coluna} as unidade, ${conta}::int as n from ${tabela} where ${coluna} = any($1::uuid[])${soVigente ? ' and ate >= $2::date' : ''} group by ${coluna}`,
      soVigente ? [ids, hoje] : [ids],
    );
    for (const r of rows) itens.get(r.unidade)!.push(rotulo(tabela, r.n));
  }
  return itens;
}

type Linha = {
  id: string; sigla: string; nome: string; mae_id: string | null; desde: string; ate: string | null;
  codigo: string; tipo_nome: string; ordem: number; ese_ome_id: string | null; ese_ponto_base_id: string | null; pode_editar: boolean; pode_reorganizar: boolean; abaixo: number; lotados: number; lotados_na_arvore: number;
};

/**
 * A árvore a partir de uma unidade: as unidades em vigor (a que já foi extinta não vem), as filhas na ordem das siglas, e em cada nó o que a
 * pessoa pode fazer e o que está ligado a ele.
 */
export async function arvoreDaUnidade(c: Consulta, raizId: string, usuarioId: string, hoje: string): Promise<NoDaArvore | null> {
  const gestao = `exists (select 1 from papel_usuario pu join unidade a on a.id = pu.unidade_id
                           where pu.usuario_id = $3 and ${VIGENTE} and pu.papel = any($4) and a.caminho @> u.caminho`;
  const { rows } = await c.query<Linha>(
    `select u.id, u.sigla, u.nome, u.mae_id, to_char(u.desde, 'YYYY-MM-DD') as desde, to_char(u.ate, 'YYYY-MM-DD') as ate,
            t.codigo, t.nome as tipo_nome, t.ordem, u.ese_ome_id, u.ese_ponto_base_id,
            ${gestao}) as pode_editar,
            ${gestao} and a.id <> u.id) and u.mae_id is not null as pode_reorganizar,
            (select count(*)::int from unidade d where d.caminho <@ u.caminho and d.id <> u.id and (d.ate is null or d.ate >= $2::date)) as abaixo,
            (select count(distinct r.militar_id)::int from rastreio r where r.unidade_id = u.id and r.desde <= $2::date and (r.ate is null or r.ate >= $2::date)) as lotados,
            (select count(distinct r.militar_id)::int from rastreio r join unidade d on d.id = r.unidade_id where d.caminho <@ u.caminho and r.desde <= $2::date and (r.ate is null or r.ate >= $2::date)) as lotados_na_arvore
       from unidade r join unidade u on u.caminho <@ r.caminho join tipo_unidade t on t.codigo = u.tipo
      where r.id = $1 and (u.id = r.id or u.ate is null or u.ate >= $2::date)`,
    [raizId, hoje, usuarioId, GESTAO],
  );
  const historico = await historicoDas(c, rows.map((l) => l.id), hoje);
  const no = (l: Linha): NoDaArvore => ({
    id: l.id, sigla: l.sigla, nome: l.nome, tipo: { codigo: l.codigo, nome: l.tipo_nome, ordem: l.ordem }, desde: l.desde, ate: l.ate,
    filhas: rows.filter((f) => f.mae_id === l.id).sort((a, b) => ORDEM.compare(a.sigla, b.sigla)).map(no),
    eseOmeId: l.ese_ome_id, esePontoBaseId: l.ese_ponto_base_id,
    podeEditar: l.pode_editar, podeReorganizar: l.pode_reorganizar,
    ligados: { unidades: l.abaixo, militaresHoje: l.lotados, militaresNaArvore: l.lotados_na_arvore, historico: historico.get(l.id) ?? [] } satisfies LigadosAUnidade,
  });
  const raiz = rows.find((l) => l.id === raizId);
  return raiz ? no(raiz) : null;
}

type Entrada = { usuario: string; nome: string; papel: Papel; sigla: string; nivel: number };
const PRECEDENCIA: Papel[] = ['administrador', 'gestor', 'escalante'];

/** Quem tem nível de acesso (vigente hoje) nas unidades da lista, uma entrada por pessoa (o nível mais alto, e o mais perto da raiz). */
async function pessoasCom(c: Consulta, hoje: string, filtro: string, params: unknown[], papeis: Papel[]): Promise<Map<string, Entrada>> {
  const { rows } = await c.query<{ usuario: string; nome: string; papel: Papel; sigla: string; nivel: number }>(
    `select pu.usuario_id::text as usuario, us.nome, pu.papel, a.sigla, nlevel(a.caminho) as nivel
       from papel_usuario pu join usuario us on us.id = pu.usuario_id join unidade a on a.id = pu.unidade_id
      where ${vigente('$1')} and pu.papel = any($2) and (${filtro})`,
    [hoje, papeis, ...params],
  );
  const porPessoa = new Map<string, Entrada>();
  for (const r of rows.sort((a, b) => PRECEDENCIA.indexOf(a.papel) - PRECEDENCIA.indexOf(b.papel) || a.nivel - b.nivel || ORDEM.compare(a.sigla, b.sigla))) {
    if (!porPessoa.has(r.usuario)) porPessoa.set(r.usuario, r);
  }
  return porPessoa;
}
const paraPessoa = (e: Entrada): PessoaNoEfeito => ({ nome: e.nome, papel: e.papel, unidadeSigla: e.sigla });
const aMais = (a: Map<string, Entrada>, b: Map<string, Entrada>) => [...a].filter(([k]) => !b.has(k)).map(([, e]) => e);
const porNome = (a: Entrada, b: Entrada) => ORDEM.compare(a.nome, b.nome);

async function herancaDe(c: Consulta, filtro: string, params: unknown[]): Promise<Map<string, HerancaDaUnidade & { nivel: number }>> {
  const { rows } = await c.query<{ id: string; sigla: string; nivel: number; parametros: number; feriados: number; funcoes: number; servicos: number; guarnicoes: number; escalas: number }>(
    `select a.id, a.sigla, nlevel(a.caminho) as nivel,
            (select count(*)::int from parametro x where x.unidade_id = a.id) as parametros,
            (select count(*)::int from feriado x where x.unidade_id = a.id) as feriados,
            (select count(*)::int from funcao x where x.unidade_id = a.id) as funcoes,
            (select count(*)::int from servico x where x.unidade_id = a.id) as servicos,
            (select count(*)::int from modelo_guarnicao x where x.unidade_id = a.id) as guarnicoes,
            (select count(*)::int from escala x where x.unidade_id = a.id) as escalas
       from unidade a where ${filtro}`,
    params,
  );
  return new Map(rows.map((r) => [r.id, { unidadeSigla: r.sigla, parametros: r.parametros, feriados: r.feriados, funcoes: r.funcoes, servicos: r.servicos, guarnicoes: r.guarnicoes, escalas: r.escalas, nivel: Number(r.nivel) }]));
}

/** O que muda quando a unidade troca de unidade de cima (o aviso da tela, antes de salvar). */
export async function efeitoDeMover(c: Consulta, un: UnidadeBasica, destino: UnidadeBasica, hoje: string): Promise<EfeitoDeMover> {
  // quem alcança: nível de acesso numa unidade acima dela (hoje) ou, depois, na nova unidade de cima ou acima dela
  const acimaDelaHoje = 'a.caminho @> (select caminho from unidade where id = $3) and a.id <> $3::uuid';
  const acimaDepois = 'a.caminho @> (select caminho from unidade where id = $3)';
  const alcancavamAntes = await pessoasCom(c, hoje, acimaDelaHoje, [un.id], CADASTRO);
  const alcancamDepois = await pessoasCom(c, hoje, acimaDepois, [destino.id], CADASTRO);
  const herdavaAntes = await herancaDe(c, 'a.caminho @> (select caminho from unidade where id = $1) and a.id <> $1::uuid', [un.id]);
  const herdaDepois = await herancaDe(c, 'a.caminho @> (select caminho from unidade where id = $1)', [destino.id]);
  const soEm = (a: Map<string, HerancaDaUnidade & { nivel: number }>, b: Map<string, unknown>) =>
    [...a].filter(([id, h]) => !b.has(id) && h.parametros + h.feriados + h.funcoes + (h.servicos ?? 0) + (h.guarnicoes ?? 0) + (h.escalas ?? 0) > 0).map(([, h]) => h).sort((x, y) => x.nivel - y.nivel)
      .map(({ unidadeSigla, parametros, feriados, funcoes, servicos, guarnicoes, escalas }): HerancaDaUnidade => ({ unidadeSigla, parametros, feriados, funcoes, servicos, guarnicoes, escalas }));

  const novas = await c.query<{ sigla: string }>(
    'select sigla from unidade where mae_id = $1 and id <> $2 and (ate is null or ate >= $3::date)', [destino.id, un.id, hoje]);
  return {
    passamAAlcancar: aMais(alcancamDepois, alcancavamAntes).sort(porNome).map(paraPessoa),
    deixamDeAlcancar: aMais(alcancavamAntes, alcancamDepois).sort(porNome).map(paraPessoa),
    deixaDeHerdar: soEm(herdavaAntes, herdaDepois),
    passaAHerdar: soEm(herdaDepois, herdavaAntes),
    irmasNovas: novas.rows.map((r) => r.sigla).sort(ORDEM.compare),
  };
}

/**
 * A unidade mais alta em que a pessoa tem nível de acesso (a raiz, para o administrador): de onde a árvore dela começa. Sem nível nenhum, null. Com nível em duas da mesma altura, vale a primeira
 * na ordem da árvore da tela (a de sigla menor, contando os números: a "2ª SB" antes da "10ª SB"), e não a de menor id (9.4.6).
 */
export async function raizDaPessoa(c: Consulta, usuarioId: string, hoje: string): Promise<string | null> {
  const { rows } = await c.query<{ id: string; altura: number; trilha: string[] }>(
    `select distinct a.id, nlevel(a.caminho) as altura, array(select x.sigla::text from unidade x where a.caminho <@ x.caminho order by nlevel(x.caminho)) as trilha
       from papel_usuario pu join unidade a on a.id = pu.unidade_id
      where pu.usuario_id = $1 and ${VIGENTE} and pu.papel = any($3)`,
    [usuarioId, hoje, CADASTRO],
  );
  const menor = Math.min(...rows.map((r) => Number(r.altura)));
  return rows.filter((r) => Number(r.altura) === menor).sort((x, y) => ordemDaArvore(x.trilha, y.trilha))[0]?.id ?? null;
}

export function rotasEstrutura(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/estrutura', '/unidades', '/unidades/:id', '/unidades/:id/extinguir', '/unidades/:id/efeito-de-mover', '/unidades/:id/endereco', '/unidades/:id/rodape']) r.use(caminho, sessao);

  // a árvore a partir de `raiz`; sem ela, a unidade mais alta em que a pessoa tem nível de acesso (a raiz, para o administrador)
  r.get('/estrutura', async (c) => {
    const banco = c.get('banco');
    const hoje = hojeRecife();
    let raiz = c.req.query('raiz');
    if (raiz) {
      const negado = await exigirPapel(c, raiz, CADASTRO);
      if (negado) return negado;
    } else {
      raiz = (await raizDaPessoa(banco, c.get('usuarioId'), hoje)) ?? undefined;
      if (!raiz) return c.json({ erro: 'Esta tela é dos auxiliares administrativos e gestores.' }, 403);
    }
    return c.json((await arvoreDaUnidade(banco, raiz, c.get('usuarioId'), hoje))!);
  });

  r.post('/unidades', async (c) => {
    const banco = c.get('banco');
    // a unidade de cima vem no corpo, então o nível exato só se confere depois dele; antes, quem não tem nível de gestão em lugar nenhum não fica sabendo do formato
    if (!(await papeisVigentes(banco, c.get('usuarioId'), hojeRecife())).some((p) => GESTAO.includes(p.papel))) return c.json({ erro: MSG_SEM_ACIMA }, 403);
    const corpo = await lerCorpo(c, NovaUnidade);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const hoje = hojeRecife();
    const criada = await comUsuario(banco, c.get('usuarioId'), (tx) => criarUnidade(tx, c.get('usuarioId'), hoje, d));
    if (!criada.ok) return c.json(criada.corpo, criada.status);
    return c.json((await arvoreDaUnidade(banco, criada.valor, c.get('usuarioId'), hoje))!, 201);
  });

  r.patch('/unidades/:id', async (c) => {
    const banco = c.get('banco');
    const hoje = hojeRecife();
    const un = await unidadePorId(banco, c.req.param('id'), hoje);
    if (!un) return c.json({ erro: MSG_NAO_ENCONTRADA }, 404);
    // quem não tem nível de gestão na unidade (nem acima dela) não passa, qualquer que seja o corpo: renomear e mover pedem isso, no mínimo
    if (!(await temPapel(banco, c.get('usuarioId'), un.id, GESTAO, hoje))) return c.json({ erro: MSG_SEM_ACIMA }, 403);
    if (un.extinta) return c.json({ erro: 'Esta unidade foi extinta.' }, 409);
    const corpo = await lerCorpo(c, AlteracaoDeUnidade);
    if (!corpo.ok) return corpo.resposta;
    const alterada = await comUsuario(banco, c.get('usuarioId'), (tx) => alterarUnidade(tx, c.get('usuarioId'), hoje, un, corpo.dados));
    if (!alterada.ok) return c.json(alterada.corpo, alterada.status);
    return c.json((await arvoreDaUnidade(banco, un.id, c.get('usuarioId'), hoje))!);
  });

  // as unidades no mapa (6.102.7): qualquer conta com sessão lê, como o rodapé. `unidade` é a unidade em que a pessoa trabalha agora (a do seletor), de onde sai o grupamento.
  // Fica antes de /unidades/:id/…, para o "no-mapa" não ser lido como um id
  r.get('/unidades/no-mapa', async (c) => {
    const banco = c.get('banco');
    const hoje = hojeRecife();
    const un = await unidadePorId(banco, c.req.query('unidade') ?? '', hoje);
    if (!un) return c.json({ erro: MSG_NAO_ENCONTRADA }, 404);
    return c.json(await unidadesNoMapa(banco, un.id, hoje));
  });

  // o endereço da unidade (6.87): quem escala lê; a gestão da unidade (ou de cima) grava e tira o próprio. Sem endereço próprio vale o da unidade de cima mais próxima que tenha cidade
  r.get('/unidades/:id/endereco', async (c) => {
    const banco = c.get('banco');
    const un = await unidadePorId(banco, c.req.param('id'), hojeRecife());
    if (!un) return c.json({ erro: MSG_NAO_ENCONTRADA }, 404);
    const negado = await exigirPapel(c, un.id, CADASTRO);
    if (negado) return negado;
    const { endereco, daUnidade } = await enderecoEmVigor(banco, un.id);
    const resposta: EnderecoDaUnidadeNaTela = { proprio: await enderecoProprio(banco, un.id), emVigor: endereco, daUnidade, posicao: await posicaoDaUnidade(banco, un.id) };
    return c.json(resposta);
  });

  // o rodapé da tela inicial (6.102.1): qualquer conta com sessão lê, mesmo sem nível de acesso. É o endereço do quartel, que já sai impresso nos documentos
  r.get('/unidades/:id/rodape', async (c) => {
    const banco = c.get('banco');
    const un = await unidadePorId(banco, c.req.param('id'), hojeRecife());
    if (!un) return c.json({ erro: MSG_NAO_ENCONTRADA }, 404);
    const { nome } = (await banco.query<{ nome: string }>('select nome from unidade where id = $1', [un.id])).rows[0]!;
    const { endereco, daUnidade } = await enderecoEmVigor(banco, un.id);
    const resposta: RodapeDaUnidade = { sigla: un.sigla, nome, endereco, daUnidade: daUnidade && daUnidade.id !== un.id ? daUnidade.sigla : null };
    return c.json(resposta);
  });

  const gravarEndereco = async (c: Context<AmbienteApi>, endereco: EnderecoDaUnidade | null) => {
    const banco = c.get('banco');
    const hoje = hojeRecife();
    const un = await unidadePorId(banco, c.req.param('id') ?? '', hoje);
    if (!un) return c.json({ erro: MSG_NAO_ENCONTRADA }, 404);
    const gravado = await comUsuario(banco, c.get('usuarioId'), (tx) => gravarEnderecoDaUnidade(tx, c.get('usuarioId'), hoje, un, endereco));
    if (!gravado.ok) return c.json(gravado.corpo, gravado.status);
    const { endereco: emVigor, daUnidade } = await enderecoEmVigor(banco, un.id);
    const resposta: EnderecoDaUnidadeNaTela = { proprio: await enderecoProprio(banco, un.id), emVigor, daUnidade, posicao: await posicaoDaUnidade(banco, un.id) };
    return c.json(resposta);
  };
  r.put('/unidades/:id/endereco', async (c) => {
    const un = await unidadePorId(c.get('banco'), c.req.param('id'), hojeRecife());
    if (!un) return c.json({ erro: MSG_NAO_ENCONTRADA }, 404);
    const negado = await exigirPapel(c, un.id, GESTAO);
    if (negado) return negado;
    const travado = await exigirSemTrava(c, un.id, 'endereco');
    if (travado) return travado;
    const corpo = await lerCorpo(c, EnderecoDaUnidade);
    if (!corpo.ok) return corpo.resposta;
    return gravarEndereco(c, corpo.dados);
  });
  /** Tirar o endereço próprio: a unidade volta a usar o da de cima. */
  r.delete('/unidades/:id/endereco', (c) => gravarEndereco(c, null));

  // o aviso antes de mover: o que muda para quem alcança a unidade, o que ela herda e quem passa a ser irmã dela
  r.get('/unidades/:id/efeito-de-mover', async (c) => {
    const hoje = hojeRecife();
    const un = await unidadePorId(c.get('banco'), c.req.param('id'), hoje);
    if (!un) return c.json({ erro: MSG_NAO_ENCONTRADA }, 404);
    const destino = await conferirMovimento(c.get('banco'), c.get('usuarioId'), un, c.req.query('maeId') ?? '', hoje);
    if (!destino.ok) return c.json(destino.corpo, destino.status);
    return c.json(await efeitoDeMover(c.get('banco'), un, destino.valor, hoje));
  });

  r.post('/unidades/:id/extinguir', async (c) => {
    const banco = c.get('banco');
    const hoje = hojeRecife();
    const un = await unidadePorId(banco, c.req.param('id'), hoje);
    if (!un) return c.json({ erro: MSG_NAO_ENCONTRADA }, 404);
    if (!(await temPapel(banco, c.get('usuarioId'), un.id, GESTAO, hoje))) return c.json({ erro: MSG_SEM_ACIMA }, 403);
    const corpo = await lerCorpo(c, ExtinguirUnidade);
    if (!corpo.ok) return corpo.resposta;
    const { ate } = corpo.dados;
    const extinta = await comUsuario(banco, c.get('usuarioId'), (tx) => extinguirUnidade(tx, c.get('usuarioId'), hoje, un, ate));
    if (!extinta.ok) return c.json(extinta.corpo, extinta.status);
    return c.json({ id: un.id, ate });
  });

  r.delete('/unidades/:id', async (c) => {
    const banco = c.get('banco');
    const hoje = hojeRecife();
    const un = await unidadePorId(banco, c.req.param('id'), hoje);
    if (!un) return c.json({ erro: MSG_NAO_ENCONTRADA }, 404);
    if (un.mae_id === null) return c.json({ erro: MSG_RAIZ_NAO_EXCLUI }, 400);
    if (!(await temPapelAcima(banco, c.get('usuarioId'), un.id, GESTAO, hoje))) return c.json({ erro: MSG_SEM_ACIMA }, 403);
    const historico = (await historicoDas(banco, [un.id], hoje)).get(un.id)!;
    if (historico.length) return c.json({ erro: msgComHistorico(historico), historico }, 409);
    await comUsuario(banco, c.get('usuarioId'), async (tx) => {
      // as evidências vencidas, que não contam no histórico, saem junto com a unidade (a chave estrangeira não as deixaria para trás)
      await tx.query('delete from modulo_em_evidencia where unidade_id = $1 and ate < $2::date', [un.id, hoje]);
      await tx.query('delete from unidade where id = $1', [un.id]);
    });
    return c.body(null, 204);
  });

  return r;
}

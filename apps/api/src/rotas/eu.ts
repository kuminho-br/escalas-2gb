import { hashPassword } from 'better-auth/crypto';
import { ASSUNTOS, NovaSenha, NovoAcesso, NovosFiltrosDoMural, PreferenciasDaConta, type AcessosDaPessoa, type AssuntoDaUnidade, type CartaContada, type FiltrosDoMural, type MinhaFicha, type ModulosDoEu, type Tema, type UnidadeDeTrabalho } from 'contratos';
import { cnhHabilitadas } from 'dominio';
import { Hono } from 'hono';
import { alcancesDe, conferirSessao, papeisVigentes, type Papel } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { rotuloDaLotacao } from '../cadastros/rotulo-da-lotacao.ts';
import { COM_CAMINHO, paraUnidade, porCaminho, type LinhaDaUnidade } from '../arvore.ts';
import { hojeRecife } from '../datas.ts';
import { filtrosDaConta } from '../mural/posicao.ts';
import { lerCorpo } from '../erros.ts';
import { unidadesComEscalaEmMontagem } from '../visao/visao.ts';
import { modulosDoEu } from '../modulos/situacao.ts';
import { lembreteDoVoluntariado } from '../voluntariado/leitura.ts';
import { MSG_CRIE_A_SENHA, MSG_SENHA_VENCIDA } from '../usuarios/mensagens.ts';
import { rotasLinksUteis } from './links-uteis.ts';

export interface Eu {
  usuario: { id: string; nome: string; email: string };
  militar: { matricula: string; postoGrad: string; nomeGuerra: string };
  /** Vazio = militar comum. */
  papeis: { papel: Papel; unidadeId: string; unidadeSigla: string }[];
  /** As unidades em que a pessoa pode trabalhar: as dos papéis vigentes e as de baixo (o administrador, todas), na ordem da árvore. O militar comum: só a lotação. */
  unidades: UnidadeDeTrabalho[];
  /**
   * As unidades cuja "Escala em montagem" a pessoa vê pelas camadas de visão e em que ela não trabalha: as que os níveis de acesso dela já cobrem ficam de fora (o militar comum, sem nível, tem a lotação nas duas listas): as telas de escala abrem nelas só
   * para leitura. Na ordem da árvore; vazia para quem já trabalha em tudo o que vê (o gestor, o administrador).
   */
  unidadesSoConsulta: UnidadeDeTrabalho[];
  /** A unidade do período do rastreio de hoje; null sem lotação. */
  lotacao: UnidadeDeTrabalho | null;
  /** Entrou com a senha provisória: só a tela de criar a senha abre até a troca. */
  trocarSenha: boolean;
  /** Tem nível de acesso vigente, mas só em unidades que foram extintas: a tela "Sem lotação" explica. */
  nivelSoEmUnidadeExtinta: boolean;
  /** O mês (aaaa-mm) do lembrete do voluntariado (6.186); null sem lembrete. */
  lembreteVoluntariado: string | null;
  /** Os alcances da pessoa por assunto (6.93.1): a hierarquia e as competências, somadas. O site decide os módulos e a lista do Pecúlio por eles. */
  assuntos: AssuntoDaUnidade[];
  /** "Som e vibração" (6.102.9): a escolha da conta, que vale em todo aparelho. Desligada até a pessoa ligar. */
  somEVibracao: boolean;
  /** O tema da conta (6.208), que vale em todo aparelho. "padrao" até a pessoa escolher outro. */
  tema: Tema;
  /** As caixas marcadas no mural da tela inicial (6.228), cada painel à parte; o padrão é acima e minha. */
  filtrosDoMural: FiltrosDoMural;
  /** Os módulos em desenvolvimento e, entre eles, os que a pessoa vê (6.244.1; o administrador, todos). Vazio no espelho do Laboratório: lá não há situação de módulo. */
  modulos: ModulosDoEu;
}

/**
 * Os alcances da pessoa em cada assunto (6.93.1), a soma da hierarquia (cada unidade em que tem nível, com as de baixo) e das competências que ela recebe (a unidade fixa e a marca das de baixo).
 * O administrador tem os três assuntos pela hierarquia da raiz.
 */
export async function assuntosDaPessoa(c: Consulta, usuarioId: string, hoje: string): Promise<AssuntoDaUnidade[]> {
  const caminhoDe = async (id: string) => (await c.query<{ siglas: string[] }>('select array(select a.sigla from unidade a where a.caminho @> u.caminho order by nlevel(a.caminho)) as siglas from unidade u where u.id = $1', [id])).rows[0]!.siglas;
  const assuntos: AssuntoDaUnidade[] = [];
  for (const assunto of ASSUNTOS) {
    for (const a of await alcancesDe(c, usuarioId, assunto, hoje)) assuntos.push({ assunto, unidadeId: a.unidadeId, incluiAbaixo: a.incluiAbaixo, origem: a.origem, alcanceCaminho: await caminhoDe(a.unidadeId) });
  }
  return assuntos;
}

/** As unidades dos papéis vigentes e as de baixo (as extintas não entram). */
async function unidadesDosPapeis(c: Consulta, usuarioId: string, hoje: string): Promise<UnidadeDeTrabalho[]> {
  const { rows } = await c.query<LinhaDaUnidade>(
    `${COM_CAMINHO}
      where (u.ate is null or u.ate >= $2::date)
        and exists (select 1 from papel_usuario pu join unidade p on p.id = pu.unidade_id
                     where pu.usuario_id = $1 and pu.desde <= $2 and (pu.ate is null or pu.ate >= $2) and p.caminho @> u.caminho)`,
    [usuarioId, hoje],
  );
  return rows.map(paraUnidade).sort(porCaminho);
}

/** A unidade do período do rastreio que cobre hoje. */
async function lotacaoDeHoje(c: Consulta, usuarioId: string, hoje: string): Promise<UnidadeDeTrabalho | null> {
  const { rows } = await c.query<LinhaDaUnidade>(
    `${COM_CAMINHO}
      where u.id = (select r.unidade_id from rastreio r join usuario x on x.militar_id = r.militar_id
                     where x.id = $1 and r.desde <= $2 and (r.ate is null or r.ate >= $2) limit 1)`,
    [usuarioId, hoje],
  );
  return rows[0] ? paraUnidade(rows[0]) : null;
}

type LinhaDaFicha = {
  posto: string; nome_guerra: string; nome_completo: string | null; matricula: string; telefone: string | null; email: string | null; email_pessoal: string | null; sexo: 'M' | 'F' | null;
  nascimento_dia: number | null; nascimento_mes: number | null; nascimento_ano: number | null; cpf: string | null; rg_funcional: string | null;
  cep: string | null; logradouro: string | null; numero: string | null; complemento: string | null; bairro: string | null; cidade: string | null; uf: string | null;
  quadro: string | null; situacao_nome: string | null; comportamento: string | null; comportamento_boletim: string | null;
  motorista: boolean; cnh: string[]; voluntario_pjes: boolean; voluntario_pjes_processo: string | null; voluntario_pjes_saiu_em: string | null; funcao: string | null; abono_permanencia: boolean;
  lotacao: string | null; unidade_id: string | null; equipe: string | null; jornada: 'pronto' | 'adm' | null;
};

/** A ficha do próprio militar (o da sessão), só com o que ele pode ver; a situação é a do período do rastreio que cobre hoje. */
async function minhaFicha(c: Consulta, usuarioId: string, hoje: string): Promise<MinhaFicha | null> {
  const { rows } = await c.query<LinhaDaFicha>(
    `select p.sigla as posto, m.nome_guerra, m.nome_completo, m.matricula, m.telefone, m.email, m.email_pessoal, m.sexo, m.nascimento_dia, m.nascimento_mes, m.nascimento_ano, m.cpf, m.rg_funcional,
            m.cep, m.logradouro, m.numero, m.complemento, m.bairro, m.cidade, m.uf, q.sigla as quadro, sm.nome as situacao_nome,
            m.comportamento, m.comportamento_boletim, m.motorista, m.cnh, m.voluntario_pjes, m.voluntario_pjes_processo, to_char(m.voluntario_pjes_saiu_em, 'YYYY-MM-DD') as voluntario_pjes_saiu_em,
            (select f.nome from funcao_militar f where f.id = m.funcao_militar_id) as funcao, m.abono_permanencia,
            un.sigla as lotacao, un.id as unidade_id, e.nome as equipe, r.jornada
       from usuario u join militar m on m.id = u.militar_id join posto_grad p on p.id = m.posto_grad_id
       left join rastreio r on r.militar_id = m.id and r.desde <= $2 and (r.ate is null or r.ate >= $2)
       left join unidade un on un.id = r.unidade_id
       left join equipe e on e.id = r.equipe_id
       left join quadro q on q.id = r.quadro_id
       left join situacao_militar sm on sm.id = r.situacao_id
      where u.id = $1 and u.ativo limit 1`,
    [usuarioId, hoje],
  );
  const m = rows[0];
  if (!m) return null;
  const cnh = [...m.cnh].sort();
  // a lotação sai pelo rótulo único (as marcas do tipo), o mesmo da consulta e da busca
  const lotacao = m.unidade_id ? (await rotuloDaLotacao(c, [m.unidade_id], hoje)).get(m.unidade_id) ?? m.lotacao : m.lotacao;
  return {
    postoGrad: m.posto,
    nomeGuerra: m.nome_guerra,
    nomeCompleto: m.nome_completo,
    matricula: m.matricula,
    telefone: m.telefone,
    email: m.email,
    emailPessoal: m.email_pessoal,
    sexo: m.sexo,
    nascimento: m.nascimento_dia !== null && m.nascimento_mes !== null ? { dia: m.nascimento_dia, mes: m.nascimento_mes, ...(m.nascimento_ano !== null ? { ano: m.nascimento_ano } : {}) } : null,
    cpf: m.cpf,
    rgFuncional: m.rg_funcional,
    endereco: { cep: m.cep, logradouro: m.logradouro, numero: m.numero, complemento: m.complemento, bairro: m.bairro, cidade: m.cidade, uf: m.uf },
    comportamento: m.comportamento,
    comportamentoBoletim: m.comportamento_boletim,
    situacao: lotacao && m.jornada ? { lotacao, equipe: m.equipe, jornada: m.jornada, quadro: m.quadro, situacaoDoMilitar: m.situacao_nome ?? 'Ativa' } : null,
    motorista: m.motorista,
    cnh,
    cnhPorHierarquia: cnhHabilitadas(cnh).filter((x) => !cnh.includes(x)),
    voluntarioPjes: m.voluntario_pjes,
    // 6.295: quem saiu mantém o processo de entrada, e a ficha o mostra apagado com o dia da saída
    voluntarioPjesProcesso: m.voluntario_pjes_processo,
    voluntarioPjesSaiuEm: m.voluntario_pjes ? null : m.voluntario_pjes_saiu_em,
    funcao: m.funcao,
    abonoPermanencia: m.abono_permanencia,
  };
}

/** GET /api/eu: quem está logado, o militar, os papéis vigentes hoje (fuso de Recife) e a unidade. POST /api/eu/senha: a troca da senha provisória. */
export function rotasEu(banco: Banco, auth: Auth, opcoes: { noReal: boolean } = { noReal: true }): Hono {
  const r = new Hono();
  r.get('/', async (c) => {
    const sessao = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!sessao) return c.json({ erro: 'Não autenticado' }, 401);
    const { rows } = await banco.query<{ id: string; militar_id: string; nome: string; email: string; matricula: string; posto: string; nome_guerra: string; trocar_senha: boolean; som_e_vibracao: boolean; tema: Tema }>(
      `select u.id, u.militar_id, u.nome, u.email, m.matricula, p.sigla as posto, m.nome_guerra, u.senha_provisoria_ate is not null as trocar_senha, u.som_e_vibracao, u.tema
         from usuario u join militar m on m.id = u.militar_id join posto_grad p on p.id = m.posto_grad_id
        where u.id = $1 and u.ativo`,
      [sessao.user.id],
    );
    const u = rows[0];
    if (!u) return c.json({ erro: 'Não autenticado' }, 401);
    const hoje = hojeRecife();
    const papeis = await papeisVigentes(banco, u.id, hoje);
    const lotacao = await lotacaoDeHoje(banco, u.id, hoje);
    const dosPapeis = papeis.length ? await unidadesDosPapeis(banco, u.id, hoje) : [];
    // só para consulta: o que a pessoa vê pelas camadas e não está entre as unidades dos níveis de acesso dela (onde trabalha)
    const trabalha = new Set(dosPapeis.map((x) => x.id));
    const soConsulta = (await unidadesComEscalaEmMontagem(banco, u.id, hoje)).filter((x) => !trabalha.has(x.id)).map(paraUnidade).sort(porCaminho);
    const eu: Eu = {
      usuario: { id: u.id, nome: u.nome, email: u.email },
      militar: { matricula: u.matricula, postoGrad: u.posto, nomeGuerra: u.nome_guerra },
      papeis: papeis.map((p) => ({ papel: p.papel, unidadeId: p.unidade_id, unidadeSigla: p.sigla })),
      unidades: papeis.length ? dosPapeis : lotacao ? [lotacao] : [],
      unidadesSoConsulta: soConsulta,
      lotacao,
      trocarSenha: u.trocar_senha,
      nivelSoEmUnidadeExtinta: papeis.length > 0 && dosPapeis.length === 0,
      lembreteVoluntariado: await lembreteDoVoluntariado(banco, u.militar_id, hoje),
      assuntos: await assuntosDaPessoa(banco, u.id, hoje),
      somEVibracao: u.som_e_vibracao,
      tema: u.tema,
      filtrosDoMural: await filtrosDaConta(banco, u.id),
      modulos: opcoes.noReal ? await modulosDoEu(banco, u.id, papeis.some((p) => p.papel === 'administrador')) : { emDesenvolvimento: [], liberado: [] },
    };
    return c.json(eu);
  });

  // as preferências da própria conta: "Som e vibração" (6.102.9) e o tema (6.208), que valem em todo aparelho. A gravação é auditada como as outras da conta (`comUsuario`)
  r.put('/preferencias', async (c) => {
    const sessao = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!sessao) return c.json({ erro: 'Não autenticado' }, 401);
    const corpo = await lerCorpo(c, PreferenciasDaConta);
    if (!corpo.ok) return corpo.resposta;
    const gravou = await comUsuario(banco, sessao.user.id, async (tx) => (await tx.query(
      'update usuario set som_e_vibracao = coalesce($2, som_e_vibracao), tema = coalesce($3, tema), atualizado_em = now() where id = $1 and ativo returning 1 as ok',
      [sessao.user.id, corpo.dados.somEVibracao ?? null, corpo.dados.tema ?? null],
    )).rows.length > 0);
    return gravou ? c.body(null, 204) : c.json({ erro: 'Não autenticado' }, 401);
  });

  // as caixas do mural (6.228): a escolha de cada painel, na conta; o painel que não vier fica como está
  r.put('/filtros-do-mural', async (c) => {
    const sessao = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!sessao) return c.json({ erro: 'Não autenticado' }, 401);
    const corpo = await lerCorpo(c, NovosFiltrosDoMural);
    if (!corpo.ok) return corpo.resposta;
    const novo = { ...(await filtrosDaConta(banco, sessao.user.id)), ...(corpo.dados.avisos ? { avisos: corpo.dados.avisos } : {}), ...(corpo.dados.publicacoes ? { publicacoes: corpo.dados.publicacoes } : {}) };
    const gravou = await comUsuario(banco, sessao.user.id, async (tx) => (await tx.query('update usuario set filtros_do_mural = $2::jsonb, atualizado_em = now() where id = $1 and ativo returning 1 as ok', [sessao.user.id, JSON.stringify(novo)])).rows.length > 0);
    return gravou ? c.body(null, 204) : c.json({ erro: 'Não autenticado' }, 401);
  });

  // a própria ficha: com a senha provisória pendente ela espera a troca (6.224), como o resto do sistema; só a tela de criar a senha abre antes
  r.get('/ficha', async (c) => {
    const sessao = await conferirSessao(banco, auth, c.req.raw.headers);
    if (!sessao.ok) return c.json({ erro: sessao.erro }, sessao.status);
    const ficha = await minhaFicha(banco, sessao.usuarioId, hojeRecife());
    return ficha ? c.json(ficha) : c.json({ erro: 'Não autenticado' }, 401);
  });

  // os acessos da própria conta a cada carta da tela inicial (6.102.2): um registro por pessoa, carta e dia (de Recife), com o contador. É uso, não cadastro: sem auditoria
  r.post('/acessos', async (c) => {
    const sessao = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!sessao) return c.json({ erro: 'Não autenticado' }, 401);
    const corpo = await lerCorpo(c, NovoAcesso);
    if (!corpo.ok) return corpo.resposta;
    const { rows } = await banco.query(
      `insert into acesso_a_modulo (usuario_id, carta, dia) select id, $2, $3::date from usuario where id = $1 and ativo
       on conflict (usuario_id, carta, dia) do update set vezes = acesso_a_modulo.vezes + 1 returning 1 as ok`,
      [sessao.user.id, corpo.dados.carta, hojeRecife()],
    );
    return rows.length ? c.body(null, 204) : c.json({ erro: 'Não autenticado' }, 401);
  });

  // a soma dos últimos 30 dias (hoje incluído), só das cartas com acesso
  r.get('/acessos', async (c) => {
    const sessao = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!sessao) return c.json({ erro: 'Não autenticado' }, 401);
    if (!(await banco.query('select 1 from usuario where id = $1 and ativo', [sessao.user.id])).rows.length) return c.json({ erro: 'Não autenticado' }, 401);
    const { rows } = await banco.query<{ carta: CartaContada; vezes: number }>(
      'select carta, sum(vezes)::int as vezes from acesso_a_modulo where usuario_id = $1 and dia > $2::date - 30 group by carta',
      [sessao.user.id, hojeRecife()],
    );
    return c.json({ acessos: Object.fromEntries(rows.map((x) => [x.carta, x.vezes])) } satisfies AcessosDaPessoa);
  });

  // os links úteis da própria conta (6.102.3): listar, criar, tirar e a imagem do ícone
  r.route('/links', rotasLinksUteis(banco, auth));

  // o telefone não se altera mais por aqui (6.131, decisão de 6/12): a Minha ficha pede a mudança como os outros campos (POST /api/eu/ficha/pedido, 6.116), e quem cuida do Pecúlio aprova

  // a troca da senha provisória pela definitiva. Fica fora do `exigirSessao` (que barra quem ainda não trocou), então confere a sessão aqui
  r.post('/senha', async (c) => {
    const sessao = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!sessao) return c.json({ erro: 'Não autenticado' }, 401);
    const corpo = await lerCorpo(c, NovaSenha);
    if (!corpo.ok) return corpo.resposta;
    const hash = await hashPassword(corpo.dados.novaSenha);
    const resultado = await comUsuario(banco, sessao.user.id, async (tx) => {
      const u = (await tx.query<{ ativo: boolean; provisoria: boolean; vencida: boolean }>(
        'select ativo, senha_provisoria_ate is not null as provisoria, coalesce(senha_provisoria_ate < now(), false) as vencida from usuario where id = $1 for update',
        [sessao.user.id],
      )).rows[0];
      if (!u?.ativo) return 'sem-sessao' as const;
      if (!u.provisoria) return 'sem-pendencia' as const;
      // a sessão abriu antes de vencer, mas a senha provisória não serve mais para nada
      if (u.vencida) return 'vencida' as const;
      await tx.query("update conta set senha = $2, atualizado_em = now() where usuario_id = $1 and provedor_id = 'credential'", [sessao.user.id, hash]);
      await tx.query('update usuario set senha_provisoria_ate = null, atualizado_em = now() where id = $1', [sessao.user.id]);
      // quem entrou com a senha provisória e guardou a sessão não fica com o acesso de quem criou a senha: só esta sessão continua
      await tx.query('delete from sessao where usuario_id = $1 and token <> $2', [sessao.user.id, sessao.session.token]);
      // quem criou a senha não fica com um código por e-mail esquecido, ainda valendo (ele vive 7 dias desde a 6.177): a mesma regra da troca pelo better-auth
      await tx.query('delete from codigo_de_acesso where militar_id = (select militar_id from usuario where id = $1)', [sessao.user.id]);
      return 'ok' as const;
    });
    if (resultado === 'sem-sessao') return c.json({ erro: 'Não autenticado' }, 401);
    if (resultado === 'sem-pendencia') return c.json({ erro: 'Sua senha já foi criada.' }, 409);
    if (resultado === 'vencida') return c.json({ erro: MSG_SENHA_VENCIDA }, 403);
    return c.body(null, 204);
  });
  return r;
}

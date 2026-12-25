// A adaptação (6.98.6): a unidade de baixo grava a sua CÓPIA de um serviço, de uma guarnição ou de uma escala de cima, ligada à origem e válida a partir de um mês. Nenhum id já gravado muda: a
// troca é só na leitura (o encobrimento, em `heranca.ts`, e as funções do banco da 0067). Desfazer segue a mesma regra: a cópia deixa de valer de um mês em diante; se ainda não começou, é apagada.
import { DesfazerAdaptacao, Id, mesParaData, mesPorExtenso, NovaAdaptacao, somarMeses, tipoDoServicoFixo, type NaFicha } from 'contratos';
import { normalizar } from 'dominio';
import { Hono, type Context } from 'hono';
import { CADASTRO, ehAdministrador, exigirPapel, exigirSessao, unidadeDoRegistro, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { exigirItemSemTrava, exigirSemTrava, podeTravar, travaDoItem, travarSeOTemaEstiver, travasSobreOItem } from '../travas/travas.ts';
import { ASSUNTO_DO_HERDAVEL, COLUNAS_DA_ADAPTACAO, marcasDaAdaptacao, type Herdavel, type LinhaDaAdaptacao } from './heranca.ts';
import { CAMINHO, MSG_NAO_E_ADAPTACAO, NAO_ENCONTRADO, ultimoMesLancado } from './itens-adaptaveis.ts';
import { blocosDoEse } from '../ese/blocos.ts';
import { mudancaNaFicha } from './mudanca.ts';
import { nomeNaLinha, recusaDoNomeNaLinha } from './nome-na-linha.ts';
import { rotuloDaLotacao } from './rotulo-da-lotacao.ts';
import { marcaDosBlocosSql } from '../voluntariado/marca-dos-blocos.ts';

type Ctx = Context<AmbienteApi>;

const MSG_SO_ABAIXO = 'Só uma unidade abaixo da dona adapta o cadastro.';
const MSG_OFICIAIS = 'A escala dos oficiais não desce e não se adapta.';
const MSG_MES_DE_INICIO = 'A adaptação vale a partir deste mês ou de um mês seguinte.';
const MSG_JA_ADAPTOU = 'Esta unidade já adaptou este cadastro.';
const MSG_NOME_REPETIDO = 'Já existe um cadastro com esse nome.';
const MSG_JA_DESFEITA = 'Esta adaptação já foi desfeita.';
const MSG_MES_DO_FIM = 'A adaptação deixa de valer a partir deste mês ou de um mês seguinte.';

const mesDe = (data: string) => data.slice(0, 7);

/** Grava a cópia do item na unidade, ligada à origem, a partir do mês, e devolve o id dela. */
async function copiar(tx: Consulta, tipo: Herdavel, origemId: string, unidadeId: string, desde: string, nome: string): Promise<string> {
  const inicio = mesParaData(desde);
  const params = [origemId, unidadeId, inicio, nome];
  if (tipo === 'servico') {
    const id = (
      await tx.query<{ id: string }>(
        `insert into servico (unidade_id, nome, tipo, operacao, rotulo_impressao, cor, ativo, tira_do_expediente, sem_escala, considera_voluntariado, ese_categoria_id, quem_tira, adapta_id, adaptacao_desde)
         select $2, $4, tipo, operacao, rotulo_impressao, cor, true, tira_do_expediente, sem_escala, considera_voluntariado, ese_categoria_id, quem_tira, id, $3::date from servico where id = $1 returning id`,
        params,
      )
    ).rows[0]!.id;
    await tx.query('insert into turno (servico_id, letra, inicio, fim, ese_turno_id) select $2, letra, inicio, fim, ese_turno_id from turno where servico_id = $1', [origemId, id]);
    return id;
  }
  if (tipo === 'guarnicao') {
    const id = (
      await tx.query<{ id: string }>('insert into guarnicao (unidade_id, nome, atividade_id, adapta_id, adaptacao_desde) select $2, $4, atividade_id, id, $3::date from guarnicao where id = $1 returning id', params)
    ).rows[0]!.id;
    const origem = (await tx.query<{ id: string }>('select id from guarnicao_versao where guarnicao_id = $1 and vigencia_desde <= $2::date order by vigencia_desde desc limit 1', [origemId, inicio])).rows[0]!.id;
    const versao = (
      await tx.query<{ id: string }>(
        `insert into guarnicao_versao (guarnicao_id, vigencia_desde, viatura, tipo_viatura, telefone_funcional, prioridade, ativa)
         select $1, $3::date, viatura, tipo_viatura, telefone_funcional, prioridade, true from guarnicao_versao where id = $2 returning id`,
        [id, origem, inicio],
      )
    ).rows[0]!.id;
    await tx.query('insert into composicao (guarnicao_versao_id, funcao_id, minimo, maximo, cnh_exigida, ordem) select $2, funcao_id, minimo, maximo, cnh_exigida, ordem from composicao where guarnicao_versao_id = $1', [origem, versao]);
    // 6.268.1: o que vale para a unidade nos dois modos (o lançamento e as funções, com as combinações) vira o bloco da unidade na cópia
    const blocos = (await blocosDoEse(tx, unidadeId, [origemId])).get(origemId)!;
    for (const modo of ['normal', 'acumulada'] as const) {
      const b = blocos[modo];
      if (!b.lancamentoId) continue;
      const blocoId = (await tx.query<{ id: string }>('insert into guarnicao_ese (guarnicao_id, unidade_id, modo, lancamento_id) values ($1, $2, $3, $4) returning id', [id, unidadeId, modo, b.lancamentoId])).rows[0]!.id;
      for (const f of b.funcoes) await tx.query('insert into guarnicao_ese_funcao (guarnicao_ese_id, funcao_id, acumuladas, ese_funcao_id) values ($1, $2, $3::uuid[], $4)', [blocoId, f.funcaoId, f.acumuladas, f.eseFuncaoId]);
    }
    return id;
  }
  const id = (
    await tx.query<{ id: string }>(
      `insert into escala (unidade_id, nome, titulo, militares_doc, dias_doc, resumo_por_militar, servico_no_pdf, ativa, monta_blocos_voluntariado, distribuicao, adapta_id, adaptacao_desde)
       select $2, $4, titulo, militares_doc, dias_doc, resumo_por_militar, servico_no_pdf, true, ${marcaDosBlocosSql('escala.id', '$2')}, distribuicao, id, $3::date from escala where id = $1 returning id`,
      params,
    )
  ).rows[0]!.id;
  await tx.query('insert into escala_servico (escala_id, servico_id, ordem) select $2, servico_id, ordem from escala_servico where escala_id = $1', [origemId, id]);
  for (const [versao, itens, colunas] of [
    ['escala_vinculo_versao', 'escala_guarnicao', 'guarnicao_id, inicio, fim'],
    ['ordem_escala_versao', 'ordem_escala_item', 'posicao, guarnicao_id, funcao_id, vaga'],
  ] as const) {
    const emVigor = (await tx.query<{ id: string }>(`select id from ${versao} where escala_id = $1 and vigencia_desde <= $2::date order by vigencia_desde desc limit 1`, [origemId, inicio])).rows[0];
    if (!emVigor) continue;
    const nova = (await tx.query<{ id: string }>(`insert into ${versao} (escala_id, vigencia_desde) values ($1, $2::date) returning id`, [id, inicio])).rows[0]!.id;
    await tx.query(`insert into ${itens} (versao_id, ${colunas}) select $2, ${colunas} from ${itens} where versao_id = $1`, [emVigor.id, nova]);
  }
  return id;
}

/** Apaga a cópia que nunca valeu e o que ela copiou; a chave estrangeira recusa quando outro cadastro já a usa. */
async function apagar(tx: Consulta, tipo: Herdavel, id: string, usuarioId: string): Promise<void> {
  const filhos: Record<Herdavel, string[]> = {
    servico: ['delete from turno where servico_id = $1'],
    guarnicao: ['delete from guarnicao_ese where guarnicao_id = $1', 'delete from guarnicao_funcao_ese where guarnicao_id = $1', 'delete from composicao where guarnicao_versao_id in (select id from guarnicao_versao where guarnicao_id = $1)', 'delete from guarnicao_versao where guarnicao_id = $1'],
    escala: [
      'delete from escala_guarnicao where versao_id in (select id from escala_vinculo_versao where escala_id = $1)',
      'delete from escala_vinculo_versao where escala_id = $1',
      'delete from ordem_escala_versao where escala_id = $1',
      'delete from escala_servico where escala_id = $1',
    ],
  };
  for (const sql of filhos[tipo]) await tx.query(sql, [id]);
  await tx.query(`delete from ${tipo} where id = $1`, [id]);
  // 6.98.7: os avisos e as guardas da cópia que deixa de existir
  await tx.query('delete from aviso_de_mudanca where adaptacao_id = $1', [id]);
  await tx.query('delete from adaptacao_guardada where adaptacao_id = $1', [id]);
  await tx.query('update trava set retirada_por = $2, retirada_em = now() where item_id = $1 and retirada_em is null', [id, usuarioId]);
}

/** A unidade está estritamente abaixo da dona? */
async function estaAbaixo(c: Consulta, unidadeId: string, donaId: string): Promise<boolean> {
  return (await c.query('select 1 from unidade d join unidade u on u.id = $2 where d.id = $1 and d.caminho @> u.caminho and d.id <> u.id', [donaId, unidadeId])).rows.length > 0;
}

const ehRodadaDeCotas = async (c: Consulta, tipo: Herdavel, id: string) => tipo === 'escala' && (await c.query("select 1 from escala where id = $1 and distribuicao = 'rodada_de_cotas'", [id])).rows.length > 0;

/** A adaptação aberta que a unidade fez deste item. */
async function adaptacaoAberta(c: Consulta, tipo: Herdavel, origemId: string, unidadeId: string): Promise<string | null> {
  return (await c.query<{ id: string }>(`select id from ${tipo} where adapta_id = $1 and unidade_id = $2 and adaptacao_ate is null`, [origemId, unidadeId])).rows[0]?.id ?? null;
}

/**
 * O que a ficha diz sobre a adaptação e a trava do item, para quem a lê na unidade `leitorId` (a dona ou uma abaixo dela). Só vai o campo que tem o que dizer.
 */
export async function adaptacaoNaFicha(c: Ctx, banco: Banco, tipo: Herdavel, id: string, donaId: string, leitorId: string): Promise<NaFicha> {
  const hoje = hojeRecife();
  const usuarioId = c.get('usuarioId');
  const item = (await banco.query<LinhaDaAdaptacao>(`select ${COLUNAS_DA_ADAPTACAO(tipo).colunas} from ${tipo} x where x.id = $1`, [id])).rows[0]!;
  const { adaptacao } = marcasDaAdaptacao(item);
  const resposta: NaFicha = { ...(adaptacao ? { adaptacao } : {}), ...(await mudancaNaFicha(banco, usuarioId, tipo, id, donaId, leitorId, item.origemId)) };
  const assunto = ASSUNTO_DO_HERDAVEL[tipo];
  if (item.origemId) {
    // a trava de cima sobre a origem (a do item ou a do tema) é a que deixa a cópia guardada
    const sobre = await travasSobreOItem(banco, donaId, item.origemId, assunto);
    if (sobre) resposta.guardada = { por: sobre.sigla, aPartirDe: somarMeses(sobre.marcadaNoMes, 1) };
  }
  const abaixo = leitorId !== donaId;
  const travadoPor = (await ehAdministrador(banco, usuarioId, hoje)) ? null : await travaDoItem(banco, leitorId, id, assunto, hoje);
  const propria = abaixo ? { travaPropria: false, temaTravado: false, podeTravar: false } : await situacaoNaDona(banco, usuarioId, donaId, id, assunto, hoje);
  if (travadoPor || propria.travaPropria || propria.temaTravado || propria.podeTravar) resposta.trava = { unidadeId: donaId, travadoPor, ...propria };
  if (abaixo) {
    const aberta = await adaptacaoAberta(banco, tipo, id, leitorId);
    if (aberta) resposta.adaptacaoDaUnidade = { id: aberta };
    else if (!travadoPor && !(await ehRodadaDeCotas(banco, tipo, id))) resposta.podeAdaptar = true;
  }
  return resposta;
}

async function situacaoNaDona(c: Consulta, usuarioId: string, donaId: string, itemId: string, assunto: 'servicos' | 'guarnicoes' | 'escalas', hoje: string) {
  const { rows } = await c.query<{ do_item: boolean }>(
    'select item_id is not null as do_item from trava where unidade_id = $1 and retirada_em is null and (item_id = $2 or (item_id is null and assunto = $3))',
    [donaId, itemId, assunto],
  );
  return { travaPropria: rows.some((t) => t.do_item), temaTravado: rows.some((t) => !t.do_item), podeTravar: await podeTravar(c, usuarioId, donaId, assunto, hoje) };
}

export function rotasAdaptacao(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);

  for (const tipo of ['servico', 'guarnicao', 'escala'] as const) {
    const base = `/${CAMINHO[tipo]}/:id`;
    const assunto = ASSUNTO_DO_HERDAVEL[tipo];

    r.post(`${base}/adaptar`, sessao, async (c) => {
      const id = c.req.param('id')!;
      const donaId = await unidadeDoRegistro(dep.banco, tipo, id);
      if (!donaId) return c.json({ erro: NAO_ENCONTRADO[tipo] }, 404);
      const corpo = await lerCorpo(c, NovaAdaptacao);
      if (!corpo.ok) {
        // quem não cuida da unidade pedida (sem ela, da dona) recebe o 403 antes de qualquer conversa sobre o corpo do pedido
        const pedida = ((await c.req.json().catch(() => null)) as { unidadeId?: unknown } | null)?.unidadeId;
        return (await exigirPapel(c, Id.safeParse(pedida).success ? (pedida as string) : donaId, CADASTRO)) ?? corpo.resposta;
      }
      const { unidadeId, desde } = corpo.dados;
      if (!(await estaAbaixo(dep.banco, unidadeId, donaId))) return c.json({ erro: MSG_SO_ABAIXO }, 400);
      if (await ehRodadaDeCotas(dep.banco, tipo, id)) return c.json({ erro: MSG_OFICIAIS }, 400);
      const negado = await exigirPapel(c, unidadeId, CADASTRO);
      if (negado) return negado;
      const travado = (await exigirSemTrava(c, unidadeId, assunto)) ?? (await exigirItemSemTrava(c, unidadeId, id, assunto));
      if (travado) return travado;
      if (desde < mesDe(hojeRecife())) return c.json({ erro: MSG_MES_DE_INICIO }, 400);
      if (await adaptacaoAberta(dep.banco, tipo, id, unidadeId)) return c.json({ erro: MSG_JA_ADAPTOU }, 409);
      const lancado = await ultimoMesLancado(dep.banco, tipo, id, unidadeId, desde);
      if (lancado) return c.json({ erro: `Já há escala lançada com este cadastro em ${mesPorExtenso(lancado)}. A adaptação pode valer a partir de ${mesPorExtenso(somarMeses(lancado, 1))}.` }, 409);
      if (tipo === 'guarnicao') {
        const emVigor = (await dep.banco.query('select 1 from guarnicao_versao where guarnicao_id = $1 and vigencia_desde <= $2::date limit 1', [id, mesParaData(desde)])).rows.length > 0;
        if (!emVigor) return c.json({ erro: `Esta guarnição não tem versão em vigor em ${mesPorExtenso(desde)}.` }, 400);
      }
      const daOrigem = (await dep.banco.query<{ nome: string }>(`select nome from ${tipo} where id = $1`, [id])).rows[0]!.nome;
      // 6.306: o serviço fixo é reconhecido pelo nome e a cópia dele ficaria com outro; até a 6.307.3 tirar o fixo, não se adapta
      if (tipo === 'servico' && tipoDoServicoFixo(daOrigem)) return c.json({ erro: `O serviço "${daOrigem}" é fixo e não pode ser adaptado.` }, 409);
      // 6.306: o nome é único na linha da árvore, e a origem está sempre nela: sem nome no corpo, a cópia leva o da origem mais o rótulo da lotação da unidade ("Ordinário 1ª SB / 2º GB")
      const rotulo = (await rotuloDaLotacao(dep.banco, [unidadeId], hojeRecife())).get(unidadeId);
      const nome = corpo.dados.nome ?? (rotulo ? `${daOrigem} ${rotulo}` : daOrigem);
      const daUnidade = (await dep.banco.query<{ nome: string }>(`select nome from ${tipo} where unidade_id = $1`, [unidadeId])).rows;
      if (daUnidade.some((x) => normalizar(x.nome) === normalizar(nome))) return c.json({ erro: MSG_NOME_REPETIDO }, 409);
      const naLinha = await nomeNaLinha(dep.banco, tipo, unidadeId, nome);
      if (naLinha) return recusaDoNomeNaLinha(c, naLinha);
      try {
        const copia = await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
          const novo = await copiar(tx, tipo, id, unidadeId, desde, nome);
          await travarSeOTemaEstiver(tx, assunto, unidadeId, novo);
          return novo;
        });
        return c.json({ id: copia }, 201);
      } catch (e) {
        return respostaDoErroDoBanco(c, e);
      }
    });

    r.post(`${base}/desfazer-adaptacao`, sessao, async (c) => {
      const id = c.req.param('id')!;
      const donaId = await unidadeDoRegistro(dep.banco, tipo, id);
      if (!donaId) return c.json({ erro: NAO_ENCONTRADO[tipo] }, 404);
      const negado = await exigirPapel(c, donaId, CADASTRO);
      if (negado) return negado;
      const item = (await dep.banco.query<{ adapta_id: string | null; desde: string | null; ate: string | null }>(`select adapta_id, to_char(adaptacao_desde, 'YYYY-MM') as desde, to_char(adaptacao_ate, 'YYYY-MM') as ate from ${tipo} where id = $1`, [id])).rows[0]!;
      if (!item.adapta_id) return c.json({ erro: MSG_NAO_E_ADAPTACAO }, 400);
      if (item.ate) return c.json({ erro: MSG_JA_DESFEITA }, 409);
      const corpo = await lerCorpo(c, DesfazerAdaptacao);
      if (!corpo.ok) return corpo.resposta;
      const { desde } = corpo.dados;
      if (desde < mesDe(hojeRecife())) return c.json({ erro: MSG_MES_DO_FIM }, 400);
      const lancado = await ultimoMesLancado(dep.banco, tipo, id, donaId, desde);
      if (lancado) return c.json({ erro: `Já há escala lançada com a adaptação em ${mesPorExtenso(lancado)}. Ela pode deixar de valer a partir de ${mesPorExtenso(somarMeses(lancado, 1))}.` }, 409);
      // desfazer só aproxima a unidade do que vem de cima: vale mesmo sob trava
      const apagada = desde <= item.desde!;
      try {
        await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
          if (apagada) await apagar(tx, tipo, id, c.get('usuarioId'));
          else await tx.query(`update ${tipo} set adaptacao_ate = $2::date where id = $1`, [id, mesParaData(somarMeses(desde, -1))]);
        });
      } catch (e) {
        if ((e as { code?: string }).code === '23503') return c.json({ erro: `A adaptação já é usada em outro cadastro. Escolha um mês depois de ${mesPorExtenso(item.desde!)}.` }, 409);
        return respostaDoErroDoBanco(c, e);
      }
      return c.json({ id, apagada });
    });
  }

  return r;
}

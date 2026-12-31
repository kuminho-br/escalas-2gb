// As equivalências do ESE nos cadastros (6.264.1): cada cadastro marca a opção do catálogo que corresponde a ele. Rotas próprias (PUT `.../ese`), separadas do PATCH de cada cadastro: marcar a equivalência não
// passa pela adaptação nem pela checagem de nome e tipo do cadastro. Cada uma pede a MESMA permissão e respeita a MESMA trava do PATCH do cadastro (a guarnição é a exceção, 6.268.1: o bloco é da unidade e a trava é a de "escalas"). Vazio quer dizer "não vai ao ESE", e isso não é erro.
import {
  EquivalenciaDaUnidade,
  EquivalenciaDoEse,
  FuncoesDoBlocoDoEse,
  LancamentoDoBlocoDoEse,
  ModoDoEse,
  MSG_COMBINACAO_SEM_ACUMULADA,
  MSG_FUNCAO_DE_OUTRO_LANCAMENTO,
  MSG_FUNCAO_FORA_DA_GUARNICAO,
  MSG_GUARNICAO_SEM_LANCAMENTO,
  MSG_ITEM_DE_OUTRO_TIPO,
  MSG_ITEM_DESATIVADO,
  type EquivalenciaDaUnidadeNaTela,
  type TipoDeItemDoEse,
} from 'contratos';
import { Hono, type Context } from 'hono';
import { CADASTRO, exigirPapel, exigirSessao, GESTAO, unidadeDoRegistro, type AmbienteApi } from '../acesso.ts';
import type { Auth } from '../auth.ts';
import { comUsuario, type Banco, type Consulta } from '../banco/banco.ts';
import { hojeRecife } from '../datas.ts';
import { lerCorpo, respostaDoErroDoBanco } from '../erros.ts';
import { exigirSemTrava } from '../travas/travas.ts';
import { carregarServico } from '../cadastros/servicos.ts';
import { funcoesVisiveis } from '../cadastros/guarnicoes.ts';
import { MSG_ITEM_FORA, naArvore } from '../cadastros/heranca.ts';
import { blocosDoEse } from './blocos.ts';
import { MSG_NAO_ENCONTRADA, unidadePorId } from '../cadastros/estrutura-nucleo.ts';

type Ctx = Context<AmbienteApi>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MSG_ACUMULADA_FORA_DA_UNIDADE = 'Uma das funções acumuladas não está à vista desta unidade.';
const MSG_ITEM_NAO_EXISTE = 'Este item do ESE não existe mais. Recarregue a tela e escolha de novo.';

/**
 * 400 se o item escolhido não serve ao campo: não existe, é de outro tipo ou está desativado. Manter o que já estava marcado (`atualId`) não é recusa: o item desativado continua valendo onde já está.
 * `itemId` nulo (tirar a marca) passa sempre.
 */
async function recusaDaEscolha(c: Ctx, banco: Consulta, itemId: string | null, tipo: TipoDeItemDoEse, atualId: string | null, campo = 'itemId'): Promise<Response | null> {
  if (itemId === null) return null;
  const item = (await banco.query<{ tipo: string; ativo: boolean }>('select tipo, ativo from ese_item where id = $1', [itemId])).rows[0];
  const motivo = !item ? MSG_ITEM_NAO_EXISTE : item.tipo !== tipo ? MSG_ITEM_DE_OUTRO_TIPO : !item.ativo && itemId !== atualId ? MSG_ITEM_DESATIVADO : null;
  return motivo ? c.json({ erro: motivo, campos: { [campo]: motivo } }, 400) : null;
}

export function rotasDasEquivalenciasDoEse(dep: { banco: Banco; auth: Auth }): Hono<AmbienteApi> {
  const r = new Hono<AmbienteApi>();
  const sessao = exigirSessao(dep.banco, dep.auth);
  for (const caminho of ['/unidades/:id/ese', '/servicos/:id/ese', '/turnos/:id/ese', '/guarnicoes/:id/ese', '/guarnicoes/:id/ese/*']) r.use(caminho, sessao);

  /** Papel de cadastro na unidade dona do registro; 404 se ele não existe (as mesmas respostas do PATCH do cadastro). */
  async function doRegistro(c: Ctx, tabela: 'servico' | 'turno' | 'modelo_guarnicao', id: string): Promise<{ resposta: Response } | { unidadeId: string }> {
    const unidadeId = await unidadeDoRegistro(dep.banco, tabela, id);
    if (!unidadeId) return { resposta: c.json({ erro: tabela === 'servico' ? 'Serviço não encontrado.' : tabela === 'turno' ? 'Turno não encontrado.' : 'Guarnição não encontrada.' }, 404) };
    const negado = await exigirPapel(c, unidadeId, CADASTRO);
    return negado ? { resposta: negado } : { unidadeId };
  }

  // a unidade: a OME e o Ponto-base, em qualquer unidade (nenhuma regra do sistema prende o tipo da unidade). O PATCH da unidade pede nível de gestão nela; esta rota pede o mesmo
  r.put('/unidades/:id/ese', async (c) => {
    const banco = c.get('banco');
    const un = await unidadePorId(banco, c.req.param('id'), hojeRecife());
    if (!un) return c.json({ erro: MSG_NAO_ENCONTRADA }, 404);
    const negado = await exigirPapel(c, un.id, GESTAO);
    if (negado) return negado;
    if (un.extinta) return c.json({ erro: 'Esta unidade foi extinta.' }, 409);
    const corpo = await lerCorpo(c, EquivalenciaDaUnidade);
    if (!corpo.ok) return corpo.resposta;
    const d = corpo.dados;
    const atual = (await banco.query<{ ome: string | null; ponto: string | null }>('select ese_ome_id as ome, ese_ponto_base_id as ponto from unidade where id = $1', [un.id])).rows[0]!;
    const recusa = (d.omeId !== undefined && (await recusaDaEscolha(c, banco, d.omeId, 'ome', atual.ome, 'omeId'))) || (d.pontoBaseId !== undefined && (await recusaDaEscolha(c, banco, d.pontoBaseId, 'ponto_base', atual.ponto, 'pontoBaseId')));
    if (recusa) return recusa;
    try {
      const nova = await comUsuario(banco, c.get('usuarioId'), async (tx) =>
        (
          await tx.query<EquivalenciaDaUnidadeNaTela>(
            `update unidade set ese_ome_id = case when $2::boolean then $3::uuid else ese_ome_id end, ese_ponto_base_id = case when $4::boolean then $5::uuid else ese_ponto_base_id end
              where id = $1 returning ese_ome_id as "omeId", ese_ponto_base_id as "pontoBaseId"`,
            [un.id, d.omeId !== undefined, d.omeId ?? null, d.pontoBaseId !== undefined, d.pontoBaseId ?? null],
          )
        ).rows[0]!,
      );
      return c.json(nova);
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  // o serviço: a categoria. Devolve o serviço atualizado
  r.put('/servicos/:id/ese', async (c) => {
    const id = c.req.param('id');
    const acesso = await doRegistro(c, 'servico', id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'servicos');
    if (travado) return travado;
    const corpo = await lerCorpo(c, EquivalenciaDoEse);
    if (!corpo.ok) return corpo.resposta;
    const atual = (await dep.banco.query<{ marca: string | null }>('select ese_categoria_id as marca from servico where id = $1', [id])).rows[0]!.marca;
    const recusa = await recusaDaEscolha(c, dep.banco, corpo.dados.itemId, 'categoria', atual);
    if (recusa) return recusa;
    try {
      return c.json(
        await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
          await tx.query('update servico set ese_categoria_id = $2 where id = $1', [id, corpo.dados.itemId]);
          return carregarServico(tx, id);
        }),
      );
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  // o turno: o turno do ESE. Devolve o serviço do turno, atualizado, como as outras rotas de turno
  r.put('/turnos/:id/ese', async (c) => {
    const id = c.req.param('id');
    const acesso = await doRegistro(c, 'turno', id);
    if ('resposta' in acesso) return acesso.resposta;
    const travado = await exigirSemTrava(c, acesso.unidadeId, 'servicos');
    if (travado) return travado;
    const corpo = await lerCorpo(c, EquivalenciaDoEse);
    if (!corpo.ok) return corpo.resposta;
    const atual = (await dep.banco.query<{ marca: string | null }>('select ese_turno_id as marca from turno where id = $1', [id])).rows[0]!.marca;
    const recusa = await recusaDaEscolha(c, dep.banco, corpo.dados.itemId, 'turno', atual);
    if (recusa) return recusa;
    try {
      return c.json(
        await comUsuario(dep.banco, c.get('usuarioId'), async (tx) => {
          const servicoId = (await tx.query<{ servico_id: string }>('update turno set ese_turno_id = $2 where id = $1 returning servico_id', [id, corpo.dados.itemId])).rows[0]!.servico_id;
          return carregarServico(tx, servicoId);
        }),
      );
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  // ---- a guarnição: o bloco "No ESE" de cada unidade (6.268.1) ----
  // As marcas do ESE de uma guarnição são DE CADA UNIDADE: quem cuida da escala da unidade U (nível de cadastro em U, sem trava do assunto "escalas" em U) marca o bloco de U, mesmo numa guarnição
  // herdada de cima. A guarnição precisa estar na árvore de U (dona de U ou de uma acima). A unidade vem em `?unidade=` (sem ela, a dona). Quem lê de uma unidade ACIMA da dona (o gestor do 2º GB numa
  // guarnição da 1ª SB) recebe o bloco da dona (6.268.2): a unidade do bloco passa a ser a dona, com a mesma regra de quem altera.

  /** A guarnição, a unidade do bloco e o acesso: 404, 400 e 403 como as outras rotas de cadastro. `paraGravar` pede ainda a trava do assunto "escalas". */
  async function doBloco(c: Ctx, paraGravar: boolean): Promise<{ resposta: Response } | { id: string; unidadeId: string }> {
    const id = c.req.param('id')!;
    const dona = await unidadeDoRegistro(dep.banco, 'modelo_guarnicao', id);
    if (!dona) return { resposta: c.json({ erro: 'Guarnição não encontrada.' }, 404) };
    const pedida = c.req.query('unidade') ?? dona;
    if (!UUID.test(pedida)) return { resposta: c.json({ erro: 'Unidade inválida.' }, 400) };
    const negado = await exigirPapel(c, pedida, CADASTRO);
    if (negado) return { resposta: negado };
    const acimaDaDona = pedida !== dona && (await dep.banco.query('select 1 from unidade p join unidade d on d.id = $2 where p.id = $1 and p.caminho @> d.caminho', [pedida, dona])).rows.length > 0;
    const unidadeId = acimaDaDona ? dona : pedida;
    if (paraGravar) {
      const travado = await exigirSemTrava(c, unidadeId, 'escalas');
      if (travado) return { resposta: travado };
    }
    if (!(await naArvore(dep.banco, 'modelo_guarnicao', unidadeId, [id])).has(id)) return { resposta: c.json({ erro: MSG_ITEM_FORA }, 404) };
    return { id, unidadeId };
  }
  const modoDaRota = (c: Ctx) => ModoDoEse.safeParse(c.req.param('modo')).data;

  // o que vale para a unidade nos dois modos
  r.get('/guarnicoes/:id/ese', async (c) => {
    const acesso = await doBloco(c, false);
    if ('resposta' in acesso) return acesso.resposta;
    return c.json((await blocosDoEse(dep.banco, acesso.unidadeId, [acesso.id], { comCima: true })).get(acesso.id));
  });

  // o lançamento do bloco da unidade; `null` apaga o bloco inteiro dela naquele modo (as funções com ele) e ela volta a seguir a de cima
  r.put('/guarnicoes/:id/ese/:modo', async (c) => {
    const acesso = await doBloco(c, true);
    if ('resposta' in acesso) return acesso.resposta;
    // o acesso vem antes: quem não cuida da unidade recebe 403 qualquer que seja o modo pedido
    const modo = modoDaRota(c);
    if (!modo) return c.json({ erro: 'Modo do ESE inválido.' }, 404);
    const corpo = await lerCorpo(c, LancamentoDoBlocoDoEse);
    if (!corpo.ok) return corpo.resposta;
    const { id, unidadeId } = acesso;
    const banco = dep.banco;
    const atual = (await banco.query<{ marca: string | null }>('select lancamento_id as marca from modelo_guarnicao_ese where modelo_id = $1 and unidade_id = $2 and modo = $3', [id, unidadeId, modo])).rows[0]?.marca ?? null;
    const recusa = await recusaDaEscolha(c, banco, corpo.dados.lancamentoId, 'lancamento', atual, 'lancamentoId');
    if (recusa) return recusa;
    try {
      return c.json(
        await comUsuario(banco, c.get('usuarioId'), async (tx) => {
          if (corpo.dados.lancamentoId === null) await tx.query('delete from modelo_guarnicao_ese where modelo_id = $1 and unidade_id = $2 and modo = $3', [id, unidadeId, modo]);
          else
            await tx.query(
              'insert into modelo_guarnicao_ese (modelo_id, unidade_id, modo, lancamento_id) values ($1, $2, $3, $4) on conflict (modelo_id, unidade_id, modo) do update set lancamento_id = excluded.lancamento_id',
              [id, unidadeId, modo, corpo.dados.lancamentoId],
            );
          return (await blocosDoEse(tx, unidadeId, [id], { comCima: true })).get(id);
        }),
      );
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  // a função do ESE de cada chave (função principal + acumuladas) do bloco da unidade: muda só as chaves que vierem (duas pessoas na mesma guarnição não apagam a marca uma da outra), e `null` apaga a
  // linha da unidade naquela chave (a de cima volta a valer). A marca simples tem `acumuladas: []`. As acumuladas são ordenadas e sem repetição aqui; a principal não pode estar entre elas
  r.put('/guarnicoes/:id/ese/:modo/funcoes', async (c) => {
    const acesso = await doBloco(c, true);
    if ('resposta' in acesso) return acesso.resposta;
    // o acesso vem antes: quem não cuida da unidade recebe 403 qualquer que seja o modo pedido
    const modo = modoDaRota(c);
    if (!modo) return c.json({ erro: 'Modo do ESE inválido.' }, 404);
    const corpo = await lerCorpo(c, FuncoesDoBlocoDoEse);
    if (!corpo.ok) return corpo.resposta;
    const { id, unidadeId } = acesso;
    const banco = dep.banco;
    // o banco guarda o uuid em minúsculas: tudo vira minúscula antes de ordenar e de comparar
    const itens = corpo.dados.itens.map((i) => ({ funcaoId: i.funcaoId.toLowerCase(), acumuladas: [...new Set(i.acumuladas.map((a) => a.toLowerCase()))].sort(), eseFuncaoId: i.eseFuncaoId }));
    const chave = (i: { funcaoId: string; acumuladas: string[] }) => `${i.funcaoId}|${i.acumuladas.join(',')}`;
    if (itens.some((i, n) => itens.findIndex((j) => chave(j) === chave(i)) !== n)) return c.json({ erro: 'Confira os campos destacados.', campos: { itens: 'A mesma função veio duas vezes.' } }, 400);
    const combinacaoSemSentido = itens.find((i) => i.acumuladas.includes(i.funcaoId));
    if (combinacaoSemSentido) return c.json({ erro: MSG_COMBINACAO_SEM_ACUMULADA, campos: { itens: MSG_COMBINACAO_SEM_ACUMULADA } }, 400);
    const marcando = itens.filter((i) => i.eseFuncaoId !== null);
    const lancamento = (await blocosDoEse(banco, unidadeId, [id])).get(id)![modo].lancamentoId;
    if (marcando.length && !lancamento) return c.json({ erro: MSG_GUARNICAO_SEM_LANCAMENTO }, 409);
    const bloco = (await banco.query<{ id: string }>('select id from modelo_guarnicao_ese where modelo_id = $1 and unidade_id = $2 and modo = $3', [id, unidadeId, modo])).rows[0]?.id ?? null;
    const guardadas = new Map(
      bloco
        ? (await banco.query<{ funcao_id: string; acumuladas: string[]; ese_funcao_id: string }>('select funcao_id, acumuladas, ese_funcao_id from modelo_guarnicao_ese_funcao where modelo_ese_id = $1', [bloco])).rows.map((x) => [chave({ funcaoId: x.funcao_id, acumuladas: x.acumuladas }), x.ese_funcao_id])
        : [],
    );
    // só entram funções que estão na composição de alguma versão da guarnição; as acumuladas podem ser qualquer função que a unidade enxerga
    const nasVersoes = new Set((await banco.query<{ funcao_id: string }>('select distinct co.funcao_id from composicao co join modelo_guarnicao_versao v on v.id = co.modelo_versao_id where v.modelo_id = $1', [id])).rows.map((x) => x.funcao_id));
    const visiveis = marcando.length ? new Set((await funcoesVisiveis(banco, unidadeId)).map((f) => f.id)) : new Set<string>();
    for (const f of marcando) {
      // só a marca que se grava agora precisa de uma função da composição: a que já estava guardada e não muda (inclusive a de uma função que saiu da composição depois) segue, para não travar as outras
      if (f.eseFuncaoId !== guardadas.get(chave(f))) {
        if (!nasVersoes.has(f.funcaoId)) return c.json({ erro: MSG_FUNCAO_FORA_DA_GUARNICAO }, 400);
        if (f.acumuladas.some((a) => !visiveis.has(a))) return c.json({ erro: MSG_ACUMULADA_FORA_DA_UNIDADE, campos: { itens: MSG_ACUMULADA_FORA_DA_UNIDADE } }, 400);
      }
      const recusa = await recusaDaEscolha(c, banco, f.eseFuncaoId, 'funcao', guardadas.get(chave(f)) ?? null, 'eseFuncaoId');
      if (recusa) return recusa;
      // a função do ESE tem de ser do lançamento que vale para a unidade (a que já estava guardada de antes e não muda não é conferida de novo)
      if (f.eseFuncaoId !== guardadas.get(chave(f))) {
        const pai = (await banco.query<{ pai_id: string | null }>('select pai_id from ese_item where id = $1', [f.eseFuncaoId])).rows[0]!.pai_id;
        if (pai !== lancamento) return c.json({ erro: MSG_FUNCAO_DE_OUTRO_LANCAMENTO, campos: { eseFuncaoId: MSG_FUNCAO_DE_OUTRO_LANCAMENTO } }, 400);
      }
    }
    try {
      return c.json(
        await comUsuario(banco, c.get('usuarioId'), async (tx) => {
          let blocoId = bloco;
          for (const f of itens) {
            if (f.eseFuncaoId === null) {
              if (blocoId) await tx.query('delete from modelo_guarnicao_ese_funcao where modelo_ese_id = $1 and funcao_id = $2 and acumuladas = $3::uuid[]', [blocoId, f.funcaoId, f.acumuladas]);
              continue;
            }
            if (guardadas.get(chave(f)) === f.eseFuncaoId) continue;
            // o bloco nasce sem lançamento (a unidade segue o de cima) quando só tem funções
            blocoId ??= (
              await tx.query<{ id: string }>(
                'insert into modelo_guarnicao_ese (modelo_id, unidade_id, modo) values ($1, $2, $3) on conflict (modelo_id, unidade_id, modo) do update set modo = excluded.modo returning id',
                [id, unidadeId, modo],
              )
            ).rows[0]!.id;
            await tx.query(
              'insert into modelo_guarnicao_ese_funcao (modelo_ese_id, funcao_id, acumuladas, ese_funcao_id) values ($1, $2, $3::uuid[], $4) on conflict (modelo_ese_id, funcao_id, acumuladas) do update set ese_funcao_id = excluded.ese_funcao_id',
              [blocoId, f.funcaoId, f.acumuladas, f.eseFuncaoId],
            );
          }
          // o bloco que ficou sem lançamento e sem função não diz nada
          if (blocoId) await tx.query('delete from modelo_guarnicao_ese b where b.id = $1 and b.lancamento_id is null and not exists (select 1 from modelo_guarnicao_ese_funcao f where f.modelo_ese_id = b.id)', [blocoId]);
          return (await blocosDoEse(tx, unidadeId, [id], { comCima: true })).get(id);
        }),
      );
    } catch (e) {
      return respostaDoErroDoBanco(c, e);
    }
  });

  return r;
}

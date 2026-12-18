import type { FuncaoDoEseDaGuarnicao, ItemDoEse, TipoDeItemDoEse } from 'contratos';

export const NAO_VAI_AO_ESE = 'Não vai ao ESE';

/** Como cada tipo do catálogo aparece na tela. */
export const NOME_DO_TIPO_DO_ESE: Record<TipoDeItemDoEse, string> = { ome: 'OME', ponto_base: 'Ponto-base', categoria: 'Categoria', turno: 'Turno', grupo: 'Grupo', lancamento: 'Lançamento', funcao: 'Função' };

export type OpcaoDoEse = { id: string; texto: string };

const SO_NO_EDITAR = ' (só no Editar)';
const DESATIVADO = ' (desativado)';

/** O texto de um lançamento na lista da guarnição: "GRUPO › LANÇAMENTO". */
export function textoDoLancamento(itens: ItemDoEse[], lancamento: ItemDoEse): string {
  const grupo = itens.find((i) => i.id === lancamento.paiId);
  return grupo ? `${grupo.nome} › ${lancamento.nome}` : lancamento.nome;
}

/**
 * As opções ativas de um tipo para a lista de escolha de um cadastro. O item já marcado (`marcadoId`) entra mesmo desativado, com a indicação: ele continua valendo onde já está, só não aparece para ser
 * escolhido de novo. `texto` troca o rótulo da opção (o lançamento mostra "GRUPO › LANÇAMENTO").
 */
export function opcoesDoTipo(itens: ItemDoEse[], tipo: TipoDeItemDoEse, marcadoId: string | null, texto: (i: ItemDoEse) => string = (i) => i.nome): OpcaoDoEse[] {
  return itens
    .filter((i) => i.tipo === tipo && (i.ativo || i.id === marcadoId))
    .map((i) => ({ id: i.id, texto: texto(i) + (i.ativo ? '' : DESATIVADO) }));
}

/** Os lançamentos, "GRUPO › LANÇAMENTO", na ordem dos grupos e, dentro deles, a dos lançamentos. */
export function opcoesDeLancamento(itens: ItemDoEse[], marcadoId: string | null): OpcaoDoEse[] {
  const ordemDoGrupo = new Map(itens.filter((i) => i.tipo === 'grupo').map((g) => [g.id, g.ordem]));
  const ordenados = itens
    .filter((i) => i.tipo === 'lancamento' && (i.ativo || i.id === marcadoId))
    .sort((a, b) => (ordemDoGrupo.get(a.paiId ?? '') ?? 0) - (ordemDoGrupo.get(b.paiId ?? '') ?? 0) || a.ordem - b.ordem);
  return ordenados.map((l) => ({ id: l.id, texto: textoDoLancamento(itens, l) + (l.ativo ? '' : DESATIVADO) }));
}

/** As funções do ESE de um lançamento para a lista de uma função da guarnição: as ativas e a já marcada, as "só no Editar" com a indicação. */
export function opcoesDeFuncaoDoLancamento(itens: ItemDoEse[], lancamentoId: string, marcadoId: string | null): OpcaoDoEse[] {
  return itens
    .filter((i) => i.tipo === 'funcao' && i.paiId === lancamentoId && (i.ativo || i.id === marcadoId))
    .map((i) => ({ id: i.id, texto: i.nome + (i.soNoEditar ? SO_NO_EDITAR : '') + (i.ativo ? '' : DESATIVADO) }));
}

/** A função do ESE marcada numa função da guarnição, e se ela ainda vale (pertence ao lançamento de agora). */
export function marcaDaFuncao(itens: ItemDoEse[], marcas: FuncaoDoEseDaGuarnicao[], funcaoId: string, lancamentoId: string | null): { valor: string | null; antiga: boolean } {
  const marca = marcas.find((m) => m.funcaoId === funcaoId);
  if (!marca) return { valor: null, antiga: false };
  const item = itens.find((i) => i.id === marca.eseFuncaoId);
  const vale = lancamentoId !== null && item?.paiId === lancamentoId;
  return vale ? { valor: marca.eseFuncaoId, antiga: false } : { valor: null, antiga: true };
}

/** O mesmo que `marcas`, com a função trocada: `eseFuncaoId` nulo tira a marca. A lista inteira vai à API (ela substitui a da guarnição), com as marcações antigas, que ficam guardadas. */
export function marcasComMudanca(marcas: FuncaoDoEseDaGuarnicao[], funcaoId: string, eseFuncaoId: string | null): { funcaoId: string; eseFuncaoId: string | null }[] {
  const resto = marcas.filter((m) => m.funcaoId !== funcaoId);
  return eseFuncaoId ? [...resto, { funcaoId, eseFuncaoId }] : resto;
}

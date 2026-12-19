// O pedido de atualização da própria ficha (6.116): o militar edita, em "Minha ficha", as seções que a unidade liberou e envia "Pedir atualização"; quem cuida do Pecúlio aprova ou recusa campo a
// campo na tela "Atualizações pedidas". O campo aprovado vale na hora. A matrícula, a lotação e a situação nunca entram no pedido. O voluntário PJES entra desde a 6.272 (seção "Voluntariado"): o militar só diz sim ou não, e a SP aprova e preenche o número do processo.
import { z } from 'zod';
import { ProcessoDoVoluntariado } from './militares.ts';

/** As seções da ficha que podem ser liberadas para o militar pedir. */
export const SECOES_DO_PEDIDO = ['identificacao', 'contato', 'dados_pessoais', 'habilitacoes', 'voluntariado'] as const;
export const SecaoDoPedido = z.enum(SECOES_DO_PEDIDO);
export type SecaoDoPedido = z.infer<typeof SecaoDoPedido>;
export const NOME_DA_SECAO: Record<SecaoDoPedido, string> = {
  identificacao: 'Identificação',
  contato: 'Contato',
  dados_pessoais: 'Dados pessoais',
  habilitacoes: 'Habilitações',
  voluntariado: 'Voluntariado',
};
/** As seções que vêm liberadas quando nenhuma unidade (nem a de cima) configurou. */
export const SECOES_LIBERADAS_POR_PADRAO: readonly SecaoDoPedido[] = SECOES_DO_PEDIDO;

/**
 * Os campos de cada seção: os que o militar pode pedir (nome completo, nome de guerra e sexo; telefone e e-mails; nascimento, CPF, RG funcional e o endereço inteiro; motorista e CNH; o voluntário PJES, sim ou não). O posto, a
 * antiguidade, a função e o abono de permanência são do Pecúlio (vêm de boletim), e o comportamento também: não entram.
 */
export const CAMPOS_DA_SECAO: Record<SecaoDoPedido, readonly string[]> = {
  identificacao: ['nomeCompleto', 'nomeGuerra', 'sexo'],
  contato: ['telefone', 'email', 'emailPessoal'],
  dados_pessoais: ['nascimento', 'cpf', 'rgFuncional', 'endereco'],
  habilitacoes: ['motorista', 'cnh'],
  voluntariado: ['voluntarioPjes'],
};
/** O nome de cada campo nas telas. */
export const NOME_DO_CAMPO: Record<string, string> = {
  nomeCompleto: 'Nome completo',
  nomeGuerra: 'Nome de guerra',
  sexo: 'Sexo',
  telefone: 'Telefone',
  email: 'E-mail institucional',
  emailPessoal: 'E-mail pessoal',
  nascimento: 'Nascimento',
  cpf: 'CPF',
  rgFuncional: 'RG funcional',
  endereco: 'Endereço',
  motorista: 'No quadro de motoristas',
  cnh: 'CNH',
  voluntarioPjes: 'Voluntário PJES',
};

export const MSG_SECAO_NAO_EDITAVEL = 'Esta parte da ficha não pode ser pedida.';
export const MSG_CAMPO_NAO_PEDE = 'Este campo não pode ser pedido.';
export const MSG_SEM_MUDANCA = 'Nenhuma mudança para pedir.';

/** O pedido do militar: só os campos que mudaram, cada um com o valor novo (`null` limpa). O valor é conferido pelas mesmas regras da edição da ficha. */
export const PedidoDeAtualizacao = z
  .object({
    campos: z
      .array(z.object({ secao: SecaoDoPedido, campo: z.string().min(1).max(40), valor: z.json() }).strict())
      .min(1, 'Escolha pelo menos um campo.')
      .max(20, 'Peça até 20 campos de cada vez.'),
  })
  .strict();
export type PedidoDeAtualizacao = z.infer<typeof PedidoDeAtualizacao>;

export const MSG_PEDIDO_MUDOU = 'O militar mudou o pedido. Confira o valor novo e decida de novo.';

/**
 * A decisão de um campo leva o valor que a tela mostrava (`valor`): se o militar mudou o pedido enquanto a pessoa olhava a fila, o servidor recusa (409, `MSG_PEDIDO_MUDOU`) em vez de decidir um valor
 * que ela não viu.
 */
export const AprovacaoDeCampoDoPedido = z.object({ valor: z.json(), /** 6.272: o número do processo do voluntário PJES, que a SP preenche ao aprovar "sim" (só vale nesse campo) */ processo: ProcessoDoVoluntariado.nullable().optional() }).strict();
export type AprovacaoDeCampoDoPedido = z.infer<typeof AprovacaoDeCampoDoPedido>;
/** A recusa de um campo: o motivo é obrigatório, e leva o valor que a tela mostrava, como a aprovação. */
export const RecusaDeCampoDoPedido = z.object({ motivo: z.string().trim().min(1, 'Diga o motivo da recusa.').max(300, 'Use no máximo 300 caracteres.'), valor: z.json() }).strict();
export type RecusaDeCampoDoPedido = z.infer<typeof RecusaDeCampoDoPedido>;

/** Marcar ou desmarcar uma seção como editável pelo militar, numa unidade. */
export const NovaSecaoEditavel = z.object({ secao: SecaoDoPedido, editavel: z.boolean() }).strict();
export type NovaSecaoEditavel = z.infer<typeof NovaSecaoEditavel>;

/**
 * Um campo do pedido. `pedido` é o valor pedido; `atual` é o valor que a ficha tem agora (lido na hora, pode ser outro que o do dia do pedido); `noPedido` é o que a ficha tinha quando o pedido foi
 * feito. Os valores têm o formato do campo: texto, `null`, `{ dia, mes, ano? }` (nascimento), o endereço inteiro, `true` ou `false` (motorista) e a lista de categorias (CNH).
 */
export type CampoDoPedido = {
  id: string;
  secao: SecaoDoPedido;
  campo: string;
  pedido: unknown;
  atual: unknown;
  noPedido: unknown;
  situacao: 'pendente' | 'aprovado' | 'recusado';
  motivo: string | null;
  /** O dia da decisão (aaaa-mm-dd, de Recife); null enquanto pendente. */
  decididoEm: string | null;
  /** A pessoa que cuida do Pecúlio e está analisando o campo, e desde que dia (6.127): `por` é o posto sem " BM" e o nome de guerra ("2º SGT FULANO"). Só um sinal: não trava nem decide. Null sem ninguém analisando. */
  emAnalise: { por: string; desde: string } | null;
  /** O dia em que o militar deu "Ciente" no campo decidido (aaaa-mm-dd, de Recife); null enquanto não deu (e sempre null no campo pendente). */
  cienteEm: string | null;
  /** 6.272: só no campo `voluntarioPjes`: o número do processo que a ficha tem agora (a fila o põe no campo de quem aprova o "sim"); null sem processo. */
  processoAtual?: string | null;
};

/** Um pedido: aguardando (ainda há campo pendente) ou concluído (todos decididos). As datas são dias de Recife (aaaa-mm-dd). */
export type PedidoDaFicha = {
  id: string;
  situacao: 'aguardando' | 'concluido';
  pedidoEm: string;
  concluidoEm: string | null;
  campos: CampoDoPedido[];
};

/** O pedido do militar como a ficha dele o mostra (6.130): o que espera (null sem pedido) e, por seção, se quem olha pode decidir. Os dados pessoais pedidos só vêm para quem os vê. */
export type PedidoNaFicha = { pedido: PedidoDaFicha | null; podeDecidir: Record<SecaoDoPedido, boolean> };

/** O que "Minha ficha" e a tela inicial sabem do pedido do próprio militar. `analisadoNaoVisto`: há campo decidido (aprovado ou recusado) em que ele ainda não deu "Ciente" (6.127). */
export type MeuPedidoDaFicha = {
  secoesEditaveis: SecaoDoPedido[];
  aguardando: PedidoDaFicha | null;
  ultimo: PedidoDaFicha | null;
  analisadoNaoVisto: boolean;
};

/** Um pedido na fila de quem cuida do Pecúlio, com quem pediu (a lotação pelo rótulo da 6.92). */
export type PedidoNaFila = PedidoDaFicha & {
  militar: { id: string; posto: string; nomeGuerra: string; matricula: string; lotacao: string | null };
};

/** Uma seção na configuração de uma unidade: se o militar a edita ali, e de onde vem a regra (a própria unidade, uma de cima ou o padrão). */
export type SecaoEditavelNaUnidade = {
  secao: SecaoDoPedido;
  editavel: boolean;
  origem: 'propria' | 'herdada' | 'padrao';
  /** A sigla da unidade que definiu (quando `origem` é `herdada`); null nos outros casos. */
  deUnidade: string | null;
};

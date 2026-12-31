// Permutas (6.85): dois militares trocam dois serviços do mesmo mês, e o gestor da unidade autoriza no sistema.
import { z } from 'zod';
import { Id } from './comum.ts';
import { Justificativa } from './escala-do-mes.ts';

export const SITUACOES_DA_PERMUTA = ['aguardando_aceite', 'aguardando_aprovacao', 'autorizada', 'recusada', 'desfeita', 'cancelada'] as const;
export type SituacaoDaPermuta = (typeof SITUACOES_DA_PERMUTA)[number];
/** Como a situação aparece na tela. */
export const ROTULO_DA_SITUACAO: Record<SituacaoDaPermuta, string> = {
  aguardando_aceite: 'Esperando o colega',
  aguardando_aprovacao: 'Aguardando aprovação',
  autorizada: 'Autorizada',
  recusada: 'Recusada',
  desfeita: 'Desfeita',
  cancelada: 'Cancelada',
};

/** O número SEI do documento da permuta (6.109): opcional, muitas permutas são lançadas antes de o documento existir. */
const NumeroSei = z.string().trim().max(60, 'Use no máximo 60 caracteres.').nullable();
export const AlteracaoDaPermuta = z.object({ numeroSei: NumeroSei });
export type AlteracaoDaPermuta = z.infer<typeof AlteracaoDaPermuta>;

/** Registrar uma permuta entre duas alocações. `comoGestor` (só quem é gestor): "autorizar" registra e autoriza; "so-registrar" deixa aguardando a aprovação. */
export const NovaPermuta = z.object({
  alocacaoA: Id,
  alocacaoB: Id,
  motivo: z.string().trim().min(3, 'Diga o motivo da permuta.').max(500),
  comoGestor: z.enum(['autorizar', 'so-registrar']).optional(),
  numeroSei: NumeroSei.optional(),
  justificativa: Justificativa,
});
export type NovaPermuta = z.infer<typeof NovaPermuta>;

/** A conferência antes de gravar: as duas alocações (e só elas). */
export const ParaConferir = z.object({ alocacaoA: Id, alocacaoB: Id });
export type ParaConferir = z.infer<typeof ParaConferir>;

export const RecusaDaPermuta = z.object({ motivo: z.string().trim().min(3, 'Diga o motivo da recusa.').max(500), justificativa: Justificativa });
export type RecusaDaPermuta = z.infer<typeof RecusaDaPermuta>;
export const DecisaoDaPermuta = z.object({ justificativa: Justificativa });

/** Um dos dois serviços: quem o deixa, quem o assume e a vaga (guarnição e função) que o novo dono fica. `alocacaoId` é nulo quando a alocação foi apagada depois (pela Grade). */
export type ItemDaPermuta = {
  alocacaoId: string | null;
  data: string;
  letra: string;
  inicio: string;
  fim: string;
  servico: string;
  /** A cor do serviço no cadastro. */
  cor: string;
  deixa: { militarId: string; nome: string };
  assume: { militarId: string; nome: string };
  vaga: string | null;
};

export type Permuta = {
  id: string;
  /** "12/2026" */
  numero: string;
  situacao: SituacaoDaPermuta;
  motivo: string;
  itens: [ItemDaPermuta, ItemDaPermuta];
  registradaPor: string;
  registradaEm: string;
  decididaPor: string | null;
  decididaEm: string | null;
  motivoDaRecusa: string | null;
  avisos: string[];
  numeroSei: string | null;
  /** A unidade da permuta, a que decide: a seção, ou, entre seções, a unidade de cima (6.325.1). */
  unidade: { id: string; sigla: string };
  /** Só a lista da unidade preenche: quem vê tem a gestão da unidade da permuta, hoje (6.325.1). Sem ele (outra leitura), o painel decide pelo nível de acesso da Grade. */
  podeDecidir?: boolean;
  /** Só a lista da unidade preenche: quem vê escala (escalante ou acima) na unidade da permuta, hoje; é quem baixa o documento e grava o número SEI, mesmo sem decidir (6.325.1). */
  podeEscalar?: boolean;
};

/**
 * O documento da permuta para colar no SEI (6.327): o HTML (a prévia e o que vai à área de transferência) e o texto puro, do título à linha do cargo de quem autoriza. `permutas` tem uma ou duas: a pedida
 * e a que forma as 24 h com ela (os mesmos dois militares, o mesmo serviço e os turnos colados dos dois lados), na ordem dos turnos. O número SEI vale para as duas. `autorizada`: todas as permutas do
 * documento estão autorizadas; `assinado`: o documento saiu com o nome e o cargo de quem autorizou (pode ser falso mesmo autorizada, se a conta de quem autorizou foi apagada).
 */
export type DocumentoParaOSei = { html: string; texto: string; permutas: { id: string; numero: string }[]; numeroSei: string | null; assinado: boolean; autorizada: boolean };

/** O que o painel confere ao abrir o "Desfazer" (6.109): se pode, e a frase do que impede. */
export type ConferenciaDoDesfazer = { pode: boolean; motivo: string | null };

export type ConferenciaDaPermuta = { pode: boolean; recusa: string | null; avisos: string[]; /** "Mesmo mês, mesmo serviço (JES) e mesma duração (12 h)." */ resumo: string };

/** O pedido do militar pela Minha escala (6.86): o serviço dele, o serviço do colega e o motivo. */
export const PedidoDePermuta = z.object({
  minhaAlocacao: Id,
  alocacaoDoColega: Id,
  motivo: z.string().trim().min(3, 'Diga o motivo do pedido.').max(500),
});
export type PedidoDePermuta = z.infer<typeof PedidoDePermuta>;

/** O motivo que fica na permuta quando o colega recusa o pedido. */
export const MOTIVO_DA_RECUSA_DO_COLEGA = 'Recusada pelo militar.';

/** Uma permuta vista por um dos dois militares: quem pediu (pelo cadastro do militar, e não pelo nome da conta) e se o pedido espera por ele. */
export type MinhaPermuta = Permuta & {
  /** O militar que está vendo (um dos dois da permuta). */
  euId: string;
  /** Quem pediu; nulo quando a permuta foi registrada pelo escalante ou pelo gestor. */
  pediu: { militarId: string; nome: string } | null;
  /** O pedido aguarda o aceite deste militar. */
  esperaVoce: boolean;
};

/** Um serviço do colega que pode trocar com o do militar; `avisos` são os da conferência (valem, mas o militar precisa saber). */
export type ServicoDoMilitar = { alocacaoId: string; data: string; letra: string; inicio: string; fim: string; servico: string; /** a cor do serviço no cadastro */ cor: string; vaga: string | null; avisos: string[] };

/** Os militares com algum serviço que pode trocar; `servicos` são os do militar pedido (`militarId`), já conferidos, e é nulo quando nenhum foi pedido. */
export type OpcoesDoPedido = { militares: { militarId: string; nome: string }[]; servicos: ServicoDoMilitar[] | null };

/** A lista do caminho 2A (6.140.1): todos os serviços que podem trocar, com o militar de cada um; sem nenhum, `porQueNenhum` diz o que entra (para a frase "Só entram …"). */
export type ServicoQuePodeTrocar = ServicoDoMilitar & { militar: { id: string; nome: string } };
export type ListaDeTroca = { servicos: ServicoQuePodeTrocar[]; porQueNenhum: string[] | null };

// ---- O mural de ofertas (6.140.2) ----

/** Publicar a oferta de um serviço, com o motivo; responder é só o serviço (vale o motivo de quem publicou). */
export const NovaOferta = z.object({ alocacaoId: Id, motivo: z.string().trim().min(3, 'Diga o motivo da oferta.').max(500) });
export const RespostaDeOferta = z.object({ alocacaoId: Id });
export const EscolhaDaResposta = z.object({ respostaId: Id });

/** Uma oferta de outro militar que o militar pode atender: o serviço dele e os meus que podem trocar com esse. */
export type OfertaNoMural = { id: string; de: { militarId: string; nome: string }; motivo: string; servico: ServicoDoMilitar; meus: ServicoDoMilitar[] };
export type RespostaRecebida = { id: string; militar: { id: string; nome: string }; servico: ServicoDoMilitar };
/** "vencida" não é gravada: é a oferta aberta cujo dia já passou. */
export type SituacaoDaOferta = 'aberta' | 'fechada' | 'retirada' | 'vencida';
export type MinhaOferta = {
  id: string;
  situacao: SituacaoDaOferta;
  motivo: string;
  servico: ServicoDoMilitar;
  /** Só as que ainda passam na conferência, e só enquanto a oferta está aberta. */
  respostas: RespostaRecebida[];
  /** A quantos militares a oferta chegou: vem na aberta sem resposta. */
  alcance: number | null;
  escolhida: RespostaRecebida | null;
};
export type SituacaoDaResposta = 'enviada' | 'escolhida' | 'fechada_com_outro' | 'retirada' | 'vencida';
/** Uma resposta que o militar deu: o serviço da oferta e o dele. */
export type MinhaResposta = { id: string; ofertaId: string; situacao: SituacaoDaResposta; de: { militarId: string; nome: string }; motivo: string; servico: ServicoDoMilitar; meu: ServicoDoMilitar };
export type Mural = { ofertas: OfertaNoMural[]; minhas: MinhaOferta[]; respostas: MinhaResposta[] };

/** As opções de troca de um serviço, para a Grade (6.85.1): cada serviço do mês e da unidade, menos o escolhido; `motivo` nulo quer dizer que pode trocar. As regras de alocação (choque, voluntário PJES, afastamento) ficam na conferência da janela. */
export type OpcoesDaPermuta = { alocacaoId: string; motivo: string | null }[];

/**
 * Um serviço de um dia de outro mês, para o "Outro mês" do Registrar permuta (6.325): o serviço, o militar dele (com a matrícula, que a busca aceita, e a seção) e o motivo de quem não pode trocar
 * (o mesmo das opções da Grade); `null` pode trocar.
 */
export type ServicoDeOutroMes = {
  alocacaoId: string; data: string; letra: string; inicio: string; fim: string; servico: string; /** a cor do serviço no cadastro */ cor: string; vaga: string | null;
  militar: { id: string; nome: string; matricula: string; unidadeSigla: string };
  motivo: string | null;
};
/** `ligada`: a chave dos meses diferentes vale para este serviço (na seção ou, entre seções, na unidade de cima); só então há busca por dia. Sem o dia, `servicos` vem vazio. */
export type OutroMesDaPermuta = { ligada: boolean; servicos: ServicoDeOutroMes[] };

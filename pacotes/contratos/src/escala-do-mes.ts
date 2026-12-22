// Escala do mês: o que a tela lê (dia > faixa > cards de guarnição) e o que ela grava (uma alocação).
import { z } from 'zod';
import { Data, Id } from './comum.ts';
import type { DiasDoc, MilitaresDoc } from './escalas.ts';
import type { CategoriaCnh as Categoria } from './militares.ts';
import type { LetraTurno } from './servicos.ts';

type CategoriaCnh = z.infer<typeof Categoria>;

/**
 * Resolver o choque ao escalar (6.38): `alocacaoId` tira o militar do serviço que choca (pela remoção devolvível) e o escala aqui; `expediente` o escala aqui
 * por cima do expediente do dia (só vale para o serviço cadastrado com "Pode tirar o militar do Adm do expediente"). As duas coisas ou nenhuma.
 */
export const ResolverChoque = z.union([z.object({ alocacaoId: Id }), z.object({ expediente: z.literal(true) })]);
export type ResolverChoque = z.infer<typeof ResolverChoque>;

/** O motivo de alterar o passado de uma escala com prévia lançada (mínimo de 10 letras; a API confere e responde 400 no campo `justificativa`). Fora disso é ignorado. */
export const Justificativa = z.string().trim().optional();

/** Escalar um militar numa vaga: o turno diz serviço e horário; guarnição e função dizem a vaga (ambas nulas = sem posto). */
export const NovaAlocacao = z.object({
  militarId: Id,
  data: Data,
  turnoId: Id,
  guarnicaoId: Id.nullable(),
  funcaoId: Id.nullable(),
  resolverChoque: ResolverChoque.optional(),
  /** O painel do dia da Grade (6.70) escala quem está afastado, depois de mostrar o aviso: o afastamento deixa de recusar; todas as outras regras continuam. */
  mesmoAfastado: z.boolean().optional(),
  justificativa: Justificativa,
});
export type NovaAlocacao = z.infer<typeof NovaAlocacao>;

/** Acumular: o militar de uma alocação ocupa também esta vaga (a alocação vem na rota). */
export const NovoAcumulo = z.object({ guarnicaoId: Id, funcaoId: Id, justificativa: Justificativa });
export type NovoAcumulo = z.infer<typeof NovoAcumulo>;

/** A cota de saldo do militar do Adm no mês (6.38): quantos Saldos ele tem (em qualquer escala) e o total do parâmetro "Saldos por militar do Adm". `feitos` pode passar de `total`. */
export type SaldosDoMes = { feitos: number; total: number };

export type OcupanteDaVaga = {
  alocacaoId: string;
  /** null = a vaga original da alocação; senão, o id do acúmulo */
  acumuloId: string | null;
  militarId: string;
  posto: string;
  nomeGuerra: string;
  matricula: string;
  /** a CNH de quem ocupa: a tela acende as vagas onde ele cabe (6.76) */
  motorista: boolean;
  cnh: CategoriaCnh[];
  servico: { id: string; nome: string; cor: string };
  letra: LetraTurno;
  /** só no ocupante de Saldo (do Adm): a cota do mês ao lado da etiqueta do Saldo */
  saldos?: SaldosDoMes;
  /** só em quem está em "sem posto" mas com uma vaga gravada que nenhum cartão da faixa mostra (a guarnição saiu do vínculo ou da composição do mês): a posição que o servidor confere ao mover (6.76) */
  posicaoGravada?: { guarnicaoId: string; funcaoId: string };
  /** as outras vagas do mesmo militar na faixa: "Chefe ABT" (função e guarnição) ou só o nome da guarnição quando ela tem uma função só */
  acumulaCom: string[];
  /** o serviço está numa permuta autorizada (6.97): o número dela e quem o deixou (o ocupante é quem entrou); sem permuta, o campo nem vai */
  permuta?: { numero: string; deixou: { posto: string; nomeGuerra: string } };
  /** 6.175: o nome do tipo do afastamento que cobre o dia da alocação ("Curso"): o serviço mantido na vaga leva essa marca; sem afastamento, o campo nem vai */
  afastamento?: string;
};

/** O motivo de quem saiu ou manteve o serviço num afastamento: o nome do tipo do afastamento entre parênteses ("(Curso)"). É o único lugar que monta esse texto (6.181). */
export const motivoDoAfastamento = (tipo: string): string => `(${tipo})`;

/** O nome com o tipo do afastamento entre parênteses ("3º Sgt FULANA (Curso)"), para o serviço mantido num afastamento (6.175.1); sem tipo, o nome como veio. */
export const nomeComAfastamento = (nome: string, afastamento?: string): string => (afastamento ? `${nome} ${motivoDoAfastamento(afastamento)}` : nome);

export type FuncaoNoCard = {
  funcaoId: string;
  funcao: string;
  minimo: number;
  /** nulo: a função sem limite (6.134) */
  maximo: number | null;
  cnhExigida: CategoriaCnh | null;
  ocupantes: OcupanteDaVaga[];
};

export type CardDaGuarnicao = {
  guarnicaoId: string;
  nome: string;
  viatura: string | null;
  prioridade: number | null;
  funcoes: FuncaoNoCard[];
  /** toda função com pelo menos o mínimo */
  completa: boolean;
  /** frases como "Falta 1 Motorista (CNH D)" */
  faltam: string[];
};

export type FaixaDoDia = {
  inicio: string;
  fim: string;
  /** atravessa a meia-noite ou começa às 18h ou depois */
  noturna: boolean;
  /** `cor`: a cor cadastrada do serviço (a etiqueta no título do turno) */
  turnos: { turnoId: string; servicoId: string; servico: string; cor: string; letra: LetraTurno }[];
  guarnicoes: CardDaGuarnicao[];
  semPosto: OcupanteDaVaga[];
  removidos: { remocaoId: string; militarId: string; nomeGuerra: string; servico: string }[];
};

/** Um serviço PJES ou diária com meta neste dia (6.72) que ainda tem menos escalados do que o mínimo da meta. Só avisa: não impede fechar a escala. */
export type MetaAbaixo = { servico: string; minimo: number; escalados: number };

export type DiaDaEscala = {
  data: string;
  /** 0 = domingo */
  diaDaSemana: number;
  feriado: string | null;
  faixas: FaixaDoDia[];
  obrigatoriasVazias: number;
  /** as metas da cota (dos serviços desta escala) que o dia ainda não cumpriu; vazio quando não há meta ou todas foram cumpridas */
  metasAbaixo: MetaAbaixo[];
};

/** A resposta de remover da vaga: a escala do mês e o id da remoção que ficou (o "Desfazer" do aviso usa). */
export type RemocaoFeita = EscalaDoMes & { remocaoId: string };

/**
 * O que escalar à mão devolve: a escala do mês, o id da alocação (6.84), `movida` (6.198: ela já existia no turno sem guarnição e foi para a vaga, em vez de ser criada) e, sem travar, o aviso de quem
 * é mais antigo que o adjunto de dia (6.163).
 */
export type AlocacaoCriada = EscalaDoMes & { alocacaoId?: string; movida: boolean; aviso?: string };
/**
 * A resposta de escalar resolvendo um choque: o que o "Desfazer" precisa (a alocação daqui e a remoção de lá; `remocaoId` nulo quando só se passou por cima do expediente). `movida` (6.199): a alocação
 * já existia no turno sem guarnição e foi para esta vaga; o "Desfazer" a devolve ao turno. Nula: ela foi criada, e o "Desfazer" a apaga.
 */
export type AlocacaoResolvida = EscalaDoMes & { desfazer: { alocacaoId: string; remocaoId: string | null; movida: { guarnicaoId: string; funcaoId: string } | null }; aviso?: string };

/** "Desfazer" a resolução: tira a alocação nova (ou, com `movida`, devolve ao turno sem função a que foi movida daquela vaga) e devolve a de lá. */
export const DesfazerResolucao = z.object({ alocacaoId: Id, remocaoId: Id.nullable(), movida: z.object({ guarnicaoId: Id, funcaoId: Id }).nullish(), justificativa: Justificativa });
export type DesfazerResolucao = z.infer<typeof DesfazerResolucao>;

export type EscalaDoMes = {
  escalaId: string;
  /** 6.98.4: a unidade do mês (a dona da escala, ou uma abaixo dela que a lança com os próprios militares) */
  unidadeId: string;
  nome: string;
  mes: string;
  dias: DiaDaEscala[];
  /** 6.258 (item 204): as datas (AAAA-MM-DD) que a tela esconde: as metas dos dias fecham a cota toda do mês e o dia não tem meta nem ninguém escalado; vazio (ou ausente) quando nada some */
  diasForaDaCota?: string[];
  resumo: { preenchidas: number; obrigatorias: number; obrigatoriasVazias: number };
  /** o estado da escala neste mês (7.3.1): rascunho, prévia, publicada, retificada ou remessada, e se está em retificação */
  estado: EstadoDoMes;
  /** quem pede é gestor ou administrador da unidade: só esses publicam e republicam */
  podePublicar: boolean;
  /** quem pede é gestor ou administrador da unidade: só esses alteram um turno que já começou, numa escala que não é rascunho */
  podeAlterarPassado: boolean;
  /** 6.182: só nas escalas com pré-escala (a dos oficiais não tem): quantos serviços a pré-escala pôs no mês e se dá para zerar (com o motivo, quando não); quem monta usa para os botões */
  preEscala?: { gerados: number; zerar: { pode: true } | { pode: false; motivo: string } };
  /** o cadastro do documento da escala (6.160): o título, os militares e os dias; só a leitura da Visualização o traz, e a escala aberta obedece a ele */
  documento?: DocumentoDaEscala;
  /** 6.273: a remessa do mês (o botão, o prazo e o SEI); nula no rascunho e na prévia */
  remessa?: RemessaDoMes | null;
};

/**
 * A remessa de um mês já terminado (6.273). `liberaEm` (ISO, UTC): quando o botão liga (o fim do último turno do mês); `prazo` ('aaaa-mm-dd'): o dia-limite no mês seguinte, só aviso; `sei`, `em` e `por`:
 * da remessa viva (nulos sem ela). `podeRemessar`: gestor ou administrador da unidade do mês; `podeDesfazer`: só o administrador.
 */
export type RemessaDoMes = { liberaEm: string; prazo: string; sei: string | null; em: string | null; por: string | null; podeRemessar: boolean; podeDesfazer: boolean };
/** O número do processo no SEI: aparado, e o vazio vira nulo. */
export const SeiDaRemessa = z.string().trim().max(60).transform((s) => (s === '' ? null : s)).nullable();
export const PedidoDeRemessa = z.object({ sei: SeiDaRemessa.optional() });
export type PedidoDeRemessa = z.infer<typeof PedidoDeRemessa>;
export const PedidoDoSeiDaRemessa = z.object({ sei: SeiDaRemessa });
export type PedidoDoSeiDaRemessa = z.infer<typeof PedidoDoSeiDaRemessa>;
export const PedidoDeDesfazerRemessa = z.object({ justificativa: z.string() });
export type PedidoDeDesfazerRemessa = z.infer<typeof PedidoDeDesfazerRemessa>;
/** O resumo da confirmação da remessa (6.273): o que o mês tem, e se a escala está em retificação. */
export type ResumoDaRemessa = { servicos: number; dias: number; permutas: number; alteracoes: number; emRetificacao: boolean };

/** A faixa tem escalado: alguém numa função de uma guarnição, ou no turno sem posto. */
const faixaComEscalado = (f: FaixaDoDia) => f.semPosto.length > 0 || f.guarnicoes.some((g) => g.funcoes.some((fn) => fn.ocupantes.length > 0));

/**
 * Os dias que a escala aberta mostra (e o documento, na 6.161), pela regra "Dias no documento" do cadastro (6.160): com "todos", a lista igual; com "com_escalados", o dia sem escalado some e,
 * no dia que fica, a faixa sem ninguém também. A faixa só com quem está no turno sem posto conta como faixa com serviço.
 */
export function diasDoDocumento(dias: DiaDaEscala[], regra: z.infer<typeof DiasDoc>): DiaDaEscala[] {
  if (regra === 'todos') return dias;
  return dias.flatMap((d) => {
    const faixas = d.faixas.filter(faixaComEscalado);
    return faixas.length ? [{ ...d, faixas }] : [];
  });
}

/** "Título no documento", "Militares no documento" e "Dias no documento" do cadastro da escala (6.160). */
export type DocumentoDaEscala = { titulo: string; militares: z.infer<typeof MilitaresDoc>; dias: z.infer<typeof DiasDoc> };

/** Os cinco estados da escala de um mês: sem linha no banco é rascunho (só quem monta a escala vê). */
export const EstadoDaEscala = z.enum(['rascunho', 'previa', 'publicada', 'retificada', 'remessada']);
export type EstadoDaEscala = z.infer<typeof EstadoDaEscala>;
/** `emRetificacao`: só verdadeiro em publicada ou retificada ("Escala em retificação"); `em` e `por` (ex.: "SD FULANO") são da última passagem de estado, nulos no rascunho. */
export type EstadoDoMes = { estado: EstadoDaEscala; emRetificacao: boolean; em: string | null; por: string | null };

/** 6.286: os tipos extras (os serviços que a Grade conta à parte): PJES e Diária */
export type TipoExtra = 'pjes' | 'diaria';
/**
 * 6.282 e 6.286: quantos PJES (`pjes`) e quantas diárias (`diaria`) o candidato já tirou no mês, em qualquer escala e unidade, como a linha da Grade. Um tipo vem só se a faixa tem um turno dele (e vale 0 quando
 * ele não tirou nenhum). A barra do cartão é a do tipo do serviço da escolha (`servicos[].tipoExtra`).
 */
export type ExtrasDoMes = { pjes?: number; diaria?: number };

export type Candidato = {
  militarId: string;
  posto: string;
  nomeGuerra: string;
  matricula: string;
  equipe: string | null;
  jornada: 'pronto' | 'adm';
  /** só em quem é do alcance da competência Escalas (6.95): a lotação dele pelo rótulo da 6.92 ("SPR / 2º GB") */
  unidade?: string;
  /** só no militar do Adm: a cota de saldo do mês, a barra na frente da matrícula */
  saldos?: SaldosDoMes;
  /** 6.282 e 6.286: os PJES e as diárias do mês nos tipos extras da faixa: a barra no lugar do "Escolher", do tipo do serviço escolhido; quem tirou menos vem primeiro só quando a faixa é toda de um tipo extra */
  extrasDoMes?: ExtrasDoMes;
  /** a pré-escala o pôs no turno sem guarnição (6.40): escolhê-lo para a vaga MOVE a alocação dele (`alocacaoId`) para ela, em vez de criar outra */
  noTurno?: { alocacaoId: string };
  /** só em quem vem pelo vínculo externo (6.33): o grupo "Externos" do Escolher militar (6.174) */
  externo?: true;
  /** só em quem não marcou o voluntariado neste horário, numa vaga de serviço que considera o voluntariado (6.174): `servicos` traz os serviços em que só falta isso; sem o campo, marcou (ou o serviço não considera) */
  voluntario?: false;
  /** serviços da escala em que ele pode entrar nesta faixa, na ordem da escala */
  servicos: { servicoId: string; turnoId: string; nome: string; /** a cor do cadastro do serviço (6.260): a etiqueta na placa */ cor?: string; /** 6.286: só quando o serviço é PJES ou Diária: a barra do cartão é a desse tipo */ tipoExtra?: TipoExtra }[];
  /**
   * Só em quem já é livre em algum serviço (`servicos`) e tem também turnos em que só falta o voluntariado (6.221): o militar do Pronto, que não considera o voluntariado, e o JES, que considera. Com a chave
   * "Marcaram o voluntariado" desmarcada, a tela o mostra também nesses (o JES com "Escalar mesmo assim"); com ela marcada, vale só `servicos`. Sem o campo, não há esses turnos.
   */
  servicosSemVoluntariado?: { servicoId: string; turnoId: string; nome: string; cor?: string; tipoExtra?: TipoExtra }[];
};

/**
 * As recusas do descanso depois do PJES (RN-24, 6.108): o ordinário (ou outro PJES não colado) que começa a menos de 12h do fim de um PJES, e os PJES colados que passam de 24h. Os horários
 * não se cruzam, e por isso a frase não é "Choque de horário". São frases fixas porque também são a chave com que a API agrupa e conta os motivos, e a tela as lê em frase corrida.
 */
export const MSG_DESCANSO_DO_PJES = 'Menos de 12h de descanso depois do PJES';
export const MSG_BLOCO_DE_PJES = 'PJES seguidos passam de 24h';

/**
 * O aviso, sem travar, de que o militar escalado no dia é praça mais antiga que o adjunto de dia (6.163, RN-139). `funcao` é o nome cadastrado da função do adjunto (na SB, "Graduado de dia"):
 * a frase nunca diz "adjunto" fixo. `militar` e `adjunto` vêm com o posto ("CB Lima").
 */
export const avisoMaisAntigoQueOAdjunto = (militar: string, funcao: string, adjunto: string): string => `${militar} é mais antigo que o ${funcao.toLowerCase()} (${adjunto}).`;
/** A pré-escala sem a função do adjunto nas Configurações da escala (nem na unidade nem nas de cima): ninguém é posto nela (6.163). */
export const SEM_FUNCAO_DO_ADJUNTO = 'Sem a função do adjunto de dia nas Configurações da escala: ninguém foi posto nela.';
/** A pré-escala com a função cadastrada, mas sem nenhuma guarnição da escala que a tenha na composição: ninguém é posto nela (6.163). */
export const nenhumaGuarnicaoComAFuncao = (funcao: string): string => `Nenhuma guarnição desta escala tem a função ${funcao.toLowerCase()}: ninguém foi posto nela.`;
/** Os dias em que a vaga do adjunto, coberta pela guarnição, ainda ficou vazia depois da pré-escala: ninguém do Pronto no turno, ou ninguém que caiba nela (6.163). */
export const vagaDoAdjuntoVazia = (dias: number, funcao: string): string => `Em ${dias} ${dias === 1 ? 'dia' : 'dias'} a vaga do ${funcao.toLowerCase()} ficou vazia.`;

/**
 * O que choca com a vaga (6.38). `alocacao`: o serviço em que o militar já está (a escala e a unidade dele); `expediente`: o militar está de expediente no dia.
 * `podeResolver`: quem pede pode "tirar de lá e escalar aqui" (alocação: pode escalar na escala de lá, que é da unidade de quem escala ou de uma de baixo;
 * expediente: o serviço da vaga pode tirar o militar do expediente e quem pede tem poder na lotação dele).
 */
export type ChoqueDoCandidato =
  // `descanso` (6.108): nenhum horário se cruza; falta o descanso de 12h depois do PJES (`descanso`) ou os PJES colados passam de 24h (`bloco`). Não é sobreposição
  | { tipo: 'alocacao'; alocacaoId: string; servico: string; data: string; inicio: string; fim: string; escala: string; unidadeSigla: string; podeResolver: boolean; descanso?: 'descanso' | 'bloco' }
  | { tipo: 'expediente'; data: string; podeResolver: boolean };

/** Quem só não pode porque choca: cada serviço da faixa em que o choque acontece traz o seu choque (o Saldo pode tirar do expediente; o Pronto, não). */
export type CandidatoEmChoque = Omit<Candidato, 'servicos'> & { servicos: { servicoId: string; turnoId: string; nome: string; cor?: string; tipoExtra?: TipoExtra; choque: ChoqueDoCandidato }[] };

export type Candidatos = {
  aptos: Candidato[];
  /** estão em choque com a vaga (outro serviço no mesmo horário, ou o expediente): aparecem com o que choca e, quando dá, o botão de resolver */
  emChoque: CandidatoEmChoque[];
  fora: { motivo: string; quantidade: number }[];
  /** já escalados nesta faixa, com guarnição e função, que cumprem os requisitos desta vaga; `vaga` = a vaga que já ocupam; `voluntario: false`: não marcaram o horário (6.174) */
  acumular: { alocacaoId: string; militarId: string; posto: string; nomeGuerra: string; matricula: string; vaga: string; voluntario?: false; extrasDoMes?: ExtrasDoMes; /** 6.286: o tipo do turno da alocação que ele já tem na faixa (é nela que acumula): a barra do Acumulando */ tipoExtra?: TipoExtra }[];
  /** algum serviço da faixa considera o voluntariado (6.174): a tela mostra a chave "Marcaram o voluntariado neste horário"; sem o campo, não há chave e todos aparecem. Quem não marcou vem com `voluntario: false` nos quatro grupos (RN-48). */
  consideraVoluntariado?: true;
};

/**
 * Trocar uma alocação: pôr um militar livre no lugar (com o turno escolhido, da mesma faixa), trocar de lugar com quem já está escalado no dia, ou mudar o próprio militar
 * de função, para outra vaga livre do mesmo turno (`paraVaga`, 6.74).
 */
export const Troca = z.union([
  // 6.174.1: o escolhido está em choque (outro serviço no horário, ou o expediente): sai de lá e entra aqui, numa transação só. Vem ANTES da forma curta: o zod tenta na ordem, e a forma curta
  // aceitaria o corpo jogando fora o `resolverChoque`
  z.object({ militarId: Id, turnoId: Id, resolverChoque: ResolverChoque, justificativa: Justificativa }),
  // `resolverChoque: z.never().optional()`: um `resolverChoque` malformado é recusado (400), em vez de a troca virar "por um livre" sem ele
  z.object({ militarId: Id, turnoId: Id, resolverChoque: z.never().optional(), justificativa: Justificativa }),
  // 6.174.1: o escolhido já está noutra vaga do mesmo turno: quem está na vaga sai e ele acumula a vaga
  z.object({ acumularEm: Id, justificativa: Justificativa }),
  z.object({ comAlocacaoId: Id, justificativa: Justificativa }),
  z.object({ paraVaga: z.object({ guarnicaoId: Id, funcaoId: Id }), justificativa: Justificativa }),
]);
export type Troca = z.infer<typeof Troca>;

/** Uma vaga do turno: a guarnição e a função (6.76). */
export const VagaDoMovimento = z.object({ guarnicaoId: Id, funcaoId: Id });
/**
 * Um movimento no turno (6.76): a alocação vai de `de` para `para`; nulo é "sem função, no mesmo turno". `de` é a posição que a tela viu: se a de agora for outra, a escala mudou
 * enquanto a pessoa mexia (409).
 */
export const Movimento = z
  .object({ alocacaoId: Id, de: VagaDoMovimento.nullable(), para: VagaDoMovimento.nullable() })
  .refine((m) => JSON.stringify(m.de) !== JSON.stringify(m.para), 'Nada para mover.');
/** O máximo de movimentos num pedido (6.267): a troca de dois blocos emendados leva um movimento por turno de cada lado (4 + 4). */
export const MAX_MOVIMENTOS = 8;
/** O máximo de turnos de um trecho que emenda (6.99): quem emenda mais turnos do que isso não se pega, e a dica manda mover um turno por vez. */
export const MAX_TURNOS_DO_TRECHO = 4;
/** A troca de dois blocos emendados só vale se os dois ocupam os mesmos turnos (6.267): a tela e o servidor dizem a mesma frase. */
export const MSG_BLOCO_DIFERENTE = 'Ele não ocupa o mesmo bloco; tire-o da vaga antes.';
/**
 * De um a oito movimentos, numa operação só: a troca de dois é uma operação, e quem emenda turnos (6.97) leva um movimento por alocação dele, na troca de blocos (6.267) dos dois lados.
 * O Desfazer manda os mesmos movimentos com `de` e `para` trocados.
 */
export const Movimentos = z
  .object({ movimentos: z.array(Movimento).min(1).max(MAX_MOVIMENTOS), justificativa: Justificativa })
  .refine((d) => new Set(d.movimentos.map((m) => m.alocacaoId)).size === d.movimentos.length, 'Cada militar entra uma vez só.');
export type Movimento = z.infer<typeof Movimento>;
export type Movimentos = z.infer<typeof Movimentos>;

/** Um militar já escalado no dia, com onde ele está ("Ordinário, 20h–08h, Motorista do ABT"); `permuta` quando os dois serviços são ordinários. */
export type EscaladoNoDia = {
  militarId: string;
  posto: string;
  nomeGuerra: string;
  matricula: string;
  alocacoes: { alocacaoId: string; onde: string; permuta: boolean }[];
};

/** Uma vaga livre do mesmo turno, onde o militar da alocação cabe: "Motorista do ABT". */
export type VagaDoTurno = { guarnicaoId: string; guarnicao: string; funcaoId: string; funcao: string };

/** `vagas`: as vagas livres do mesmo turno onde o militar cabe (6.74), sem a que ele já ocupa; vazia no expediente lançado, que não tem escala. */
export type OpcoesDeTroca = { livres: Candidatos; escalados: EscaladoNoDia[]; vagas: VagaDoTurno[] };

/** As escalas mexidas pela troca: a tela busca de novo o que depende delas. */
export type ResultadoDaTroca = { escalas: { escalaId: string; mes: string }[] };

// 6.84: escalar e remover em lote na Grade geral.
/**
 * A célula de um militar num dia, para o serviço e o turno do lote: `motivo` nulo quer dizer livre; senão é a frase de por que a célula trava (só no lote).
 * `motivoSemVoluntariado` (6.187) só vem quando o motivo é o do voluntariado: o que sobra sem ele (a vaga cheia ou a cota), ou null se a célula ficaria livre.
 */
export type CelulaDoLote = {
  militarId: string; data: string; motivo: string | null; motivoSemVoluntariado?: string | null;
  /** 6.196: está neste turno sem guarnição: o clique numa vaga move esta alocação (sem gastar cota), em vez de escalar de novo */
  moverAlocacaoId?: string;
  /** 6.196: só no mapa sem vaga, para o "escolher a cada clique": o que trava o movimento (os mesmos campos da célula) e as vagas do dia em que ele cabe; sem nenhuma, o motivo diz por quê (6.198) */
  aoEscolher?: MovimentoDoLote;
};
export type MovimentoDoLote = { motivo: string | null; motivoSemVoluntariado?: string | null; vagas: VagaDoLote[] };
/** Uma vaga de função que o lote pode escolher antes dos cliques (6.187): "Motorista, ABT". */
export type VagaDoLote = { guarnicaoId: string; funcaoId: string; rotulo: string };
/** O mapa do lote no mês: uma célula por militar e dia, a cota do serviço (só PJES e diária com cota cadastrada) com o que já foi escalado, e as vagas das guarnições do turno. */
export type MapaDoLote = {
  turnoId: string;
  servico: string;
  /** `fraseEsgotada` (6.279): a frase da cota do mês esgotada, a mesma da recusa ao escalar: a tela trava as células livres com ela quando a conta local mostra que a cota acabou, sem reler o mapa */
  cota: { quantidade: number; usadas: number; fraseEsgotada: string } | null;
  celulas: CelulaDoLote[];
  vagas: VagaDoLote[];
  /** 6.279: só quando o pedido trouxe a vaga (guarnição e função): o máximo da função (nulo: sem limite) e quantos já a ocupam em cada dia do mês (só os dias com algum ocupante, 'aaaa-mm-dd'): a tela acerta a vaga cheia a cada clique */
  vaga?: { maximo: number | null; ocupados: Record<string, number> };
};

/** Desfazer uma escalada do lote: a vaga é a que a tela escalou (a API confere que a alocação continua nela). */
export const DesfazerEscalada = z.object({ guarnicaoId: Id.nullable(), funcaoId: Id.nullable(), justificativa: Justificativa });
export type DesfazerEscalada = z.infer<typeof DesfazerEscalada>;

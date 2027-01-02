// O registro de ocorrências do 2º GB (6.210; docs/ideias/ocorrencias.md). Entradas e saídas das rotas `/api/ocorrencias…` e `/api/empenhos…`.
// Os instantes vão em ISO com fuso ('2027-03-10T15:04:00Z' ou '-03:00'); o dia de serviço é 'aaaa-mm-dd' (das 08h às 08h, Recife).
//
// Rotas (todas pedem sessão; o "quem vê" e o "quem edita" valem em cada uma):
//   GET    /ocorrencias/catalogos                      -> CatalogosDeOcorrencias
//   GET    /ocorrencias/servico?dia=aaaa-mm-dd         -> ServicoDeOcorrencias (sem `dia`, o de agora)
//   POST   /ocorrencias                    NovaOcorrencia           -> Ocorrencia (201)
//   PATCH  /ocorrencias/:id                AlteracaoDaOcorrencia    -> Ocorrencia
//   POST   /ocorrencias/:id/andamentos     NovoAndamento            -> Ocorrencia
//   POST   /ocorrencias/:id/finalizar      FinalizacaoDaOcorrencia  -> Ocorrencia (na finalizada, corrige o encerramento)
//   POST   /ocorrencias/:id/reabrir                                 -> Ocorrencia
//   GET    /ocorrencias/:id/mensagem                                -> MensagemDaOcorrencia (anulada: 409)
//   POST   /ocorrencias/:id/empenhos       NovoEmpenho              -> Ocorrencia (201)
//   POST   /empenhos/:id/horarios          NovoHorario              -> Ocorrencia
//   DELETE /empenhos/:id/horarios/:horario  (o "Desfazer": só o último) -> Ocorrencia
//   PUT    /empenhos/:id/militares         MilitaresDoEmpenho       -> Ocorrencia
//   POST   /guarnicoes/:id/baixa           BaixaDaGuarnicao         -> { id }
//   POST   /guarnicoes/:id/voltou          VoltaDaGuarnicao (opcional) -> { id }
//   POST   /ocorrencias/despacho/assumir                            -> ServicoDeOcorrencias['eu']
// As gravações levam, se a pessoa estava sem sinal, o cabeçalho `X-Chave-Do-Pedido` (um uuid): a repetição de uma chave já gravada responde 200 `{ repetido: true }`, sem gravar de novo (6.210.5). A ocorrência, o andamento e o empenho aceitam o `id` gerado no aparelho.
// Recusas: 400 com `erro` (e `campos` no formulário), 403 sem acesso, 404 não existe, 409 estado que não permite.
import { z } from 'zod';
import { Id } from './comum.ts';

/** O cabeçalho com a chave do pedido, para a API gravar uma vez só (a fila sem sinal, 6.210.5). */
export const CABECALHO_DA_CHAVE = 'x-chave-do-pedido';

const Instante = z.iso.datetime({ offset: true, error: 'Informe a data e a hora.' });
/** Texto livre: sem espaços nas pontas, vazio vira null. */
const Texto = (max: number) => z.string().trim().max(max, `Use no máximo ${max} caracteres.`).nullable().transform((t) => t || null);

export const ESTADOS_DA_OCORRENCIA = ['acionada', 'em_andamento', 'finalizada'] as const;
export type EstadoDaOcorrencia = (typeof ESTADOS_DA_OCORRENCIA)[number];
/** Os horários da guarnição, na ordem (os mesmos do domínio). O "acionada" é o próprio empenho. */
export const HORARIOS_DA_GUARNICAO = ['saiu_do_quartel', 'chegou_ao_local', 'saiu_do_local', 'chegou_ao_hospital', 'saiu_do_hospital', 'chegou_no_zero'] as const;
export type HorarioDaGuarnicao = (typeof HORARIOS_DA_GUARNICAO)[number];
export const CONTA_NO_MAPA = ['pela_natureza', 'linha_propria', 'nao_conta'] as const;
export type ContaNoMapa = (typeof CONTA_NO_MAPA)[number];

export const MSG_SO_QUEM_DESPACHA = 'Só quem está despachando registra ocorrências.';
export const MSG_SEM_ACESSO_A_OCORRENCIA = 'Você não tem acesso a esta ocorrência.';

// ---- o acionamento ----
const Acionamento = {
  unidadeId: Id,
  codigoIbge: z.string().regex(/^\d{7}$/, 'Escolha o município.'),
  naturezaId: Id,
  grupoId: Id.nullable(),
  subgrupoId: Id.nullable(),
  outro: Texto(200),
  acionadaEm: Instante,
  endereco: Texto(300),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  relato: Texto(2000),
  origemDoChamado: Texto(200),
  protocoloExterno: Texto(100),
  numeroDeVitimas: z.number().int().min(0).max(10000).nullable(),
  estadoDasVitimas: Texto(2000),
  oficialAcionado: z.boolean().nullable(),
};
/** No acionamento bastam a SB, o município e a natureza; sem `acionadaEm`, vale agora. */
export const NovaOcorrencia = z.object({ ...Acionamento, id: Id }).partial().required({ unidadeId: true, codigoIbge: true, naturezaId: true });
export type NovaOcorrencia = z.input<typeof NovaOcorrencia>;
/** Corrigir o acionamento: só o que vier é mudado. */
export const AlteracaoDaOcorrencia = z.object(Acionamento).partial();
export type AlteracaoDaOcorrencia = z.input<typeof AlteracaoDaOcorrencia>;

// ---- o andamento e o encerramento ----
export const NovoAndamento = z
  .object({ id: Id, quando: Instante, situacao: Texto(2000), acoes: Texto(2000), riscos: Texto(2000), precisaReforco: z.boolean().nullable(), apoio: Texto(500), previsao: Texto(500) })
  .partial()
  .required({ quando: true })
  .refine((a) => [a.situacao, a.acoes, a.riscos, a.apoio, a.previsao].some(Boolean) || a.precisaReforco != null, 'Escreva o andamento.');
export type NovoAndamento = z.input<typeof NovoAndamento>;

export const FinalizacaoDaOcorrencia = z
  .object({
    motivoId: Id,
    encerradaEm: Instante,
    // a classificação pode mudar depois que a guarnição chega: o que vier é gravado
    naturezaId: Id,
    grupoId: Id.nullable(),
    subgrupoId: Id.nullable(),
    outro: Texto(200),
    resumoFinal: Texto(4000),
    danosMateriais: Texto(2000),
    houveApoio: z.boolean().nullable(),
    apoioQuais: Texto(500),
    causaProvavel: Texto(2000),
    situacaoDoLocal: Texto(2000),
    avcb: z.enum(['sim', 'nao', 'nao_se_aplica']).nullable(),
    areaAtingida: z.number().positive('A área é maior que zero.').max(1e9).nullable(),
    areaUnidade: z.enum(['m2', 'ha']).nullable(),
  })
  .partial()
  .required({ motivoId: true, encerradaEm: true });
export type FinalizacaoDaOcorrencia = z.input<typeof FinalizacaoDaOcorrencia>;

// ---- as guarnições ----
export const NovoEmpenho = z.object({
  /** O id gerado no aparelho, para a fila sem sinal empenhar e marcar horários numa ocorrência criada sem sinal. */
  id: Id.optional(),
  modeloId: Id,
  /** 9.1.2: a guarnição empenhada (ABS - SEDE, do modelo ABS). Sem ela o banco põe a da unidade que tinha o modelo alocado no dia; a escolha pela guarnição vem na 9.1.5. */
  guarnicaoId: Id.optional(),
  /** A guarnição voltando de outra ocorrência: o empenho que fica sem "chegou no zero", marcado "desviada para…". */
  desviarDe: Id.nullable().optional(),
  empenhadaEm: Instante.optional(),
});
export type NovoEmpenho = z.input<typeof NovoEmpenho>;
export const NovoHorario = z.object({ horario: z.enum(HORARIOS_DA_GUARNICAO), em: Instante });
export type NovoHorario = z.input<typeof NovoHorario>;
export const MilitaresDoEmpenho = z.object({ militares: z.array(z.object({ militarId: Id, funcaoId: Id.nullable() })).max(30) });
export type MilitaresDoEmpenho = z.input<typeof MilitaresDoEmpenho>;
export const BaixaDaGuarnicao = z.object({ /** A hora do toque (a fila sem sinal): sem ela, vale a do servidor. */ em: Instante.optional(), motivo: z.string().trim().min(1, 'Diga o motivo.').max(300, 'Use no máximo 300 caracteres.'), previsaoDeVolta: Instante.nullable().optional() });
export type BaixaDaGuarnicao = z.input<typeof BaixaDaGuarnicao>;
/** A volta ao serviço: o corpo é opcional, e a hora do toque (a fila sem sinal) vale no lugar da do servidor. */
export const VoltaDaGuarnicao = z.object({ em: Instante.optional() });
export type VoltaDaGuarnicao = z.input<typeof VoltaDaGuarnicao>;

// ---- as saídas ----
export type Nomeado = { id: string; nome: string };
export type AndamentoDaOcorrencia = {
  id: string; quando: string; registradoPor: string; situacao: string | null; acoes: string | null; riscos: string | null; precisaReforco: boolean | null; apoio: string | null; previsao: string | null;
};
export type MilitarNoEmpenho = { militarId: string; nome: string; funcaoId: string | null; funcao: string | null; chefe: boolean };
export type GuarnicaoResumo = { id: string; nome: string; unidadeId: string; unidadeSigla: string; viatura: string | null; tipoViatura: string | null; telefoneFuncional: string | null };
export type EmpenhoDaOcorrencia = {
  id: string;
  guarnicao: GuarnicaoResumo;
  empenhadaEm: string;
  tempos: Record<HorarioDaGuarnicao, string | null>;
  /** Os horários que os botões oferecem agora (dois depois de "saiu do local"). */
  proximos: HorarioDaGuarnicao[];
  desviadaPara: { ocorrenciaId: string; natureza: string } | null;
  militares: MilitarNoEmpenho[];
  /** Quem abre a tela marca os horários deste empenho / ajusta quem estava nele. */
  podeMarcar: boolean;
  podeAjustar: boolean;
};
export type EncerramentoDaOcorrencia = {
  encerradaEm: string; motivo: Nomeado & { contaNoMapa: ContaNoMapa }; resumoFinal: string | null; danosMateriais: string | null; houveApoio: boolean | null; apoioQuais: string | null;
  causaProvavel: string | null; situacaoDoLocal: string | null; avcb: 'sim' | 'nao' | 'nao_se_aplica' | null; areaAtingida: number | null; areaUnidade: 'm2' | 'ha' | null; finalizadaPor: string | null;
};
export type Ocorrencia = {
  id: string;
  unidade: { id: string; sigla: string };
  municipio: { codigoIbge: string; nome: string };
  natureza: Nomeado;
  grupo: Nomeado | null;
  subgrupo: (Nomeado & { pedeArea: boolean }) | null;
  outro: string | null;
  estado: EstadoDaOcorrencia;
  acionadaEm: string;
  diaDeServico: string;
  turnoDoMapa: 1 | 2;
  endereco: string | null;
  latitude: number | null;
  longitude: number | null;
  relato: string | null;
  origemDoChamado: string | null;
  protocoloExterno: string | null;
  numeroDeVitimas: number | null;
  estadoDasVitimas: string | null;
  /** Quem só lê por estar numa guarnição de serviço não recebe o número nem o estado das vítimas: os dois vêm nulos e esta marca diz por quê. */
  vitimasOmitidas: boolean;
  oficialAcionado: boolean | null;
  registradaPor: string;
  /** Nulo na aberta. Na reaberta também: o encerramento anterior volta no formulário de finalizar por `encerramentoAnterior`. */
  encerramento: EncerramentoDaOcorrencia | null;
  encerramentoAnterior: EncerramentoDaOcorrencia | null;
  andamentos: AndamentoDaOcorrencia[];
  empenhos: EmpenhoDaOcorrencia[];
  /** O que quem abre a tela pode fazer nesta ocorrência. */
  pode: { acionamento: boolean; andamento: boolean; encerramento: boolean; reabrir: boolean; anular: boolean; empenhar: boolean };
  atualizadoEm: string;
};

export type SituacaoNoPainel =
  | { tipo: 'disponivel' }
  | { tipo: 'empenhada'; ocorrenciaId: string; natureza: string; fase: HorarioDaGuarnicao | 'empenhada'; desde: string }
  | { tipo: 'indisponivel'; motivo: string };
export type GuarnicaoDoDia = GuarnicaoResumo & {
  /** Quem está escalado nela agora, pela escala. */
  escalados: MilitarNoEmpenho[];
  situacao: SituacaoNoPainel;
  baixa: { motivo: string; desde: string; previsaoDeVolta: string | null } | null;
  /** O empenho aberto, para o desvio e os botões dos horários. */
  empenhoAbertoId: string | null;
  podeBaixar: boolean;
};
export type ServicoDeOcorrencias = {
  dia: string;
  ocorrencias: Ocorrencia[];
  guarnicoes: GuarnicaoDoDia[];
  /** Muda quando algo muda: a tela relê de tempos em tempos e compara. */
  versao: string;
  /** A marca do dia (6.216): a tela a devolve em `?marca=` na releitura; se nada mudou, a resposta é só `SemMudanca`. */
  marca?: string;
  eu: {
    despacha: boolean;
    por: 'escala' | 'habilitado' | 'assumido' | null;
    /** Está de serviço e ainda não despacha: o botão "Assumir o despacho". */
    podeAssumir: boolean;
    /** A SB em que o despachante está escalado, que o acionamento traz marcada. */
    unidadeSugeridaId: string | null;
  };
};
/** As listas dos formulários. */
export type CatalogosDeOcorrencias = {
  naturezas: (Nomeado & { grupos: (Nomeado & { subgrupos: (Nomeado & { pedeArea: boolean })[] })[] })[];
  motivos: (Nomeado & { contaNoMapa: ContaNoMapa; exigeClassificacao: boolean })[];
  municipios: { codigoIbge: string; nome: string; /** a SB que atende o município (só sugere) */ unidadeId: string | null }[];
  unidades: { id: string; sigla: string; atuaEmQualquerLugar: boolean }[];
  /** O grupamento e as unidades de baixo (as em vigor), com a mãe de cada uma: a escolha da SB é pela árvore (6.45), e as unidades do meio entram como passagem. */
  arvore: { id: string; sigla: string; maeId: string | null }[];
};
export type MensagemDaOcorrencia = { texto: string };
/** A releitura que mandou a marca de agora: nada mudou desde a última resposta, e a tela segue com o que já tem. */
export type SemMudanca = { semMudanca: true; marca: string };

// Os cadastros do registro de ocorrências (6.210.1): a classificação, os motivos, a área de atendimento e quem despacha.
//
// Rotas:
//   do administrador:
//     GET  /ocorrencias/cadastros/classificacao                -> ClassificacaoDasOcorrencias
//     POST /ocorrencias/cadastros/{naturezas|grupos|subgrupos}  -> { id } (201); PATCH e DELETE em …/:id
//     POST /ocorrencias/cadastros/outros/virar      VirarItem   -> { id } (201)
//     GET  /ocorrencias/cadastros/motivos                       -> MotivoCadastrado[]; POST, PATCH e DELETE em …/motivos
//     as planilhas: /unidades/:u/importacao/{ocorrencias-classificacao|municipios}, como as outras importações
//   de quem tem nível no grupamento de :u ou a competência Ocorrências:
//     GET  /unidades/:u/ocorrencias/area                        -> AreaDeAtendimento
//     PUT  /unidades/:u/ocorrencias/area/:codigoIbge  AreaDoMunicipio
//     PUT  /unidades/:u/ocorrencias/em-qualquer-lugar AtuaEmQualquerLugar
//     GET  /unidades/:u/ocorrencias/despacho                    -> QuemDespacha
//   do gestor do grupamento ou da competência:
//     POST   /unidades/:u/ocorrencias/despachantes    NovoDespachante -> { id } (201)
//     DELETE /unidades/:u/ocorrencias/despachantes/:id
import { z } from 'zod';
import { Id, Nome } from './comum.ts';
import { CONTA_NO_MAPA, type ContaNoMapa, type Nomeado } from './ocorrencias.ts';

export const NovaNatureza = z.object({ nome: Nome });
export const EdicaoNatureza = z.object({ nome: Nome, ordemNoMapa: z.number().int().min(0).max(1000).optional() });
export const NovoGrupo = z.object({ naturezaId: Id, nome: Nome });
export const EdicaoGrupo = z.object({ nome: Nome });
export const NovoSubgrupo = z.object({ grupoId: Id, nome: Nome, pedeArea: z.boolean().default(false) });
export const EdicaoSubgrupo = z.object({ nome: Nome, pedeArea: z.boolean() });
/** Um texto escrito como "Outro" vira item da lista, e as ocorrências que o usaram passam para ele. */
export const VirarItem = z.object({ grupoId: Id, texto: z.string().trim().min(1, 'Informe o texto.').max(200), pedeArea: z.boolean().default(false) });
export const MotivoDoCadastro = z
  .object({ nome: Nome, contaNoMapa: z.enum(CONTA_NO_MAPA), linhaNoMapa: z.string().trim().max(60).nullable().transform((v) => v || null), exigeClassificacao: z.boolean() })
  .refine((m) => (m.contaNoMapa === 'linha_propria') === (m.linhaNoMapa !== null), { message: 'O nome da linha vai só quando o motivo tem linha própria.', path: ['linhaNoMapa'] });
export const AreaDoMunicipio = z.object({ unidadeId: Id.nullable() });
export const AtuaEmQualquerLugar = z.object({ unidadeId: Id, atua: z.boolean() });
export const NovoDespachante = z.object({ militarId: Id });

export type ClassificacaoDasOcorrencias = {
  naturezas: (Nomeado & { ordemNoMapa: number; grupos: (Nomeado & { subgrupos: (Nomeado & { pedeArea: boolean })[] })[] })[];
  /** O que os despachantes escreveram como "Outro", com quantas vezes. */
  outros: { texto: string; naturezaId: string; natureza: string; grupoId: string; grupo: string; vezes: number }[];
};
export type MotivoCadastrado = Nomeado & { contaNoMapa: ContaNoMapa; linhaNoMapa: string | null; exigeClassificacao: boolean };
export type AreaDeAtendimento = {
  municipios: { codigoIbge: string; nome: string; unidadeId: string | null }[];
  unidades: { id: string; sigla: string; atuaEmQualquerLugar: boolean }[];
  /** O grupamento e as unidades de baixo, com a mãe de cada uma: a escolha da SB é pela árvore (6.45), e as unidades do meio entram como passagem. */
  arvore: { id: string; sigla: string; maeId: string | null }[];
};
export type QuemDespacha = {
  /** Se quem abre inclui e tira habilitados (o gestor do grupamento ou a competência). */
  podeEditar: boolean;
  pelaEscala: { militarId: string; nome: string; unidadeSigla: string; funcao: string; inicio: string; fim: string }[];
  /** `fazendo`: a função e a guarnição dele agora ("Chefe, ABT"), se está de serviço. */
  assumiram: { militarId: string; nome: string; unidadeSigla: string; fazendo: string | null; assumidoEm: string }[];
  habilitados: { id: string; militarId: string; nome: string; matricula: string; unidadeSigla: string; incluidoPor: string | null; incluidoEm: string }[];
};

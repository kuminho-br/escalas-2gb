// A exportação das cotas do mês para Excel (6.179): uma planilha com os serviços prestados nas cotas de PJES e de diária, para montar os relatórios de pagamento. Os campos vêm em grupos,
// um por tabela ligada (o militar, o serviço, o turno, o dia e a soma); os do militar são os da exportação do Pecúlio (6.54), com os mesmos rótulos e as mesmas camadas de visão (6.11).
import { z } from 'zod';
import { Id, Mes } from './comum.ts';
import { COLUNAS_DA_EXPORTACAO, type BlocoDaExportacao } from './exportacao.ts';

/** O grupo de campos: `militar`, `servico`, `turno` e `dia` na linha por serviço prestado; `militar` e `soma` na linha por militar em cada cota; `militar`, `servico` e `dia` na linha por militar em cada dia. */
export type GrupoDaExportacaoDasCotas = 'militar' | 'servico' | 'turno' | 'dia' | 'soma';
/** A forma da linha: uma por serviço prestado (por alocação no serviço da cota), uma por militar em cada cota, com as somas, ou uma por militar em cada dia (6.235), com as cotas do dia. */
export type FormaDaExportacaoDasCotas = 'servico' | 'militar' | 'dia';

export type CampoDaExportacaoDasCotas = { rotulo: string; grupo: GrupoDaExportacaoDasCotas; /** só no grupo `militar`: o bloco da ficha que libera o campo */ bloco?: BlocoDaExportacao; /** vem marcado na janela */ padrao: boolean };

/** O militar sai com o posto antes da matrícula (como na planilha do PJES); o resto, na ordem da exportação do Pecúlio. */
const DO_MILITAR = ['POSTO/GRAD', 'MATRÍCULA', ...COLUNAS_DA_EXPORTACAO.map((c) => c.rotulo).filter((r) => r !== 'POSTO/GRAD' && r !== 'MATRÍCULA')];
const MILITAR_MARCADO = ['POSTO/GRAD', 'MATRÍCULA', 'NOME COMPLETO', 'LOTAÇÃO'];

/** Os campos que a planilha pode ter, na ordem em que saem: por grupo e, dentro dele, na ordem desta lista. */
export const CAMPOS_DA_EXPORTACAO_DAS_COTAS: readonly CampoDaExportacaoDasCotas[] = [
  ...DO_MILITAR.map((rotulo) => ({ rotulo, grupo: 'militar' as const, bloco: COLUNAS_DA_EXPORTACAO.find((c) => c.rotulo === rotulo)!.bloco, padrao: MILITAR_MARCADO.includes(rotulo) })),
  { rotulo: 'SERVIÇO', grupo: 'servico', padrao: true },
  { rotulo: 'TIPO DO SERVIÇO', grupo: 'servico', padrao: false },
  { rotulo: 'RÓTULO DA IMPRESSÃO', grupo: 'servico', padrao: false },
  { rotulo: 'TURNO', grupo: 'turno', padrao: false },
  { rotulo: 'INÍCIO', grupo: 'turno', padrao: true },
  { rotulo: 'TÉRMINO', grupo: 'turno', padrao: true },
  { rotulo: 'HORAS', grupo: 'turno', padrao: false },
  { rotulo: 'DATA', grupo: 'dia', padrao: false },
  { rotulo: 'QT. COTAS', grupo: 'dia', padrao: true },
  { rotulo: 'AFASTADO NO DIA', grupo: 'dia', padrao: true },
  { rotulo: 'TOTAL DE COTAS', grupo: 'soma', padrao: true },
  { rotulo: 'SERVIÇOS', grupo: 'soma', padrao: true },
];

/** O teto de linhas da planilha: o mesmo da exportação do Pecúlio. */
export const LIMITE_DA_EXPORTACAO_DAS_COTAS = 5000;

/**
 * Quantas cotas vale um serviço de tantas horas, pela regra da planilha oficial do PJES: 1 para o de 12 h (e para o menor) e 2 para o de 24 h. O contador da tela Cotas (RN-114) conta 1 por alocação:
 * no serviço de 24 h os dois números divergem, e é esperado.
 */
export const quantidadeDeCotas = (horas: number): number => Math.max(1, Math.ceil(horas / 12));

/**
 * O pedido da exportação das cotas: o mês, a forma da linha, os serviços das cotas marcadas (os da própria unidade e, em `abaixo`, os de cada unidade de baixo; 6.202) e os campos. A conferência de que os campos cabem na forma (Turno e Dia só na linha por serviço, Soma só na linha por militar em cada cota, e Turno e Soma fora da linha por militar em cada dia) e de que as cotas são do mês da unidade é da API, que responde com a frase.
 */
export const PedidoDeExportacaoDasCotas = z.object({
  mes: Mes,
  forma: z.enum(['servico', 'militar', 'dia']),
  servicoIds: z.array(Id),
  abaixo: z.array(z.object({ unidadeId: Id, servicoIds: z.array(Id).min(1) })).max(500).optional(),
  colunas: z.array(z.enum(CAMPOS_DA_EXPORTACAO_DAS_COTAS.map((c) => c.rotulo) as [string, ...string[]])).min(1, 'Marque ao menos um campo.'),
}).refine((p) => p.servicoIds.length > 0 || (p.abaixo?.length ?? 0) > 0, { message: 'Marque ao menos uma cota.', path: ['servicoIds'] });
export type PedidoDeExportacaoDasCotas = z.infer<typeof PedidoDeExportacaoDasCotas>;

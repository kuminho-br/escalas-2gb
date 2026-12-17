import type { IdDoModuloComSituacao } from 'contratos';
import { importadorConfiguracoes } from './configuracoes.ts';
import { importadorCotas } from './cotas.ts';
import { importadorFeriados } from './feriados.ts';
import { importadorGuarnicoes } from './guarnicoes.ts';
import { importadorDaClassificacao, importadorDeMunicipios } from './ocorrencias.ts';
import { importadorPeculio } from './peculio.ts';
import { importadorServicosEscalas } from './servicos-escalas.ts';
import type { Importador } from './tipos.ts';

/** Cadastros importáveis da planilha sandbox, pelo nome usado na rota. */
export const IMPORTADORES: Record<string, Importador<unknown>> = {
  configuracoes: importadorConfiguracoes as Importador<unknown>,
  cotas: importadorCotas as Importador<unknown>,
  feriados: importadorFeriados as Importador<unknown>,
  guarnicoes: importadorGuarnicoes as Importador<unknown>,
  municipios: importadorDeMunicipios as Importador<unknown>,
  'ocorrencias-classificacao': importadorDaClassificacao as Importador<unknown>,
  peculio: importadorPeculio as Importador<unknown>,
  'servicos-escalas': importadorServicosEscalas as Importador<unknown>,
};

/**
 * As importações que gravam nos dados de um módulo com situação (6.244.3): no real, com o módulo em desenvolvimento, respondem 404 como as rotas dele (o guarda é montado em `rotas-do-sistema.ts`).
 * A classificação grava no catálogo real das Ocorrências, e a tabela `municipio` só é usada por elas.
 */
export const MODULO_DA_IMPORTACAO: Record<string, IdDoModuloComSituacao> = {
  municipios: 'ocorrencias',
  'ocorrencias-classificacao': 'ocorrencias',
};

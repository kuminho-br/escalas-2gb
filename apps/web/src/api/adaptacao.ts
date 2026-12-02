import type { DesfazerAdaptacao, NovaAdaptacao, VoltarAUsarAdaptacao } from 'contratos';
import { pedir } from './cliente';

// A adaptação (6.98.6) e a trava do item: o serviço, a guarnição e a escala usam as mesmas rotas. O nome do tipo é também o assunto da trava.

export type TipoAdaptavel = 'servicos' | 'guarnicoes' | 'escalas';

export const adaptarCadastro = (tipo: TipoAdaptavel, id: string, d: NovaAdaptacao) => pedir<{ id: string }>('POST', `/api/${tipo}/${id}/adaptar`, d);
export const desfazerAdaptacao = (tipo: TipoAdaptavel, id: string, d: DesfazerAdaptacao) => pedir<{ id: string; apagada: boolean }>('POST', `/api/${tipo}/${id}/desfazer-adaptacao`, d);
export const travarItem = (tipo: TipoAdaptavel, unidadeId: string, itemId: string) => pedir('POST', `/api/unidades/${unidadeId}/travas`, { assunto: tipo, itemId });
export const destravarItem = (tipo: TipoAdaptavel, unidadeId: string, itemId: string) => pedir('DELETE', `/api/unidades/${unidadeId}/travas/${tipo}?item=${itemId}`);

/** 6.98.7: forçar a última mudança do item, ficar ciente de um aviso e voltar a usar a adaptação guardada. */
export const forcarMudanca = (mudancaId: string) => pedir<{ id: string }>('POST', `/api/mudancas/${mudancaId}/forcar`);
export const ficarCiente = (avisoId: string) => pedir<{ id: string }>('POST', `/api/avisos-de-mudanca/${avisoId}/ciente`);
export const voltarAUsarAdaptacao = (tipo: TipoAdaptavel, id: string, d: VoltarAUsarAdaptacao) => pedir<{ id: string }>('POST', `/api/${tipo}/${id}/voltar-a-usar-adaptacao`, d);
